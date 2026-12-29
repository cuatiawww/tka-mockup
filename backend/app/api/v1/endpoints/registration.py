"""Modul 01 Registrasi master data, guardian/child linking, consents & admin school review (FTS v0.2)."""

from datetime import date, datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, get_user_role_codes, get_verified_user, require_roles
from app.core.config import settings
from app.core.security import generate_secure_token, hash_token
from app.db.session import get_db
from app.models.registration import (
    AuditLog,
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
from app.schemas.registration import (
    AdminSchoolRequestReviewRequest,
    AdminSchoolRequestReviewResponse,
    CreateChildStudentRequest,
    CreateChildStudentResponse,
    DevPreviewLinks,
    GenericAcceptedResponse,
    GradeOut,
    GuardianLinkConfirmRequest,
    GuardianLinkConfirmResponse,
    LevelOut,
    RecordConsentRequest,
    RecordConsentResponse,
    RegistrationStatusResponse,
    SchoolListResponse,
    SchoolOut,
    SendGuardianInviteRequest,
    StudentStatusSummary,
)

router = APIRouter(tags=["registration"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _request_id(request: Request) -> str:
    return request.headers.get("x-request-id") or f"req-{uuid4().hex[:12]}"


def _compute_age_years(birth_date: date, today: date) -> int:
    return today.year - birth_date.year - (
        (today.month, today.day) < (birth_date.month, birth_date.day)
    )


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


def _build_student_summary(
    db: Session,
    profile: StudentProfile,
    relationship: str | None = None,
    link_status: str | None = None,
) -> StudentStatusSummary:
    level = db.get(Level, profile.level_id)
    grade = db.get(Grade, profile.grade_id)
    school = db.get(School, profile.school_id) if profile.school_id else None
    school_req = db.scalar(
        select(SchoolRequest)
        .where(SchoolRequest.student_id == profile.id)
        .order_by(SchoolRequest.created_at.desc())
    )
    latest_invite = db.scalar(
        select(GuardianInvite)
        .where(GuardianInvite.student_id == profile.id)
        .order_by(GuardianInvite.created_at.desc())
    )
    return StudentStatusSummary(
        id=profile.id,
        full_name=profile.full_name,
        birth_date=profile.birth_date,
        level_code=level.code if level else "",
        level_name=level.name if level else "",
        grade_name=grade.name if grade else "",
        school_name=school.name if school else None,
        school_request_name=school_req.name if school_req else None,
        school_request_status=school_req.status if school_req else None,
        status=profile.status,
        relationship=relationship,
        link_status=link_status,
        guardian_invite_email=latest_invite.email if latest_invite else None,
        guardian_invite_status=latest_invite.status if latest_invite else None,
    )


# ---------------------------------------------------------------------------
# 1. Public Master Data: Levels, Grades, Schools
# ---------------------------------------------------------------------------


@router.get("/registration/levels", response_model=list[LevelOut])
def list_levels(db: Session = Depends(get_db)) -> list[LevelOut]:
    rows = db.scalars(select(Level).where(Level.is_active.is_(True))).all()
    order_map = {"SD": 1, "SMP": 2, "SMA": 3}
    sorted_rows = sorted(rows, key=lambda r: order_map.get(r.code, 99))
    return [LevelOut.model_validate(r) for r in sorted_rows]


@router.get("/registration/grades", response_model=list[GradeOut])
def list_grades(
    level_id: UUID = Query(..., description="UUID jenjang dari /registration/levels"),
    db: Session = Depends(get_db),
) -> list[GradeOut]:
    rows = db.scalars(
        select(Grade)
        .where(Grade.level_id == level_id, Grade.is_active.is_(True))
        .order_by(Grade.grade_no.asc())
    ).all()
    return [GradeOut.model_validate(r) for r in rows]


@router.get("/registration/schools", response_model=SchoolListResponse)
def list_schools(
    level_id: UUID | None = Query(default=None),
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    per_page: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> SchoolListResponse:
    stmt = select(School).where(School.status == "ACTIVE")
    if level_id is not None:
        stmt = stmt.where(School.level_id == level_id)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                School.name.ilike(pattern),
                School.npsn.ilike(pattern),
                School.city.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(School.name.asc()).offset((page - 1) * per_page).limit(per_page)
    ).all()
    return SchoolListResponse(
        items=[SchoolOut.model_validate(r) for r in rows],
        total=total,
        page=page,
        per_page=per_page,
    )


# ---------------------------------------------------------------------------
# 2. Guardian Adds Child Profile (Transaction T3 — Alur SD / Multi-Anak)
# ---------------------------------------------------------------------------


@router.post(
    "/students",
    response_model=CreateChildStudentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_child_student(
    payload: CreateChildStudentRequest,
    request: Request,
    current_user: User = Depends(get_verified_user),
    db: Session = Depends(get_db),
) -> CreateChildStudentResponse:
    """Verified guardian creates a child student profile (user_id NULL), link, and CORE consent."""
    req_id = _request_id(request)
    roles = set(get_user_role_codes(db, current_user))
    if "GUARDIAN" not in roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya akun orang tua/wali terverifikasi yang dapat menambahkan profil anak.",
        )

    if not payload.core_consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Persetujuan pemrosesan data anak (CORE) wajib dicentang.",
        )

    today = _utcnow().date()
    if payload.birth_date > today:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tanggal lahir tidak boleh di masa depan.",
        )

    level = db.get(Level, payload.level_id)
    if not level or not level.is_active:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Jenjang pendidikan tidak valid.",
        )

    grade = db.get(Grade, payload.grade_id)
    if not grade or not grade.is_active or grade.level_id != level.id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Pilih kelas yang sesuai dengan jenjang.",
        )

    school: School | None = None
    if payload.school_id is not None:
        school = db.get(School, payload.school_id)
        if not school or school.status != "ACTIVE" or school.level_id != level.id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Sekolah yang dipilih tidak cocok dengan jenjang.",
            )
    elif payload.school_request is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Pilih sekolah dari daftar atau ajukan nama sekolah baru.",
        )

    guardian_profile = db.scalar(
        select(GuardianProfile).where(GuardianProfile.user_id == current_user.id)
    )
    if not guardian_profile:
        guardian_profile = GuardianProfile(user_id=current_user.id, full_name=current_user.name)
        db.add(guardian_profile)
        db.flush()

    # REG-07: relationship OTHER requires admin review before active child access
    needs_review = payload.relationship == "OTHER"
    link_status = "PENDING_REVIEW" if needs_review else "ACTIVE"
    student_status = "PENDING_CONSENT" if needs_review else "ACTIVE"
    now = _utcnow()

    student_profile = StudentProfile(
        user_id=None,
        full_name=payload.full_name.strip(),
        birth_date=payload.birth_date,
        level_id=level.id,
        grade_id=grade.id,
        school_id=school.id if school else None,
        status=student_status,
    )
    db.add(student_profile)
    db.flush()

    school_request_status: str | None = None
    if school is None and payload.school_request is not None:
        db.add(
            SchoolRequest(
                student_id=student_profile.id,
                requester_user_id=current_user.id,
                name=payload.school_request.name.strip(),
                city=payload.school_request.city.strip() if payload.school_request.city else None,
                status="PENDING",
            )
        )
        school_request_status = "PENDING"

    link = GuardianLink(
        guardian_id=guardian_profile.id,
        student_id=student_profile.id,
        relationship=payload.relationship,
        status=link_status,
        verified_at=None if needs_review else now,
    )
    db.add(link)
    db.flush()

    db.add(
        ConsentRecord(
            student_id=student_profile.id,
            guardian_id=guardian_profile.id,
            actor_user_id=current_user.id,
            purpose="CORE",
            policy_version=payload.policy_version or settings.CURRENT_CORE_CONSENT_VERSION,
            granted=True,
        )
    )
    _write_audit(
        db,
        request_id=req_id,
        action="GUARDIAN_ADD_CHILD",
        object_type="student_profiles",
        object_id=student_profile.id,
        actor_user_id=current_user.id,
        metadata={"relationship": payload.relationship, "link_status": link_status},
    )
    db.commit()

    msg = (
        "Profil anak tersimpan dan hubungan wali sedang menunggu tinjauan admin."
        if needs_review
        else "Profil anak berhasil dibuat dan langsung aktif!"
    )
    return CreateChildStudentResponse(
        student_profile_id=student_profile.id,
        student_status=student_status,
        link_id=link.id,
        link_status=link_status,
        school_request_status=school_request_status,
        message=msg,
    )


