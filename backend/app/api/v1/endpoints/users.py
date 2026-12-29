from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.deps import require_roles
from app.core.security import hash_password
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import AdminCreateUserRequest, AdminUpdateUserRequest, UserPublic

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserPublic])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("SUPER_ADMIN", "GURU", "SEKOLAH")),
) -> list[UserPublic]:
    users = db.scalars(select(User).order_by(User.created_at.desc())).all()
    return [UserPublic.model_validate(u) for u in users]


@router.post("", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: AdminCreateUserRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("SUPER_ADMIN")),
) -> UserPublic:
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email sudah terdaftar.",
        )

    now = datetime.now(timezone.utc)
    user = User(
        name=payload.name.strip(),
        email=email,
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
    db.commit()
    db.refresh(user)
    return UserPublic.model_validate(user)


@router.patch("/{user_id}", response_model=UserPublic)
def update_user(
    user_id: UUID,
    payload: AdminUpdateUserRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("SUPER_ADMIN")),
) -> UserPublic:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pengguna tidak ditemukan.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(user, field, value)

    db.commit()
    db.refresh(user)
    return UserPublic.model_validate(user)
