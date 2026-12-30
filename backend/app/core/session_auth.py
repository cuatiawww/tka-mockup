"""GC-02 Server-side opaque session management, CSRF validation, rate limiting & access routing."""

from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from threading import Lock
from uuid import UUID

from fastapi import HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import generate_secure_token, hash_token
from app.models.auth_access import AuthSession, MfaCredential, Permission, RolePermission
from app.models.registration import (
    ConsentRecord,
    Grade,
    GuardianLink,
    GuardianProfile,
    Level,
    Role,
    School,
    StudentProfile,
    UserRole,
)
from app.models.user import User

PRIVILEGED_ROLES = frozenset({"ADMIN", "SUPER_ADMIN", "GURU", "TEACHER"})


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def is_privileged(role_codes: list[str]) -> bool:
    return any(code.upper() in PRIVILEGED_ROLES for code in role_codes)


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


# ---------------------------------------------------------------------------
# Sliding-Window Rate Limiter (AUTH-01, AUTH-U13)
# ---------------------------------------------------------------------------


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._buckets: dict[str, deque[datetime]] = defaultdict(deque)
        self._lock = Lock()

    def _prune(self, bucket: deque[datetime], cutoff: datetime) -> None:
        while bucket and bucket[0] < cutoff:
            bucket.popleft()

    def is_limited(self, key: str, max_attempts: int, window_minutes: int) -> bool:
        now = utcnow()
        cutoff = now - timedelta(minutes=window_minutes)
        with self._lock:
            bucket = self._buckets[key]
            self._prune(bucket, cutoff)
            return len(bucket) >= max_attempts

    def record(self, key: str, window_minutes: int) -> None:
        now = utcnow()
        cutoff = now - timedelta(minutes=window_minutes)
        with self._lock:
            bucket = self._buckets[key]
            self._prune(bucket, cutoff)
            bucket.append(now)

    def clear(self, key: str) -> None:
        with self._lock:
            self._buckets.pop(key, None)


login_limiter = SlidingWindowLimiter()
recovery_limiter = SlidingWindowLimiter()


# ---------------------------------------------------------------------------
# Cookie & CSRF Helpers (GC-02 Sections 7, 9, 10)
# ---------------------------------------------------------------------------


def _is_secure_request(request: Request) -> bool:
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    return proto == "https" or settings.APP_ENV == "production"


def set_session_cookies(
    response: Response,
    request: Request,
    raw_session_token: str,
    expires_at: datetime,
) -> str:
    secure = _is_secure_request(request)
    max_age = max(60, int((expires_at - utcnow()).total_seconds()))
    csrf_token = generate_secure_token()

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=raw_session_token,
        max_age=max_age,
        httponly=True,
        secure=secure,
        samesite="lax",
        path="/",
    )
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=max_age,
        httponly=False,
        secure=secure,
        samesite="lax",
        path="/",
    )
    return csrf_token


def clear_session_cookies(response: Response) -> None:
    response.delete_cookie(key=settings.SESSION_COOKIE_NAME, path="/")
    response.delete_cookie(key=settings.CSRF_COOKIE_NAME, path="/")


def verify_csrf_protection(request: Request) -> None:
    """Enforce Origin check and double-submit CSRF header on cookie-authenticated mutations."""
    origin = request.headers.get("origin")
    if origin:
        allowed = set(settings.CORS_ORIGINS)
        allowed.add(settings.FRONTEND_BASE_URL.rstrip("/"))
        # Allow same-origin host behind reverse proxy
        host = request.headers.get("x-forwarded-host") or request.headers.get("host")
        proto = request.headers.get("x-forwarded-proto", request.url.scheme)
        if host:
            allowed.add(f"{proto}://{host}")
        if origin.rstrip("/") not in {a.rstrip("/") for a in allowed}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Permintaan ditolak karena sumber asal tidak diizinkan.",
            )

    csrf_cookie = request.cookies.get(settings.CSRF_COOKIE_NAME)
    csrf_header = request.headers.get("x-csrf-token")
    if not csrf_cookie or not csrf_header or csrf_cookie != csrf_header:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Token keamanan sesi tidak valid. Muat ulang halaman lalu coba lagi.",
        )


