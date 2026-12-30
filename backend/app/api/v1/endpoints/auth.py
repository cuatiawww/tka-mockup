"""GC-01 Registrasi + GC-02 Authentication, Recovery, Context Switch, MFA & RBAC endpoints."""

from datetime import date, datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.deps import (
    AuthBundle,
    get_auth_bundle,
    get_full_scope_bundle,
    get_user_role_codes,
    require_roles,
)
from app.core.config import settings
from app.core.security import (
    create_access_token,
    generate_secure_token,
    hash_password,
    hash_token,
    normalize_phone_e164,
    validate_registration_password,
    verify_password,
)
from app.core.session_auth import (
    build_student_context_dict,
    clear_session_cookies,
    client_ip,
    create_auth_session,
    evaluate_initial_session_state,
    get_accessible_children_for_guardian,
    get_permissions_for_roles,
    get_role_objects_for_user,
    has_active_core_consent,
    is_privileged,
    login_limiter,
    recovery_limiter,
    revoke_all_user_sessions,
    set_session_cookies,
)
from app.db.session import get_db
from app.models.auth_access import AuthSession, MfaRecoveryCode
from app.models.registration import (
    AccountConsent,
    AuditLog,
    AuthToken,
    ConsentRecord,
    Grade,
    GuardianInvite,
    GuardianLink,
    GuardianProfile,
    Level,
    Role,
    School,
    SchoolRequest,
    StudentProfile,
    UserRole,
)
from app.models.user import User
from app.schemas.auth import UserPublic
from app.schemas.auth_access import (
    AdminUpdateUserRolesRequest,
    AdminUpdateUserRolesResponse,
    AuthActorSummary,
    AuthContextResponse,
    AuthContextsListResponse,
    AuthLoginRequest,
    ForgotPasswordDevPreview,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    MfaVerifyRequest,
    ResetPasswordRequest,
    RoleSummary,
    StudentContextItem,
    SwitchContextRequest,
)
from app.schemas.registration import (
    DevPreviewLinks,
    GenericAcceptedResponse,
    RegistrationAcceptedResponse,
    RegistrationRequest,
    ResendVerificationRequest,
    VerifyEmailRequest,
    VerifyEmailResponse,
)

router = APIRouter(prefix="/auth", tags=["auth"])
admin_roles_router = APIRouter(prefix="/admin", tags=["admin"])

GENERIC_REGISTER_MESSAGE = (
    "Jika alamat email dapat digunakan, kami akan mengirim petunjuk berikutnya. Cek kotak masuk."
)
GENERIC_LOGIN_ERROR = "Email atau kata sandi tidak sesuai."
GENERIC_FORGOT_MESSAGE = (
    "Jika alamat email terdaftar, kami telah mengirim tautan untuk membuat kata sandi baru. Cek kotak masuk Anda."
)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _compute_age_years(birth_date: date, today: date) -> int:
    return today.year - birth_date.year - (
        (today.month, today.day) < (birth_date.month, birth_date.day)
    )


def _request_id(request: Request) -> str:
    return request.headers.get("x-request-id") or f"req-{uuid4().hex[:12]}"


def _get_or_create_role(db: Session, code: str, fallback_name: str) -> Role:
    role = db.scalar(select(Role).where(Role.code == code))
    if not role:
        role = Role(code=code, name=fallback_name)
        db.add(role)
        db.flush()
    return role


def _write_audit(
    db: Session,
    request_id: str,
    action: str,
    object_type: str,
    object_id: UUID | None = None,
    actor_user_id: UUID | None = None,
    metadata: dict | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_user_id=actor_user_id,
            action=action,
            object_type=object_type,
            object_id=object_id,
            request_id=request_id,
            event_metadata=metadata or {},
        )
    )