# ---------------------------------------------------------------------------
# 3. Student Sends / Resends Guardian Invite (REG-04, REG-05)
# ---------------------------------------------------------------------------


@router.post(
    "/students/{student_id}/guardian-invites",
    response_model=GenericAcceptedResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def send_guardian_invite(
    student_id: UUID,
    payload: SendGuardianInviteRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GenericAcceptedResponse:
    req_id = _request_id(request)
    student = db.get(StudentProfile, student_id)
    if not student or student.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak berwenang mengirim undangan wali untuk profil ini.",
        )

    guardian_email = payload.guardian_email.strip().lower()
    if guardian_email == current_user.email.strip().lower():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Gunakan alamat email orang tua atau wali yang berbeda.",
        )

    now = _utcnow()
    # REG-05: Revoke previous active PENDING invites before issuing a new one
    prev_invites = db.scalars(
        select(GuardianInvite).where(
            GuardianInvite.student_id == student.id,
            GuardianInvite.status == "PENDING",
        )
    ).all()
    for inv in prev_invites:
        inv.status = "REVOKED"

    raw_token = generate_secure_token()
    db.add(
        GuardianInvite(
            student_id=student.id,
            email=guardian_email,
            token_hash=hash_token(raw_token),
            expires_at=now + timedelta(hours=settings.GUARDIAN_INVITE_TOKEN_TTL_HOURS),
            status="PENDING",
        )
    )
    _write_audit(
        db,
        request_id=req_id,
        action="GUARDIAN_INVITE_SENT",
        object_type="student_profiles",
        object_id=student.id,
        actor_user_id=current_user.id,
    )
    db.commit()

    dev_preview = None
    if settings.APP_ENV == "development":
        base = settings.FRONTEND_BASE_URL.rstrip("/")
        dev_preview = DevPreviewLinks(
            guardian_invite_token=raw_token,
            guardian_invite_url=f"{base}/register/guardian-invite?token={raw_token}",
            student_profile_id=student.id,
        )

    return GenericAcceptedResponse(
        message="Undangan persetujuan wali telah dikirim ulang ke email orang tua/wali.",
        dev_preview=dev_preview,
    )


