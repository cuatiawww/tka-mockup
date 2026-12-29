"""Modul 01 Registrasi & Authentication endpoints (FTS v0.2)."""

from datetime import date, datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, get_user_role_codes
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
from app.db.session import get_db
from app.models.registration import (
    AccountConsent,
    AuditLog,
    AuthToken,
    ConsentRecord,
    Grade,
    GuardianInvite,
    GuardianProfile,
    Level,
    Role,
    School,
    SchoolRequest,
    StudentProfile,
    UserRole,
)
from app.models.user import User
from app.schemas.auth import AuthResponse, LoginRequest, UserPublic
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

GENERIC_REGISTER_MESSAGE = (
    "Jika alamat email dapat digunakan, kami akan mengirim petunjuk berikutnya. Cek kotak masuk."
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

    # Validate flow-specific inputs BEFORE checking duplicate email so validation feedback stays consistent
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
                detail="Persetujuan pemrosesan data inti (CORE) wajib dicentang.",
            )

    # REG-01: Case-insensitive email uniqueness with generic public response (anti-enumeration)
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
    db: Session = Depends(get_db),
) -> VerifyEmailResponse:
    """Atomic Transaction T2: consume one-time verification token with row lock and evaluate profile status."""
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
        latest_core = db.scalar(
            select(ConsentRecord)
            .where(ConsentRecord.student_id == student_profile.id, ConsentRecord.purpose == "CORE")
            .order_by(ConsentRecord.recorded_at.desc())
        )
        if latest_core and latest_core.granted:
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

    roles = get_user_role_codes(db, user)
    access_token = create_access_token(str(user.id), user.role, roles)

    msg = (
        "Email berhasil diverifikasi. Menunggu persetujuan orang tua sebelum profil siswa aktif."
        if requires_guardian_consent
        else "Email berhasil diverifikasi. Akun Anda sudah aktif."
    )

    return VerifyEmailResponse(
        message=msg,
        user_status=user.status,
        roles=roles,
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
    payload: ResendVerificationRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> GenericAcceptedResponse:
    """Revoke previous active EMAIL_VERIFY token and issue a fresh 30-minute token."""
    req_id = _request_id(request)
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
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


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email atau kata sandi tidak sesuai.",
        )
    if not user.active or user.status == "SUSPENDED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akun ini sedang dinonaktifkan oleh Admin Pusat.",
        )
    if user.status == "PENDING_VERIFICATION":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email akun Anda belum diverifikasi. Silakan cek kotak masuk email.",
        )

    user.last_login_at = _utcnow()
    db.commit()
    db.refresh(user)

    roles = get_user_role_codes(db, user)
    token = create_access_token(str(user.id), user.role, roles)
    return AuthResponse(access_token=token, user=UserPublic.model_validate(user))


@router.get("/me", response_model=UserPublic)
def me(current_user: User = Depends(get_current_user)) -> UserPublic:
    return UserPublic.model_validate(current_user)