def _build_context_response(
    db: Session,
    user: User,
    roles: list[Role],
    scope: str,
    active_role_id: UUID | None,
    active_student_id: UUID | None,
    remember_me: bool,
    mfa_verified: bool,
    access_token: str | None = None,
) -> AuthContextResponse:
    role_codes = [r.code for r in roles]
    active_role_code = None
    if active_role_id:
        r_obj = next((r for r in roles if r.id == active_role_id), None) or db.get(Role, active_role_id)
        if r_obj:
            active_role_code = r_obj.code
    elif roles and scope == "FULL":
        active_role_code = roles[0].code

    active_student_item: StudentContextItem | None = None
    guardian_email: str | None = None

    if active_student_id:
        st = db.get(StudentProfile, active_student_id)
        if st:
            active_student_item = StudentContextItem(**build_student_context_dict(db, st))
            if st.status == "PENDING_CONSENT":
                inv = db.scalar(
                    select(GuardianInvite)
                    .where(GuardianInvite.student_id == st.id, GuardianInvite.status == "PENDING")
                    .order_by(GuardianInvite.created_at.desc())
                )
                if inv:
                    guardian_email = inv.email

    # Compute deterministic server-side next_route (GC-02 Section 4)
    if user.status == "SUSPENDED" or not user.active:
        next_route = "/auth/access-restricted"
    elif scope == "VERIFY_ONLY" or user.status == "PENDING_VERIFICATION":
        next_route = "/auth/verify-pending"
    elif scope == "CONSENT_ONLY":
        next_route = "/auth/consent-pending"
    elif scope == "MFA_PENDING":
        next_route = "/auth/mfa"
    elif active_student_item is not None and active_role_code in ("STUDENT", "GUARDIAN"):
        next_route = "/lms"
    elif is_privileged(role_codes):
        next_route = "/cms"
    elif "GUARDIAN" in role_codes:
        next_route = "/guardian/dashboard"
    else:
        next_route = "/lms"

    permissions = (
        get_permissions_for_roles(db, [r.id for r in roles])
        if scope == "FULL"
        else []
    )

    return AuthContextResponse(
        actor=AuthActorSummary(
            id=user.id,
            name=user.name,
            email=user.email,
            phone=user.phone,
            status=user.status,
            email_verified_at=user.email_verified_at,
            password_changed_at=user.password_changed_at,
            last_login_at=user.last_login_at,
        ),
        roles=role_codes,
        permissions=permissions,
        scope=scope,
        active_role=active_role_code,
        active_student=active_student_item,
        next_route=next_route,
        remember_me=remember_me,
        mfa_verified=mfa_verified,
        guardian_email=guardian_email,
        access_token=access_token,
        user=UserPublic.model_validate(user),
    )


# ---------------------------------------------------------------------------
# GC-01: Register, Verify Email & Resend Verification
# ---------------------------------------------------------------------------