# ---------------------------------------------------------------------------
# 4. Guardian Accepts Invite & Confirms Relationship + CORE Consent
# ---------------------------------------------------------------------------


@router.post(
    "/guardians/link",
    response_model=GuardianLinkConfirmResponse,
    status_code=status.HTTP_201_CREATED,
)
def confirm_guardian_link(
    payload: GuardianLinkConfirmRequest,
    request: Request,
    current_user: User = Depends(get_verified_user),
    db: Session = Depends(get_db),
) -> GuardianLinkConfirmResponse:
    """Atomic Transaction T3: Verified guardian confirms invitation token, relationship & CORE consent."""
    req_id = _request_id(request)
    if not payload.core_consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Persetujuan pemrosesan data anak (CORE) wajib dicentang.",
        )

    now = _utcnow()
    token_digest = hash_token(payload.invitation_token.strip())
    invite = db.scalar(
        select(GuardianInvite)
        .where(GuardianInvite.token_hash == token_digest)
        .with_for_update()
    )
    if not invite or invite.status != "PENDING" or invite.expires_at < now:
        if invite and invite.status == "PENDING" and invite.expires_at < now:
            invite.status = "EXPIRED"
            db.commit()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tautan sudah tidak berlaku. Kirim tautan baru.",
        )

    # REG-07: Recipient email must strictly match verified guardian account email
    if current_user.email.strip().lower() != invite.email.strip().lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Undangan ini ditujukan untuk alamat email wali yang berbeda.",
        )

    student = db.get(StudentProfile, invite.student_id)
    if not student:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profil siswa tidak ditemukan.",
        )

    # Ensure GUARDIAN role & GuardianProfile exist for this verified user
    guardian_role = db.scalar(select(Role).where(Role.code == "GUARDIAN"))
    if guardian_role:
        has_role = db.scalar(
            select(UserRole).where(
                UserRole.user_id == current_user.id, UserRole.role_id == guardian_role.id
            )
        )
        if not has_role:
            db.add(UserRole(user_id=current_user.id, role_id=guardian_role.id))

    guardian_profile = db.scalar(
        select(GuardianProfile).where(GuardianProfile.user_id == current_user.id)
    )
    if not guardian_profile:
        guardian_profile = GuardianProfile(user_id=current_user.id, full_name=current_user.name)
        db.add(guardian_profile)
        db.flush()

    needs_review = payload.relationship == "OTHER"
    link_status = "PENDING_REVIEW" if needs_review else "ACTIVE"

    link = db.scalar(
        select(GuardianLink).where(
            GuardianLink.guardian_id == guardian_profile.id,
            GuardianLink.student_id == student.id,
        )
    )
    if not link:
        link = GuardianLink(
            guardian_id=guardian_profile.id,
            student_id=student.id,
            relationship=payload.relationship,
            status=link_status,
            verified_at=None if needs_review else now,
        )
        db.add(link)
        db.flush()
    else:
        link.relationship = payload.relationship
        link.status = link_status
        link.verified_at = None if needs_review else now

    invite.status = "ACCEPTED"
    invite.accepted_at = now

    db.add(
        ConsentRecord(
            student_id=student.id,
            guardian_id=guardian_profile.id,
            actor_user_id=current_user.id,
            purpose="CORE",
            policy_version=payload.policy_version or settings.CURRENT_CORE_CONSENT_VERSION,
            granted=True,
        )
    )

    # REG-06: Activate student profile atomically once student account verified & CORE consent active
    student_user = db.get(User, student.user_id) if student.user_id else None
    if not needs_review and (student_user is None or student_user.status == "ACTIVE"):
        student.status = "ACTIVE"
        if student_user:
            student_user.parent_consent = True
            student_user.parent_name = guardian_profile.full_name

    _write_audit(
        db,
        request_id=req_id,
        action="GUARDIAN_LINK_CONFIRMED",
        object_type="guardian_links",
        object_id=link.id,
        actor_user_id=current_user.id,
        metadata={"student_id": str(student.id), "link_status": link_status},
    )
    db.commit()

    msg = (
        "Persetujuan dicatat dan hubungan wali sedang menunggu tinjauan admin."
        if needs_review
        else "Persetujuan berhasil dikonfirmasi. Profil siswa kini aktif!"
    )
    return GuardianLinkConfirmResponse(
        link_id=link.id,
        link_status=link.status,
        student_profile_id=student.id,
        student_status=student.status,
        message=msg,
    )