# ---------------------------------------------------------------------------
# Session Lifetimes & Creation
# ---------------------------------------------------------------------------


def compute_session_expiry(now: datetime, remember_me: bool, privileged: bool) -> tuple[datetime, bool]:
    """GC-02 Section 10: Admin never gets remember_me; standard 12h / remember 7d / admin 8h."""
    if privileged:
        return now + timedelta(hours=settings.ADMIN_SESSION_ABSOLUTE_HOURS), False
    if remember_me:
        return now + timedelta(days=settings.REMEMBER_ME_ABSOLUTE_DAYS), True
    return now + timedelta(hours=settings.SESSION_ABSOLUTE_HOURS), False


def is_session_idle_expired(session: AuthSession, now: datetime, privileged: bool) -> bool:
    if privileged:
        idle_limit = timedelta(minutes=settings.ADMIN_SESSION_IDLE_MINUTES)
    elif session.remember_me:
        idle_limit = timedelta(hours=settings.REMEMBER_ME_IDLE_HOURS)
    else:
        idle_limit = timedelta(minutes=settings.SESSION_IDLE_MINUTES)
    return (now - session.last_seen_at) > idle_limit


def create_auth_session(
    db: Session,
    user: User,
    scope: str,
    active_role_id: UUID | None,
    active_student_id: UUID | None,
    remember_me: bool,
    privileged: bool,
    mfa_verified_at: datetime | None = None,
) -> tuple[AuthSession, str]:
    now = utcnow()
    expires_at, effective_remember = compute_session_expiry(now, remember_me, privileged)
    raw_token = generate_secure_token()
    session = AuthSession(
        user_id=user.id,
        session_token_hash=hash_token(raw_token),
        scope=scope,
        active_role_id=active_role_id,
        active_student_id=active_student_id,
        remember_me=effective_remember,
        created_at=now,
        last_seen_at=now,
        expires_at=expires_at,
        mfa_verified_at=mfa_verified_at,
    )
    db.add(session)
    db.flush()
    return session, raw_token


def revoke_all_user_sessions(db: Session, user_id: UUID, reason: str) -> int:
    now = utcnow()
    active_sessions = db.scalars(
        select(AuthSession).where(
            AuthSession.user_id == user_id,
            AuthSession.revoked_at.is_(None),
        )
    ).all()
    for sess in active_sessions:
        sess.revoked_at = now
        sess.revoke_reason = reason
    return len(active_sessions)


# ---------------------------------------------------------------------------
# Role, Permission, Consent & Context Resolution (GC-02 Sections 4 & 5)
# ---------------------------------------------------------------------------


def get_role_objects_for_user(db: Session, user: User) -> list[Role]:
    roles = list(
        db.scalars(
            select(Role)
            .join(UserRole, UserRole.role_id == Role.id)
            .where(UserRole.user_id == user.id)
        ).all()
    )
    if not roles:
        legacy_map = {
            "super_admin": "SUPER_ADMIN",
            "guru": "GURU",
            "orang_tua": "GUARDIAN",
            "murid": "STUDENT",
        }
        code = legacy_map.get(user.role, "STUDENT")
        role = db.scalar(select(Role).where(Role.code == code))
        if role:
            roles.append(role)
    return roles


def get_permissions_for_roles(db: Session, role_ids: list[UUID]) -> list[str]:
    if not role_ids:
        return []
    codes = db.scalars(
        select(Permission.code)
        .join(RolePermission, RolePermission.permission_id == Permission.id)
        .where(RolePermission.role_id.in_(role_ids))
    ).all()
    return sorted(set(codes))


def has_active_core_consent(db: Session, student_id: UUID) -> bool:
    latest = db.scalar(
        select(ConsentRecord)
        .where(ConsentRecord.student_id == student_id, ConsentRecord.purpose == "CORE")
        .order_by(ConsentRecord.recorded_at.desc())
    )
    return bool(latest and latest.granted)