@router.post(
    "/register",
    response_model=RegistrationAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def register(
    payload: RegistrationRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> RegistrationAcceptedResponse:
    """Atomic Transaction T1: register STUDENT_SELF (SMP/SMA) or GUARDIAN_FIRST (SD)."""
    req_id = _request_id(request)
    email = payload.email.strip().lower()

    if not payload.terms_accepted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Persetujuan Syarat Layanan wajib dicentang.",
        )

    pw_err = validate_registration_password(payload.password)
    if pw_err:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=pw_err)

    try:
        normalized_phone = normalize_phone_e164(payload.phone)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    requires_guardian_consent = False
    level: Level | None = None
    grade: Grade | None = None
    school: School | None = None
    guardian_email_norm: str | None = None

    if payload.flow == "GUARDIAN_FIRST":
        if not payload.guardian_full_name or len(payload.guardian_full_name.strip()) < 2:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Nama lengkap orang tua/wali wajib diisi (minimal 2 karakter).",
            )
    else:
        sp = payload.student_profile
        if sp is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Profil akademik siswa wajib dilengkapi.",
            )

        today = _utcnow().date()
        if sp.birth_date > today:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Tanggal lahir tidak boleh di masa depan.",
            )

        level = db.get(Level, sp.level_id)
        if not level or not level.is_active:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Jenjang pendidikan tidak valid atau tidak aktif.",
            )

        if level.code == "SD":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Jenjang SD wajib didaftarkan melalui akun orang tua atau wali.",
            )

        grade = db.get(Grade, sp.grade_id)
        if not grade or not grade.is_active or grade.level_id != level.id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Pilih kelas yang sesuai dengan jenjang.",
            )

        if sp.school_id is not None:
            school = db.get(School, sp.school_id)
            if not school or school.status != "ACTIVE" or school.level_id != level.id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Sekolah yang dipilih tidak cocok dengan jenjang.",
                )
        elif sp.school_request is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Pilih sekolah dari daftar atau ajukan nama sekolah baru.",
            )

        age_years = _compute_age_years(sp.birth_date, today)
        requires_guardian_consent = age_years < settings.MINOR_CONSENT_AGE_THRESHOLD

        if requires_guardian_consent:
            if not sp.guardian_email:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Email orang tua/wali wajib diisi untuk siswa di bawah batas usia persetujuan.",
                )
            guardian_email_norm = sp.guardian_email.strip().lower()
            if guardian_email_norm == email:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Gunakan alamat email orang tua atau wali yang berbeda.",
                )
        elif not sp.core_consent_accepted:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Persetujuan pemrosesan data belajar wajib dicentang.",
            )

    existing = db.scalar(select(User).where(func.lower(User.email) == email))
    if existing:
        _write_audit(
            db,
            request_id=req_id,
            action="REGISTER_DUPLICATE_IGNORED",
            object_type="users",
            object_id=existing.id,
            metadata={"flow": payload.flow},
        )
        db.commit()
        return RegistrationAcceptedResponse(
            message=GENERIC_REGISTER_MESSAGE,
            flow=payload.flow,
            requires_email_verification=True,
            requires_guardian_consent=requires_guardian_consent,
        )

    now = _utcnow()
    terms_version = payload.policy_version or settings.CURRENT_TERMS_VERSION
    raw_verify_token = generate_secure_token()
    raw_invite_token: str | None = None
    student_profile_id: UUID | None = None

    if payload.flow == "GUARDIAN_FIRST":
        full_name = payload.guardian_full_name.strip()  # type: ignore[union-attr]
        user = User(
            name=full_name,
            email=email,
            phone=normalized_phone,
            password_hash=hash_password(payload.password),
            status="PENDING_VERIFICATION",
            role="orang_tua",
            active=True,
            is_demo_seed=False,
        )
        db.add(user)
        db.flush()

        role_guardian = _get_or_create_role(db, "GUARDIAN", "Orang Tua / Wali")
        db.add(UserRole(user_id=user.id, role_id=role_guardian.id))
        db.add(GuardianProfile(user_id=user.id, full_name=full_name))
        db.add(
            AccountConsent(
                user_id=user.id,
                purpose="TERMS",
                policy_version=terms_version,
                granted=True,
            )
        )
        db.add(
            AuthToken(
                user_id=user.id,
                token_hash=hash_token(raw_verify_token),
                purpose="EMAIL_VERIFY",
                expires_at=now + timedelta(minutes=settings.EMAIL_VERIFY_TOKEN_TTL_MINUTES),
            )
        )
        _write_audit(
            db,
            request_id=req_id,
            action="REGISTER_GUARDIAN",
            object_type="users",
            object_id=user.id,
            actor_user_id=user.id,
            metadata={"flow": "GUARDIAN_FIRST", "terms_version": terms_version},
        )
    else:
        assert payload.student_profile is not None
        assert level is not None and grade is not None
        sp = payload.student_profile
        full_name = sp.full_name.strip()
        legacy_jenjang = "SMA_SMK" if level.code == "SMA" else level.code

        user = User(
            name=full_name,
            email=email,
            phone=normalized_phone,
            password_hash=hash_password(payload.password),
            status="PENDING_VERIFICATION",
            role="murid",
            active=True,
            jenjang=legacy_jenjang,
            kelas=grade.name,
            school_name=school.name if school else (sp.school_request.name.strip() if sp.school_request else None),
            parent_consent=not requires_guardian_consent,
            is_demo_seed=False,
        )
        db.add(user)
        db.flush()

        role_student = _get_or_create_role(db, "STUDENT", "Siswa")
        db.add(UserRole(user_id=user.id, role_id=role_student.id))
        db.add(
            AccountConsent(
                user_id=user.id,
                purpose="TERMS",
                policy_version=terms_version,
                granted=True,
            )
        )

        profile = StudentProfile(
            user_id=user.id,
            full_name=full_name,
            birth_date=sp.birth_date,
            level_id=level.id,
            grade_id=grade.id,
            school_id=school.id if school else None,
            status="PENDING_VERIFICATION",
        )
        db.add(profile)
        db.flush()
        student_profile_id = profile.id

        if school is None and sp.school_request is not None:
            db.add(
                SchoolRequest(
                    student_id=profile.id,
                    requester_user_id=user.id,
                    name=sp.school_request.name.strip(),
                    city=sp.school_request.city.strip() if sp.school_request.city else None,
                    status="PENDING",
                )
            )

        if requires_guardian_consent and guardian_email_norm:
            raw_invite_token = generate_secure_token()
            db.add(
                GuardianInvite(
                    student_id=profile.id,
                    email=guardian_email_norm,
                    token_hash=hash_token(raw_invite_token),
                    expires_at=now + timedelta(hours=settings.GUARDIAN_INVITE_TOKEN_TTL_HOURS),
                    status="PENDING",
                )
            )
        else:
            db.add(
                ConsentRecord(
                    student_id=profile.id,
                    guardian_id=None,
                    actor_user_id=user.id,
                    purpose="CORE",
                    policy_version=settings.CURRENT_CORE_CONSENT_VERSION,
                    granted=True,
                )
            )

        db.add(
            AuthToken(
                user_id=user.id,
                token_hash=hash_token(raw_verify_token),
                purpose="EMAIL_VERIFY",
                expires_at=now + timedelta(minutes=settings.EMAIL_VERIFY_TOKEN_TTL_MINUTES),
            )
        )
        _write_audit(
            db,
            request_id=req_id,
            action="REGISTER_STUDENT",
            object_type="student_profiles",
            object_id=profile.id,
            actor_user_id=user.id,
            metadata={
                "flow": "STUDENT_SELF",
                "level_code": level.code,
                "requires_guardian_consent": requires_guardian_consent,
            },
        )

    db.commit()

    dev_preview = None
    if settings.APP_ENV == "development":
        base = settings.FRONTEND_BASE_URL.rstrip("/")
        dev_preview = DevPreviewLinks(
            verify_token=raw_verify_token,
            verify_url=f"{base}/register/verify?token={raw_verify_token}",
            guardian_invite_token=raw_invite_token,
            guardian_invite_url=(
                f"{base}/register/guardian-invite?token={raw_invite_token}"
                if raw_invite_token
                else None
            ),
            student_profile_id=student_profile_id,
        )

    return RegistrationAcceptedResponse(
        message=GENERIC_REGISTER_MESSAGE,
        flow=payload.flow,
        requires_email_verification=True,
        requires_guardian_consent=requires_guardian_consent,
        dev_preview=dev_preview,
    )