# ---------------------------------------------------------------------------
# 5. Append-Only Student Consent Event (Grant / Revoke — REG-08)
# ---------------------------------------------------------------------------


@router.post(
    "/students/{student_id}/consents",
    response_model=RecordConsentResponse,
    status_code=status.HTTP_201_CREATED,
)
def record_student_consent(
    student_id: UUID,
    payload: RecordConsentRequest,
    request: Request,
    current_user: User = Depends(get_verified_user),
    db: Session = Depends(get_db),
) -> RecordConsentResponse:
    req_id = _request_id(request)
    student = db.get(StudentProfile, student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profil siswa tidak ditemukan.")

    guardian_id: UUID | None = None
    is_authorized = False

    # Case 1: Verified active guardian linked to this student
    guardian_profile = db.scalar(
        select(GuardianProfile).where(GuardianProfile.user_id == current_user.id)
    )
    if guardian_profile:
        active_link = db.scalar(
            select(GuardianLink).where(
                GuardianLink.guardian_id == guardian_profile.id,
                GuardianLink.student_id == student.id,
                GuardianLink.status == "ACTIVE",
            )
        )
        if active_link:
            is_authorized = True
            guardian_id = guardian_profile.id

    # Case 2: Adult self-registered student managing own consent
    if not is_authorized and student.user_id == current_user.id:
        age_years = _compute_age_years(student.birth_date, _utcnow().date())
        if age_years >= settings.MINOR_CONSENT_AGE_THRESHOLD:
            is_authorized = True

    if not is_authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak berwenang mengubah persetujuan profil siswa ini.",
        )

    consent = ConsentRecord(
        student_id=student.id,
        guardian_id=guardian_id,
        actor_user_id=current_user.id,
        purpose=payload.purpose,
        policy_version=payload.policy_version or settings.CURRENT_CORE_CONSENT_VERSION,
        granted=payload.granted,
    )
    db.add(consent)
    db.flush()

    # REG-08: Revoking CORE restricts child profile without deleting history
    if payload.purpose == "CORE":
        if not payload.granted:
            student.status = "SUSPENDED"
        elif student.status == "SUSPENDED" or student.status == "PENDING_CONSENT":
            student.status = "ACTIVE"

    _write_audit(
        db,
        request_id=req_id,
        action="CONSENT_RECORDED",
        object_type="consent_records",
        object_id=consent.id,
        actor_user_id=current_user.id,
        metadata={
            "student_id": str(student.id),
            "purpose": payload.purpose,
            "granted": payload.granted,
        },
    )
    db.commit()

    return RecordConsentResponse(
        consent_id=consent.id,
        student_profile_id=student.id,
        purpose=consent.purpose,
        granted=consent.granted,
        student_status=student.status,
        recorded_at=consent.recorded_at,
    )


