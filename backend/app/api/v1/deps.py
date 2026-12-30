"""GC-02 Authentication dependencies: HttpOnly opaque session + CSRF + Bearer JWT fallback + RBAC."""

from collections.abc import Callable
from dataclasses import dataclass
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import decode_access_token, hash_token
from app.core.session_auth import (
    get_permissions_for_roles,
    get_role_objects_for_user,
    has_active_core_consent,
    is_privileged,
    is_session_idle_expired,
    utcnow,
    verify_csrf_protection,
)
from app.db.session import get_db
from app.models.auth_access import AuthSession
from app.models.registration import GuardianLink, GuardianProfile, Role, StudentProfile, UserRole
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)
MUTATING_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


@dataclass
class AuthBundle:
    user: User
    session: AuthSession | None
    roles: list[Role]
    role_codes: list[str]
    permissions: list[str]
    scope: str
    auth_method: str  # "cookie" | "bearer"


def get_user_role_codes(db: Session, user: User) -> list[str]:
    codes = list(
        db.scalars(
            select(Role.code)
            .join(UserRole, UserRole.role_id == Role.id)
            .where(UserRole.user_id == user.id)
        ).all()
    )
    if not codes:
        legacy_map = {
            "super_admin": "SUPER_ADMIN",
            "guru": "GURU",
            "orang_tua": "GUARDIAN",
            "murid": "STUDENT",
        }
        mapped = legacy_map.get(user.role)
        if mapped:
            codes.append(mapped)
    return codes


def get_auth_bundle(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthBundle:
    now = utcnow()
    raw_cookie = request.cookies.get(settings.SESSION_COOKIE_NAME)

    # 1. Primary path: HttpOnly opaque session cookie (GC-02 Section 7)
    if raw_cookie:
        if request.method in MUTATING_METHODS:
            verify_csrf_protection(request)

        token_digest = hash_token(raw_cookie)
        session = db.scalar(
            select(AuthSession).where(AuthSession.session_token_hash == token_digest)
        )
        if not session or session.revoked_at is not None or session.expires_at < now:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Sesi tidak valid atau telah berakhir. Silakan masuk kembali.",
            )

        user = db.get(User, session.user_id)
        if not user or not user.active or user.status == "SUSPENDED":
            session.revoked_at = now
            session.revoke_reason = "ACCOUNT_SUSPENDED"
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Akun tidak dapat diakses.",
            )

        roles = get_role_objects_for_user(db, user)
        role_codes = [r.code for r in roles]
        privileged = is_privileged(role_codes)

        if is_session_idle_expired(session, now, privileged):
            session.revoked_at = now
            session.revoke_reason = "IDLE_TIMEOUT"
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Sesi berakhir karena tidak ada aktivitas. Silakan masuk kembali.",
            )

        # Live re-check of active child context if set (GC-02 Section 10 & AUTH-U06/U11)
        if session.active_student_id:
            student = db.get(StudentProfile, session.active_student_id)
            if not student or student.status == "SUSPENDED":
                session.active_student_id = None
            elif student.user_id != user.id:
                guardian = db.scalar(
                    select(GuardianProfile).where(GuardianProfile.user_id == user.id)
                )
                valid_link = (
                    db.scalar(
                        select(GuardianLink).where(
                            GuardianLink.guardian_id == guardian.id,
                            GuardianLink.student_id == student.id,
                            GuardianLink.status == "ACTIVE",
                        )
                    )
                    if guardian
                    else None
                )
                if not valid_link or not has_active_core_consent(db, student.id):
                    session.active_student_id = None

        # Controlled last_seen_at refresh (at most once per 60s to avoid excessive DB writes)
        if (now - session.last_seen_at).total_seconds() >= 60:
            session.last_seen_at = now
            db.commit()

        permissions = (
            get_permissions_for_roles(db, [r.id for r in roles])
            if session.scope == "FULL"
            else []
        )
        return AuthBundle(
            user=user,
            session=session,
            roles=roles,
            role_codes=role_codes,
            permissions=permissions,
            scope=session.scope,
            auth_method="cookie",
        )

    # 2. Fallback path: Bearer JWT (for API/Swagger/legacy clients)
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autentikasi diperlukan.",
        )

    try:
        payload = decode_access_token(credentials.credentials)
        raw_sub = payload.get("sub")
        if not isinstance(raw_sub, str):
            raise ValueError("Missing subject")
        user_uuid = UUID(raw_sub)
    except (jwt.PyJWTError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token tidak valid atau sudah kedaluwarsa.",
        ) from exc

    user = db.get(User, user_uuid)
    if not user or not user.active or user.status == "SUSPENDED":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Akun tidak ditemukan atau sedang dinonaktifkan.",
        )

    roles = get_role_objects_for_user(db, user)
    role_codes = [r.code for r in roles]
    derived_scope = "VERIFY_ONLY" if user.status == "PENDING_VERIFICATION" else "FULL"
    permissions = (
        get_permissions_for_roles(db, [r.id for r in roles])
        if derived_scope == "FULL"
        else []
    )
    return AuthBundle(
        user=user,
        session=None,
        roles=roles,
        role_codes=role_codes,
        permissions=permissions,
        scope=derived_scope,
        auth_method="bearer",
    )


def get_current_user(bundle: AuthBundle = Depends(get_auth_bundle)) -> User:
    return bundle.user


def get_verified_user(bundle: AuthBundle = Depends(get_auth_bundle)) -> User:
    if bundle.user.status != "ACTIVE" or bundle.scope == "VERIFY_ONLY":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Verifikasi email diperlukan sebelum melanjutkan.",
        )
    return bundle.user


def get_full_scope_bundle(bundle: AuthBundle = Depends(get_auth_bundle)) -> AuthBundle:
    if bundle.scope != "FULL" or bundle.user.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sesi Anda terbatas. Selesaikan verifikasi atau persetujuan yang diperlukan.",
        )
    return bundle


def require_roles(*allowed_roles: str) -> Callable[[AuthBundle], User]:
    normalized = {r.upper() for r in allowed_roles}

    def _checker(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
        user_codes = {c.upper() for c in bundle.role_codes}
        if bundle.user.role.upper() in normalized or bool(user_codes & normalized):
            return bundle.user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak memiliki hak akses untuk fitur ini.",
        )

    return _checker


def require_permissions(*required_perms: str) -> Callable[[AuthBundle], AuthBundle]:
    needed = set(required_perms)

    def _checker(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> AuthBundle:
        if not needed.issubset(set(bundle.permissions)):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Anda tidak memiliki izin untuk tindakan ini.",
            )
        return bundle

    return _checker