@router.post("/verify", response_model=VerifyEmailResponse)
def verify_email(
    payload: VerifyEmailRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> VerifyEmailResponse:
    """Atomic Transaction T2: consume one-time EMAIL_VERIFY token & issue fresh session cookie."""
    req_id = _request_id(request)
    now = _utcnow()
    token_digest = hash_token(payload.token.strip())

    auth_token = db.scalar(
        select(AuthToken)
        .where(AuthToken.token_hash == token_digest, AuthToken.purpose == "EMAIL_VERIFY")
        .with_for_update()
    )
    if (
        not auth_token
        or auth_token.used_at is not None
        or auth_token.revoked_at is not None
        or auth_token.expires_at < now
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tautan sudah tidak berlaku. Kirim tautan baru.",
        )

    user = db.get(User, auth_token.user_id)
    if not user or user.status == "SUSPENDED":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tautan sudah tidak berlaku. Kirim tautan baru.",
        )

    auth_token.used_at = now
    user.status = "ACTIVE"
    user.email_verified_at = now
    user.active = True

    student_profile = db.scalar(
        select(StudentProfile).where(StudentProfile.user_id == user.id)
    )
    student_status: str | None = None
    requires_guardian_consent = False
    guardian_email: str | None = None

    if student_profile:
        if has_active_core_consent(db, student_profile.id):
            student_profile.status = "ACTIVE"
        else:
            student_profile.status = "PENDING_CONSENT"
            requires_guardian_consent = True
            pending_invite = db.scalar(
                select(GuardianInvite)
                .where(
                    GuardianInvite.student_id == student_profile.id,
                    GuardianInvite.status == "PENDING",
                )
                .order_by(GuardianInvite.created_at.desc())
            )
            if pending_invite:
                guardian_email = pending_invite.email
        student_status = student_profile.status

    # Revoke any older VERIFY_ONLY sessions & issue new session with updated scope
    revoke_all_user_sessions(db, user.id, "EMAIL_VERIFIED")
    roles = get_role_objects_for_user(db, user)
    role_codes = [r.code for r in roles]
    scope, active_role_id, active_student_id, _ = evaluate_initial_session_state(db, user, roles)
    sess, raw_session_token = create_auth_session(
        db=db,
        user=user,
        scope=scope,
        active_role_id=active_role_id,
        active_student_id=active_student_id,
        remember_me=False,
        privileged=is_privileged(role_codes),
    )

    _write_audit(
        db,
        request_id=req_id,
        action="VERIFY_EMAIL",
        object_type="users",
        object_id=user.id,
        actor_user_id=user.id,
        metadata={"student_profile_status": student_status},
    )
    db.commit()

    set_session_cookies(response, request, raw_session_token, sess.expires_at)
    access_token = create_access_token(str(user.id), user.role, role_codes)

    msg = (
        "Email berhasil diverifikasi. Menunggu persetujuan orang tua sebelum profil siswa aktif."
        if requires_guardian_consent
        else "Email berhasil diverifikasi. Akun Anda sudah aktif."
    )

    return VerifyEmailResponse(
        message=msg,
        user_status=user.status,
        roles=role_codes,
        student_profile_id=student_profile.id if student_profile else None,
        student_profile_status=student_status,
        requires_guardian_consent=requires_guardian_consent,
        guardian_email=guardian_email,
        access_token=access_token,
    )


@router.post(
    "/resend-verification",
    response_model=GenericAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def resend_verification(
    request: Request,
    payload: ResendVerificationRequest | None = None,
    db: Session = Depends(get_db),
) -> GenericAcceptedResponse:
    """Revoke previous active EMAIL_VERIFY token and issue a fresh 30-min token (email or limited session)."""
    req_id = _request_id(request)
    ip = client_ip(request)
    if recovery_limiter.is_limited(f"verify:ip:{ip}", max_attempts=10, window_minutes=15):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Terlalu banyak permintaan. Coba lagi beberapa menit lagi.",
        )
    recovery_limiter.record(f"verify:ip:{ip}", window_minutes=15)

    target_email: str | None = payload.email.strip().lower() if payload else None
    if not target_email:
        raw_cookie = request.cookies.get(settings.SESSION_COOKIE_NAME)
        if raw_cookie:
            sess = db.scalar(
                select(AuthSession).where(
                    AuthSession.session_token_hash == hash_token(raw_cookie),
                    AuthSession.revoked_at.is_(None),
                )
            )
            if sess:
                u = db.get(User, sess.user_id)
                if u:
                    target_email = u.email.strip().lower()

    user = (
        db.scalar(select(User).where(func.lower(User.email) == target_email))
        if target_email
        else None
    )
    dev_preview = None

    if user and user.status == "PENDING_VERIFICATION":
        now = _utcnow()
        active_tokens = db.scalars(
            select(AuthToken).where(
                AuthToken.user_id == user.id,
                AuthToken.purpose == "EMAIL_VERIFY",
                AuthToken.used_at.is_(None),
                AuthToken.revoked_at.is_(None),
            )
        ).all()
        for tok in active_tokens:
            tok.revoked_at = now

        raw_token = generate_secure_token()
        db.add(
            AuthToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                purpose="EMAIL_VERIFY",
                expires_at=now + timedelta(minutes=settings.EMAIL_VERIFY_TOKEN_TTL_MINUTES),
            )
        )
        _write_audit(
            db,
            request_id=req_id,
            action="RESEND_VERIFICATION",
            object_type="users",
            object_id=user.id,
            actor_user_id=user.id,
        )
        db.commit()

        if settings.APP_ENV == "development":
            base = settings.FRONTEND_BASE_URL.rstrip("/")
            dev_preview = DevPreviewLinks(
                verify_token=raw_token,
                verify_url=f"{base}/register/verify?token={raw_token}",
            )

    return GenericAcceptedResponse(message=GENERIC_REGISTER_MESSAGE, dev_preview=dev_preview)


