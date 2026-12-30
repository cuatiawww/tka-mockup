from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, JSON, String, Text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, default=uuid4
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True, nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)

    # FTS v0.2 account lifecycle status:
    # PENDING_VERIFICATION | ACTIVE | SUSPENDED
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="PENDING_VERIFICATION", index=True
    )
    email_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    password_changed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_login_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # Legacy/convenience primary role & metadata for LMS/CMS compatibility
    # super_admin | guru | psikolog | sekolah | orang_tua | murid
    role: Mapped[str] = mapped_column(String(32), index=True, nullable=False, default="murid")
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    # Academic student profile fields (legacy summary fields; normalized profile in student_profiles)
    nisn: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    jenjang: Mapped[str | None] = mapped_column(String(16), nullable=True)  # SD | SMP | SMA_SMK
    kelas: Mapped[str | None] = mapped_column(String(48), nullable=True)
    school_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    chosen_subject_ids: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)

    parent_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    parent_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    is_demo_seed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )
