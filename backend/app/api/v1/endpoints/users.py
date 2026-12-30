"""Full Admin CRUD endpoints for Account Management (`/api/v1/users`)."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.v1.deps import require_roles
from app.core.security import hash_password
from app.core.session_auth import revoke_all_user_sessions
from app.db.session import get_db
from app.models.auth_access import AuthSession
from app.models.registration import AuditLog, GuardianProfile, Role, UserRole
from app.models.user import User
from app.schemas.auth import AdminCreateUserRequest, AdminUpdateUserRequest, UserPublic

router = APIRouter(prefix="/users", tags=["users"])

LEGACY_TO_RBAC_ROLE: dict[str, str] = {
    "super_admin": "SUPER_ADMIN",
    "guru": "GURU",
    "orang_tua": "GUARDIAN",
    "murid": "STUDENT",
    "sekolah": "ADMIN",
    "psikolog": "GURU",
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _req_id(request: Request) -> str:
    return request.headers.get("X-Request-Id") or str(uuid4())


def _sync_rbac_role(db: Session, user: User, role_str: str) -> None:
    target_code = LEGACY_TO_RBAC_ROLE.get(role_str, "STUDENT")
    role_obj = db.scalar(select(Role).where(Role.code == target_code))
    if not role_obj:
        return
    db.execute(delete(UserRole).where(UserRole.user_id == user.id))
    db.add(UserRole(user_id=user.id, role_id=role_obj.id))

    if target_code == "GUARDIAN":
        existing_gp = db.scalar(
            select(GuardianProfile).where(GuardianProfile.user_id == user.id)
        )
        if not existing_gp:
            db.add(GuardianProfile(user_id=user.id, full_name=user.name))


@router.get("", response_model=list[UserPublic])
def list_users(
    role: str | None = Query(default=None),
    query: str | None = Query(default=None, max_length=120),
    active: bool | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("SUPER_ADMIN", "ADMIN", "GURU", "SEKOLAH")),
) -> list[UserPublic]:
    stmt = select(User)
    if role and role != "all":
        stmt = stmt.where(User.role == role)
    if active is not None:
        stmt = stmt.where(User.active.is_(active))
    if query and query.strip():
        pat = f"%{query.strip()}%"
        stmt = stmt.where(
            or_(
                User.name.ilike(pat),
                User.email.ilike(pat),
                User.kelas.ilike(pat),
                User.school_name.ilike(pat),
            )
        )
    users = db.scalars(stmt.order_by(User.created_at.desc())).all()
    return [UserPublic.model_validate(u) for u in users]


@router.get("/{user_id}", response_model=UserPublic)
def get_user_detail(
    user_id: UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("SUPER_ADMIN", "ADMIN")),
) -> UserPublic:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Pengguna tidak ditemukan."
        )
    return UserPublic.model_validate(user)


@router.post("", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: AdminCreateUserRequest,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SUPER_ADMIN", "ADMIN")),
) -> UserPublic:
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email sudah terdaftar di sistem.",
        )

    now = _utcnow()
    user = User(
        name=payload.name.strip(),
        email=email,
        phone=payload.phone.strip() if payload.phone else None,
        password_hash=hash_password(payload.password),
        status="ACTIVE",
        email_verified_at=now,
        role=payload.role,
        active=True,
        nisn=payload.nisn.strip() if payload.nisn else None,
        jenjang=payload.jenjang if payload.role == "murid" else None,
        kelas=payload.kelas.strip() if payload.kelas else None,
        school_name=payload.school_name.strip() if payload.school_name else None,
        chosen_subject_ids=payload.chosen_subject_ids,
        parent_name=payload.parent_name.strip() if payload.parent_name else None,
        parent_consent=payload.parent_consent,
        is_demo_seed=False,
    )
    db.add(user)
    db.flush()

    _sync_rbac_role(db, user, payload.role)

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="ADMIN_USER_CREATED",
            object_type="user",
            object_id=user.id,
            request_id=_req_id(request),
            event_metadata={"email": user.email, "role": user.role},
        )
    )
    db.commit()
    db.refresh(user)
    return UserPublic.model_validate(user)


@router.patch("/{user_id}", response_model=UserPublic)
def update_user(
    user_id: UUID,
    payload: AdminUpdateUserRequest,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SUPER_ADMIN", "ADMIN")),
) -> UserPublic:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Pengguna tidak ditemukan."
        )

    updates = payload.model_dump(exclude_unset=True)
    if user.id == actor.id:
        if updates.get("active") is False or updates.get("status") == "SUSPENDED":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Anda tidak dapat menonaktifkan akun Anda sendiri.",
            )
        if "role" in updates and updates["role"] != user.role:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Anda tidak dapat menurunkan peran akun Anda sendiri.",
            )

    if "email" in updates and updates["email"]:
        new_email = updates["email"].strip().lower()
        if new_email != user.email.lower():
            dup = db.scalar(select(User).where(func.lower(User.email) == new_email))
            if dup and dup.id != user.id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Email sudah digunakan oleh akun lain.",
                )
        user.email = new_email
        updates.pop("email", None)

    must_revoke_sessions = False
    new_password = updates.pop("new_password", None)
    if new_password:
        user.password_hash = hash_password(new_password)
        user.password_changed_at = _utcnow()
        must_revoke_sessions = True

    old_role = user.role
    for field, value in updates.items():
        if isinstance(value, str) and field in {"name", "phone", "nisn", "kelas", "school_name", "parent_name"}:
            value = value.strip() or None if field != "name" else value.strip()
        setattr(user, field, value)

    if "active" in updates and "status" not in updates:
        user.status = "ACTIVE" if user.active else "SUSPENDED"
    elif "status" in updates and "active" not in updates:
        user.active = user.status == "ACTIVE"

    if user.role != old_role:
        _sync_rbac_role(db, user, user.role)
        must_revoke_sessions = True

    if not user.active or user.status == "SUSPENDED":
        must_revoke_sessions = True

    if must_revoke_sessions:
        revoke_all_user_sessions(db, user.id, "ADMIN_ACCOUNT_UPDATED")

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="ADMIN_USER_UPDATED",
            object_type="user",
            object_id=user.id,
            request_id=_req_id(request),
            event_metadata={
                "role": user.role,
                "active": user.active,
                "password_reset": bool(new_password),
            },
        )
    )
    db.commit()
    db.refresh(user)
    return UserPublic.model_validate(user)


@router.delete("/{user_id}")
def delete_user(
    user_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SUPER_ADMIN")),
) -> dict[str, str]:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Pengguna tidak ditemukan."
        )
    if user.id == actor.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Anda tidak dapat menghapus akun yang sedang digunakan.",
        )

    rid = _req_id(request)
    email_snap = user.email
    name_snap = user.name

    # Attempt clean hard delete inside savepoint; if referenced by student/guardian/audit FK,
    # fall back safely to suspension + session revocation (GC-01/02 ON DELETE RESTRICT).
    try:
        with db.begin_nested():
            db.execute(delete(AuthSession).where(AuthSession.user_id == user.id))
            db.execute(delete(UserRole).where(UserRole.user_id == user.id))
            db.delete(user)
            db.flush()
        db.add(
            AuditLog(
                actor_user_id=actor.id,
                action="ADMIN_USER_DELETED",
                object_type="user",
                object_id=user_id,
                request_id=rid,
                event_metadata={"email": email_snap, "name": name_snap, "mode": "hard_delete"},
            )
        )
        db.commit()
        return {
            "mode": "deleted",
            "message": f"Akun {name_snap} berhasil dihapus permanen.",
        }
    except IntegrityError:
        # Preserve referential integrity for linked profiles/audit logs
        user = db.get(User, user_id)
        if user:
            user.active = False
            user.status = "SUSPENDED"
            revoke_all_user_sessions(db, user.id, "ADMIN_USER_ARCHIVED")
            db.add(
                AuditLog(
                    actor_user_id=actor.id,
                    action="ADMIN_USER_ARCHIVED",
                    object_type="user",
                    object_id=user.id,
                    request_id=rid,
                    event_metadata={"email": email_snap, "mode": "soft_suspend"},
                )
            )
            db.commit()
        return {
            "mode": "deactivated",
            "message": f"Akun {name_snap} memiliki riwayat belajar/audit terkait sehingga dinonaktifkan dan seluruh sesinya dicabut secara aman.",
        }