# ---------------------------------------------------------------------------
# GC-02: Login, Session Context, Password Recovery, Context Switch, Logout, MFA
# ---------------------------------------------------------------------------


@router.post("/login", response_model=AuthContextResponse)
def login(
    payload: AuthLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthContextResponse:
    """GC-02 AUTH-01..07: Universal login with Argon2id, throttling, opaque HttpOnly cookie & server routing."""
    req_id = _request_id(request)
    email = payload.email.strip().lower()
    ip = client_ip(request)
    acct_key = f"login:acct:{email}"
    ip_key = f"login:ip:{ip}"

    if login_limiter.is_limited(acct_key, settings.LOGIN_MAX_ATTEMPTS, settings.LOGIN_WINDOW_MINUTES) or login_limiter.is_limited(
        ip_key, settings.LOGIN_MAX_ATTEMPTS * 3, settings.LOGIN_WINDOW_MINUTES
    ):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.",
        )

    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if not user or not verify_password(payload.password, user.password_hash):
        login_limiter.record(acct_key, settings.LOGIN_WINDOW_MINUTES)
        login_limiter.record(ip_key, settings.LOGIN_WINDOW_MINUTES)
        _write_audit(
            db,
            request_id=req_id,
            action="LOGIN_FAILED",
            object_type="users",
            object_id=user.id if user else None,
            metadata={"reason": "INVALID_CREDENTIALS", "ip": ip},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=GENERIC_LOGIN_ERROR,
        )

    # AUTH-07: Suspended account -> reject & revoke any lingering sessions
    if not user.active or user.status == "SUSPENDED":
        revoke_all_user_sessions(db, user.id, "ACCOUNT_SUSPENDED")
        _write_audit(
            db,
            request_id=req_id,
            action="LOGIN_FAILED",
            object_type="users",
            object_id=user.id,
            actor_user_id=user.id,
            metadata={"reason": "SUSPENDED"},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akun Anda saat ini tidak dapat diakses. Hubungi bantuan.",
        )

    login_limiter.clear(acct_key)

    roles = get_role_objects_for_user(db, user)
    role_codes = [r.code for r in roles]
    privileged = is_privileged(role_codes)

    scope, active_role_id, active_student_id, _ = evaluate_initial_session_state(db, user, roles)
    now = _utcnow()
    user.last_login_at = now

    session, raw_session_token = create_auth_session(
        db=db,
        user=user,
        scope=scope,
        active_role_id=active_role_id,
        active_student_id=active_student_id,
        remember_me=payload.remember_me,
        privileged=privileged,
    )

    _write_audit(
        db,
        request_id=req_id,
        action="LOGIN_SUCCESS",
        object_type="auth_sessions",
        object_id=session.id,
        actor_user_id=user.id,
        metadata={"scope": scope, "remember_me": session.remember_me, "ip": ip},
    )
    db.commit()
    db.refresh(user)

    set_session_cookies(response, request, raw_session_token, session.expires_at)
    jwt_fallback = create_access_token(str(user.id), user.role, role_codes)

    return _build_context_response(
        db=db,
        user=user,
        roles=roles,
        scope=session.scope,
        active_role_id=session.active_role_id,
        active_student_id=session.active_student_id,
        remember_me=session.remember_me,
        mfa_verified=session.mfa_verified_at is not None,
        access_token=jwt_fallback,
    )


@router.get("/me", response_model=AuthContextResponse)
def me(
    bundle: AuthBundle = Depends(get_auth_bundle),
    db: Session = Depends(get_db),
) -> AuthContextResponse:
    """GC-02: Return live validated actor, roles, permissions, scope, active child context & next_route."""
    sess = bundle.session
    active_role_id = sess.active_role_id if sess else (bundle.roles[0].id if bundle.roles else None)
    active_student_id = sess.active_student_id if sess else None
    if not sess and "STUDENT" in bundle.role_codes and "GUARDIAN" not in bundle.role_codes:
        own = db.scalar(select(StudentProfile).where(StudentProfile.user_id == bundle.user.id))
        active_student_id = own.id if own else None

    return _build_context_response(
        db=db,
        user=bundle.user,
        roles=bundle.roles,
        scope=bundle.scope,
        active_role_id=active_role_id,
        active_student_id=active_student_id,
        remember_me=sess.remember_me if sess else False,
        mfa_verified=(sess.mfa_verified_at is not None) if sess else False,
    )