# ---------------------------------------------------------------------------
# 6. Authenticated Registration & Profile Status
# ---------------------------------------------------------------------------


@router.get("/registration/status", response_model=RegistrationStatusResponse)
def get_registration_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RegistrationStatusResponse:
    roles = get_user_role_codes(db, current_user)
    own_profile = db.scalar(
        select(StudentProfile).where(StudentProfile.user_id == current_user.id)
    )
    guardian_profile = db.scalar(
        select(GuardianProfile).where(GuardianProfile.user_id == current_user.id)
    )

    children: list[StudentStatusSummary] = []
    if guardian_profile:
        links = db.scalars(
            select(GuardianLink)
            .where(
                GuardianLink.guardian_id == guardian_profile.id,
                GuardianLink.status != "REVOKED",
            )
            .order_by(GuardianLink.created_at.asc())
        ).all()
        for link in links:
            child = db.get(StudentProfile, link.student_id)
            if child:
                children.append(
                    _build_student_summary(
                        db, child, relationship=link.relationship, link_status=link.status
                    )
                )

    return RegistrationStatusResponse(
        user_id=current_user.id,
        email=current_user.email,
        phone=current_user.phone,
        user_status=current_user.status,
        email_verified_at=current_user.email_verified_at,
        roles=roles,
        guardian_full_name=guardian_profile.full_name if guardian_profile else None,
        own_student_profile=_build_student_summary(db, own_profile) if own_profile else None,
        children=children,
    )


# ---------------------------------------------------------------------------
# 7. Admin Pusat Reviews Pending School Requests (REG-10)
# ---------------------------------------------------------------------------


@router.post(
    "/admin/school-requests/{request_id}/review",
    response_model=AdminSchoolRequestReviewResponse,
)
def review_school_request(
    request_id: UUID,
    payload: AdminSchoolRequestReviewRequest,
    request: Request,
    admin_user: User = Depends(require_roles("SUPER_ADMIN")),
    db: Session = Depends(get_db),
) -> AdminSchoolRequestReviewResponse:
    req_id = _request_id(request)
    school_req = db.get(SchoolRequest, request_id)
    if not school_req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pengajuan sekolah tidak ditemukan.",
        )

    student = db.get(StudentProfile, school_req.student_id)
    if not student:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profil siswa terkait tidak ditemukan.",
        )

    resolved_school_id: UUID | None = None
    if payload.decision == "APPROVED":
        if payload.school_id:
            school = db.get(School, payload.school_id)
            if not school or school.level_id != student.level_id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Sekolah master tujuan tidak valid atau beda jenjang.",
                )
        else:
            school = School(
                npsn=payload.new_school_npsn.strip() if payload.new_school_npsn else None,
                name=school_req.name,
                level_id=student.level_id,
                city=school_req.city or "Indonesia",
                province=payload.new_school_province or "Indonesia",
                status="ACTIVE",
            )
            db.add(school)
            db.flush()

        school_req.status = "APPROVED"
        school_req.school_id = school.id
        student.school_id = school.id
        resolved_school_id = school.id
    else:
        school_req.status = "REJECTED"

    _write_audit(
        db,
        request_id=req_id,
        action="SCHOOL_REQUEST_REVIEWED",
        object_type="school_requests",
        object_id=school_req.id,
        actor_user_id=admin_user.id,
        metadata={
            "decision": payload.decision,
            "school_id": str(resolved_school_id) if resolved_school_id else None,
            "note": payload.note,
        },
    )
    db.commit()

    return AdminSchoolRequestReviewResponse(
        request_id=school_req.id,
        status=school_req.status,
        school_id=resolved_school_id,
        student_profile_id=student.id,
        message=f"Pengajuan sekolah berhasil diproses ({school_req.status}).",
    )
