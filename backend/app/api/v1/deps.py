from collections.abc import Callable
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.registration import Role, UserRole
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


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


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token autentikasi diperlukan.",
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
    return user


def get_verified_user(current_user: User = Depends(get_current_user)) -> User:
    if current_user.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Verifikasi email diperlukan sebelum melanjutkan.",
        )
    return current_user


def require_roles(*allowed_roles: str) -> Callable[[User, Session], User]:
    normalized = {r.upper() for r in allowed_roles}

    def _checker(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> User:
        user_codes = {c.upper() for c in get_user_role_codes(db, current_user)}
        if current_user.role.upper() in normalized or bool(user_codes & normalized):
            return current_user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak memiliki hak akses untuk fitur ini.",
        )

    return _checker