@router.post(
    "/forgot-password",
    response_model=ForgotPasswordResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ForgotPasswordResponse:
    """GC-02 AUTH-U07: Always returns generic 202; issues 30-min single-use PASSWORD_RESET token if eligible."""
    req_id = _request_id(request)
    ip = client_ip(request)
    email = payload.email.strip().lower()

    if recovery_limiter.is_limited(f"reset:ip:{ip}", max_attempts=10, window_minutes=15):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Terlalu banyak permintaan pengaturan ulang kata sandi. Coba lagi beberapa menit lagi.",
        )
    recovery_limiter.record(f"reset:ip:{ip}", window_minutes=15)

    user = db.scalar(select(User).where(func.lower(User.email) == email))
    dev_preview = None

    if user and user.active and user.status != "SUSPENDED":
        now = _utcnow()
        # Revoke older unused PASSWORD_RESET tokens
        prev_tokens = db.scalars(
            select(AuthToken).where(
                AuthToken.user_id == user.id,
                AuthToken.purpose == "PASSWORD_RESET",
                AuthToken.used_at.is_(None),
                AuthToken.revoked_at.is_(None),
            )
        ).all()
        for tok in prev_tokens:
            tok.revoked_at = now

        raw_token = generate_secure_token()
        db.add(
            AuthToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                purpose="PASSWORD_RESET",
                expires_at=now + timedelta(minutes=settings.PASSWORD_RESET_TOKEN_TTL_MINUTES),
            )
        )
        _write_audit(
            db,
            request_id=req_id,
            action="PASSWORD_RESET_REQUESTED",
            object_type="users",
            object_id=user.id,
            actor_user_id=user.id,
        )
        db.commit()

        if settings.APP_ENV == "development":
            base = settings.FRONTEND_BASE_URL.rstrip("/")
            dev_preview = ForgotPasswordDevPreview(
                reset_token=raw_token,
                reset_url=f"{base}/auth/reset-password?token={raw_token}",
            )

    return ForgotPasswordResponse(message=GENERIC_FORGOT_MESSAGE, dev_preview=dev_preview)