def has_enrolled_mfa(db: Session, user_id: UUID) -> bool:
    cred = db.scalar(
        select(MfaCredential).where(
            MfaCredential.user_id == user_id,
            MfaCredential.revoked_at.is_(None),
        )
    )
    return cred is not None


def get_accessible_children_for_guardian(db: Session, user_id: UUID) -> list[dict]:
    """Return ONLY active linked child profiles with active CORE consent (AUTH-05, AUTH-U05/U06)."""
    guardian = db.scalar(select(GuardianProfile).where(GuardianProfile.user_id == user_id))
    if not guardian:
        return []

    links = db.scalars(
        select(GuardianLink)
        .where(
            GuardianLink.guardian_id == guardian.id,
            GuardianLink.status == "ACTIVE",
        )
        .order_by(GuardianLink.created_at.asc())
    ).all()

    results: list[dict] = []
    for link in links:
        student = db.get(StudentProfile, link.student_id)
        if not student or student.status != "ACTIVE":
            continue
        if not has_active_core_consent(db, student.id):
            continue
        level = db.get(Level, student.level_id)
        grade = db.get(Grade, student.grade_id)
        school = db.get(School, student.school_id) if student.school_id else None
        results.append(
            {
                "id": student.id,
                "full_name": student.full_name,
                "level_code": level.code if level else "",
                "level_name": level.name if level else "",
                "grade_name": grade.name if grade else "",
                "school_name": school.name if school else None,
                "status": student.status,
                "relationship": link.relationship,
                "is_sd_managed": student.user_id is None,
            }
        )
    return results


def build_student_context_dict(db: Session, student: StudentProfile) -> dict:
    level = db.get(Level, student.level_id)
    grade = db.get(Grade, student.grade_id)
    school = db.get(School, student.school_id) if student.school_id else None
    return {
        "id": student.id,
        "full_name": student.full_name,
        "level_code": level.code if level else "",
        "level_name": level.name if level else "",
        "grade_name": grade.name if grade else "",
        "school_name": school.name if school else None,
        "status": student.status,
        "is_sd_managed": student.user_id is None,
    }


def evaluate_initial_session_state(
    db: Session,
    user: User,
    roles: list[Role],
) -> tuple[str, UUID | None, UUID | None, str]:
    """
    Determine initial (scope, active_role_id, active_student_id, next_route) at login (GC-02 Section 4).
    """
    role_codes = [r.code for r in roles]
    primary_role = roles[0] if roles else None

    if user.status == "SUSPENDED" or not user.active:
        return "SUSPENDED", None, None, "/auth/access-restricted"

    if user.status == "PENDING_VERIFICATION":
        return "VERIFY_ONLY", None, None, "/auth/verify-pending"

    # Privileged roles (SUPER_ADMIN / ADMIN / GURU / TEACHER)
    if is_privileged(role_codes):
        needs_mfa = settings.REQUIRE_ADMIN_MFA or has_enrolled_mfa(db, user.id)
        if needs_mfa:
            return "MFA_PENDING", primary_role.id if primary_role else None, None, "/auth/mfa"
        return "FULL", primary_role.id if primary_role else None, None, "/cms"

    # Guardian account
    if "GUARDIAN" in role_codes:
        guardian_role = next((r for r in roles if r.code == "GUARDIAN"), primary_role)
        return "FULL", guardian_role.id if guardian_role else None, None, "/guardian/dashboard"

    # Student self-managed account
    own_student = db.scalar(select(StudentProfile).where(StudentProfile.user_id == user.id))
    if own_student:
        if own_student.status == "PENDING_CONSENT":
            return "CONSENT_ONLY", None, own_student.id, "/auth/consent-pending"
        if own_student.status == "SUSPENDED":
            return "SUSPENDED", None, own_student.id, "/auth/access-restricted"
        if own_student.status == "PENDING_VERIFICATION":
            return "VERIFY_ONLY", None, own_student.id, "/auth/verify-pending"
        return (
            "FULL",
            primary_role.id if primary_role else None,
            own_student.id,
            "/lms",
        )

    return "FULL", primary_role.id if primary_role else None, None, "/lms"