@router.post("/reset-password", status_code=status.HTTP_204_NO_CONTENT)
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> Response:
    """GC-02 AUTH-U08/U09: Atomic single-use PASSWORD_RESET; revokes all sessions & never auto-logs in."""
    req_id = _request_id(request)
    if payload.password != payload.confirmation:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Konfirmasi password tidak sama dengan password baru.",
        )

    pw_err = validate_registration_password(payload.password)
    if pw_err:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=pw_err)

    now = _utcnow()
    token_digest = hash_token(payload.token.strip())

    # Strictly enforce purpose == 'PASSWORD_RESET' (EMAIL_VERIFY tokens are rejected per Section 6!)
    token_row = db.scalar(
        select(AuthToken)
        .where(AuthToken.token_hash == token_digest, AuthToken.purpose == "PASSWORD_RESET")
        .with_for_update()
    )
    if (
        not token_row
        or token_row.used_at is not None
        or token_row.revoked_at is not None
        or token_row.expires_at < now
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tautan reset password sudah tidak berlaku atau kedaluwarsa.",
        )

    user = db.get(User, token_row.user_id)
    if not user or not user.active or user.status == "SUSPENDED":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tautan reset password sudah tidak berlaku.",
        )

    # Atomic update: password hash, password_changed_at, mark used, revoke all other reset tokens & sessions
    user.password_hash = hash_password(payload.password)
    user.password_changed_at = now
    token_row.used_at = now

    other_tokens = db.scalars(
        select(AuthToken).where(
            AuthToken.user_id == user.id,
            AuthToken.purpose == "PASSWORD_RESET",
            AuthToken.id != token_row.id,
            AuthToken.used_at.is_(None),
            AuthToken.revoked_at.is_(None),
        )
    ).all()
    for ot in other_tokens:
        ot.revoked_at = now

    revoked_count = revoke_all_user_sessions(db, user.id, "PASSWORD_RESET")

    _write_audit(
        db,
        request_id=req_id,
        action="PASSWORD_RESET",
        object_type="users",
        object_id=user.id,
        actor_user_id=user.id,
        metadata={"revoked_sessions": revoked_count},
    )
    db.commit()

    clear_session_cookies(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/contexts", response_model=AuthContextsListResponse)
def list_auth_contexts(
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> AuthContextsListResponse:
    """GC-02: Server-filtered list of roles and active linked child profiles the actor may switch into."""
    students: list[StudentContextItem] = []

    if "GUARDIAN" in bundle.role_codes:
        children = get_accessible_children_for_guardian(db, bundle.user.id)
        students.extend(StudentContextItem(**ch) for ch in children)

    if "STUDENT" in bundle.role_codes:
        own = db.scalar(select(StudentProfile).where(StudentProfile.user_id == bundle.user.id))
        if own and own.status == "ACTIVE" and has_active_core_consent(db, own.id):
            if not any(s.id == own.id for s in students):
                students.append(StudentContextItem(**build_student_context_dict(db, own)))

    active_role_code = None
    if bundle.session and bundle.session.active_role_id:
        r_obj = db.get(Role, bundle.session.active_role_id)
        active_role_code = r_obj.code if r_obj else None
    elif bundle.roles:
        active_role_code = bundle.roles[0].code

    return AuthContextsListResponse(
        roles=[RoleSummary.model_validate(r) for r in bundle.roles],
        students=students,
        active_role=active_role_code,
        active_student_id=bundle.session.active_student_id if bundle.session else None,
    )


@router.post("/switch-context", response_model=AuthContextResponse)
def switch_context(
    payload: SwitchContextRequest,
    request: Request,
    response: Response,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> AuthContextResponse:
    """GC-02 AUTH-05 & AUTH-U05/U06: Validate ownership & CORE consent, rotate session token, keep actor intact."""
    req_id = _request_id(request)
    user = bundle.user
    roles = bundle.roles
    role_codes = bundle.role_codes

    target_role_id = bundle.session.active_role_id if bundle.session else (roles[0].id if roles else None)
    target_student_id = bundle.session.active_student_id if bundle.session else None

    if payload.role_code:
        matched = next((r for r in roles if r.code.upper() == payload.role_code.upper()), None)
        if not matched:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Anda tidak memiliki akses ke peran tersebut.",
            )
        target_role_id = matched.id

    if payload.clear_student:
        target_student_id = None
    elif payload.student_id is not None:
        student = db.get(StudentProfile, payload.student_id)
        if not student or student.status != "ACTIVE":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Profil siswa tidak dapat diakses.",
            )

        authorized = False
        # Case 1: Own active student profile
        if student.user_id == user.id and has_active_core_consent(db, student.id):
            authorized = True
        # Case 2: Guardian switching into active linked child profile (AUTH-05)
        elif "GUARDIAN" in role_codes:
            guardian = db.scalar(select(GuardianProfile).where(GuardianProfile.user_id == user.id))
            if guardian:
                link = db.scalar(
                    select(GuardianLink).where(
                        GuardianLink.guardian_id == guardian.id,
                        GuardianLink.student_id == student.id,
                        GuardianLink.status == "ACTIVE",
                    )
                )
                if link and has_active_core_consent(db, student.id):
                    authorized = True

        if not authorized:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Anda tidak berwenang mengakses profil siswa ini.",
            )
        target_student_id = student.id

    # Rotate session token on context switch (GC-02 Section 7 & 9)
    now = _utcnow()
    remember_me = bundle.session.remember_me if bundle.session else False
    mfa_verified_at = bundle.session.mfa_verified_at if bundle.session else None

    if bundle.session:
        bundle.session.revoked_at = now
        bundle.session.revoke_reason = "CONTEXT_ROTATED"

    new_sess, raw_token = create_auth_session(
        db=db,
        user=user,
        scope=bundle.scope,
        active_role_id=target_role_id,
        active_student_id=target_student_id,
        remember_me=remember_me,
        privileged=is_privileged(role_codes),
        mfa_verified_at=mfa_verified_at,
    )

    _write_audit(
        db,
        request_id=req_id,
        action="PROFILE_SWITCH",
        object_type="auth_sessions",
        object_id=new_sess.id,
        actor_user_id=user.id,
        metadata={
            "active_student_id": str(target_student_id) if target_student_id else None,
            "active_role_id": str(target_role_id) if target_role_id else None,
        },
    )
    db.commit()

    set_session_cookies(response, request, raw_token, new_sess.expires_at)

    return _build_context_response(
        db=db,
        user=user,
        roles=roles,
        scope=new_sess.scope,
        active_role_id=new_sess.active_role_id,
        active_student_id=new_sess.active_student_id,
        remember_me=new_sess.remember_me,
        mfa_verified=new_sess.mfa_verified_at is not None,
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> Response:
    """GC-02 AUTH-08 & AUTH-U10: Idempotent logout; revokes active session & clears cookies."""
    req_id = _request_id(request)
    raw_cookie = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if raw_cookie:
        sess = db.scalar(
            select(AuthSession).where(
                AuthSession.session_token_hash == hash_token(raw_cookie),
                AuthSession.revoked_at.is_(None),
            )
        )
        if sess:
            sess.revoked_at = _utcnow()
            sess.revoke_reason = "USER_LOGOUT"
            _write_audit(
                db,
                request_id=req_id,
                action="LOGOUT",
                object_type="auth_sessions",
                object_id=sess.id,
                actor_user_id=sess.user_id,
            )
            db.commit()

    clear_session_cookies(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT)
def logout_all(
    request: Request,
    response: Response,
    bundle: AuthBundle = Depends(get_auth_bundle),
    db: Session = Depends(get_db),
) -> Response:
    """GC-02 Section 9: Revoke ALL active sessions for the current actor across every device."""
    req_id = _request_id(request)
    count = revoke_all_user_sessions(db, bundle.user.id, "LOGOUT_ALL")
    _write_audit(
        db,
        request_id=req_id,
        action="LOGOUT_ALL",
        object_type="users",
        object_id=bundle.user.id,
        actor_user_id=bundle.user.id,
        metadata={"revoked_sessions": count},
    )
    db.commit()
    clear_session_cookies(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post("/mfa/verify", response_model=AuthContextResponse)
def verify_mfa(
    payload: MfaVerifyRequest,
    request: Request,
    response: Response,
    bundle: AuthBundle = Depends(get_auth_bundle),
    db: Session = Depends(get_db),
) -> AuthContextResponse:
    """GC-02 AUTH-U12: Validate recovery code / MFA factor and promote MFA_PENDING -> FULL with token rotation."""
    req_id = _request_id(request)
    user = bundle.user
    now = _utcnow()
    code_digest = hash_token(payload.code.strip())

    recovery_row = db.scalar(
        select(MfaRecoveryCode)
        .where(
            MfaRecoveryCode.user_id == user.id,
            MfaRecoveryCode.code_hash == code_digest,
            MfaRecoveryCode.used_at.is_(None),
        )
        .with_for_update()
    )
    if not recovery_row:
        _write_audit(
            db,
            request_id=req_id,
            action="MFA_FAILED",
            object_type="users",
            object_id=user.id,
            actor_user_id=user.id,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Kode verifikasi MFA tidak valid.",
        )

    recovery_row.used_at = now
    if bundle.session:
        bundle.session.revoked_at = now
        bundle.session.revoke_reason = "MFA_PROMOTED"

    new_sess, raw_token = create_auth_session(
        db=db,
        user=user,
        scope="FULL",
        active_role_id=bundle.roles[0].id if bundle.roles else None,
        active_student_id=None,
        remember_me=False,
        privileged=True,
        mfa_verified_at=now,
    )
    _write_audit(
        db,
        request_id=req_id,
        action="MFA_VERIFIED",
        object_type="auth_sessions",
        object_id=new_sess.id,
        actor_user_id=user.id,
    )
    db.commit()

    set_session_cookies(response, request, raw_token, new_sess.expires_at)

    return _build_context_response(
        db=db,
        user=user,
        roles=bundle.roles,
        scope="FULL",
        active_role_id=new_sess.active_role_id,
        active_student_id=None,
        remember_me=False,
        mfa_verified=True,
    )


# ---------------------------------------------------------------------------
# GC-02 Admin Role Management (SUPER_ADMIN only; revokes target sessions)
# ---------------------------------------------------------------------------


@admin_roles_router.post(
    "/users/{user_id}/roles",
    response_model=AdminUpdateUserRolesResponse,
)
def update_user_roles(
    user_id: UUID,
    payload: AdminUpdateUserRolesRequest,
    request: Request,
    admin_user: User = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> AdminUpdateUserRolesResponse:
    """GC-02 AUTH-U11: Update user roles atomically, revoke all target sessions & write ROLE_CHANGE audit."""
    req_id = _request_id(request)
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pengguna tidak ditemukan.")

    normalized_codes = [c.strip().upper() for c in payload.role_codes]
    found_roles = list(db.scalars(select(Role).where(Role.code.in_(normalized_codes))).all())
    if len(found_roles) != len(set(normalized_codes)):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Salah satu kode peran tidak valid.",
        )

    old_codes = get_user_role_codes(db, target)

    # Replace user_roles
    existing_links = db.scalars(select(UserRole).where(UserRole.user_id == target.id)).all()
    for lnk in existing_links:
        db.delete(lnk)
    db.flush()

    for role_obj in found_roles:
        db.add(UserRole(user_id=target.id, role_id=role_obj.id))

    # Keep legacy summary column synchronized
    if "SUPER_ADMIN" in normalized_codes:
        target.role = "super_admin"
    elif "ADMIN" in normalized_codes or "GURU" in normalized_codes or "TEACHER" in normalized_codes:
        target.role = "guru"
    elif "GUARDIAN" in normalized_codes:
        target.role = "orang_tua"
    else:
        target.role = "murid"

    revoked_sessions = revoke_all_user_sessions(db, target.id, "ROLE_CHANGE")

    _write_audit(
        db,
        request_id=req_id,
        action="ROLE_CHANGE",
        object_type="users",
        object_id=target.id,
        actor_user_id=admin_user.id,
        metadata={"old_roles": old_codes, "new_roles": sorted(set(normalized_codes))},
    )
    db.commit()

    return AdminUpdateUserRolesResponse(
        user_id=target.id,
        roles=sorted(set(normalized_codes)),
        revoked_sessions=revoked_sessions,
        message="Peran pengguna diperbarui dan seluruh sesi aktif pengguna telah dicabut.",
    )
