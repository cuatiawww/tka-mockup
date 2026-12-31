"""SQLAlchemy 2.0 models for Garuda Cerdas GC-06: Paket Try Out, Versioning, Sections, Pinned Items & Grants."""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TryoutPackage(Base):
    """Permanent logical Try Out package identity (GC-06 `tryout_packages`)."""

    __tablename__ = "tryout_packages"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    created_by: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class TryoutPackageVersion(Base):
    """Immutable-once-published version snapshot of a Try Out package."""

    __tablename__ = "tryout_package_versions"
    __table_args__ = (
        UniqueConstraint("package_id", "version_no", name="uq_pkg_versions_pkg_ver"),
        CheckConstraint("version_no > 0", name="ck_pkg_versions_ver_pos"),
        CheckConstraint("price_idr >= 0", name="ck_pkg_versions_price_nonneg"),
        CheckConstraint("duration_seconds > 0", name="ck_pkg_versions_duration_pos"),
        CheckConstraint("max_attempts > 0", name="ck_pkg_versions_attempts_pos"),
        CheckConstraint("access_days > 0", name="ck_pkg_versions_access_days_pos"),
        CheckConstraint(
            "opens_at IS NULL OR closes_at IS NULL OR opens_at < closes_at",
            name="ck_pkg_versions_window_valid",
        ),
        Index(
            "uq_pkg_versions_single_published",
            "package_id",
            unique=True,
            postgresql_where=text("status = 'PUBLISHED'"),
        ),
        Index(
            "ix_pkg_versions_catalog",
            "status",
            "level_id",
            "grade_id",
            "academic_year_id",
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    package_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("tryout_packages.id", ondelete="RESTRICT"), nullable=False
    )
    version_no: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    revision_no: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    # DRAFT | PUBLISHED | SUPERSEDED | ARCHIVED
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="DRAFT")

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    level_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("levels.id", ondelete="RESTRICT"), nullable=False
    )
    grade_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("grades.id", ondelete="RESTRICT"), nullable=False
    )
    academic_year_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("academic_years.id", ondelete="RESTRICT"), nullable=False
    )

    # PILOT_FREE | PAID | VOUCHER
    access_type: Mapped[str] = mapped_column(String(20), nullable=False, default="PILOT_FREE")
    price_idr: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)

    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=1500)
    max_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    opens_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closes_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    access_days: Mapped[int] = mapped_column(Integer, nullable=False, default=30)

    # FIXED | RANDOM_BLUEPRINT
    selection_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="FIXED")
    scoring_policy: Mapped[str] = mapped_column(String(32), nullable=False, default="EXACT_MATCH_V1")
    release_policy: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        default=lambda: {
            "show_score_immediately": True,
            "show_explanation_after_submit": True,
            "hide_key_during_exam": True,
        },
    )

    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class PackageSection(Base):
    """Subject blueprint section inside a package version."""

    __tablename__ = "package_sections"
    __table_args__ = (
        UniqueConstraint("package_version_id", "position", name="uq_pkg_sections_ver_pos"),
        UniqueConstraint("package_version_id", "subject_id", name="uq_pkg_sections_ver_subj"),
        CheckConstraint("position > 0", name="ck_pkg_sections_pos_pos"),
        CheckConstraint("target_count > 0", name="ck_pkg_sections_target_pos"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    package_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("tryout_package_versions.id", ondelete="CASCADE"),
        nullable=False,
    )
    subject_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("subjects.id", ondelete="RESTRICT"), nullable=False
    )
    # REQUIRED | ELECTIVE
    section_type: Mapped[str] = mapped_column(String(20), nullable=False, default="REQUIRED")
    position: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    target_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class PackageQuestionItem(Base):
    """Pinned PUBLISHED question version inside a package section."""

    __tablename__ = "package_question_items"
    __table_args__ = (
        UniqueConstraint("section_id", "position", name="uq_pkg_q_items_sec_pos"),
        UniqueConstraint("section_id", "question_version_id", name="uq_pkg_q_items_sec_qv"),
        CheckConstraint("position > 0", name="ck_pkg_q_items_pos_pos"),
        CheckConstraint("points > 0", name="ck_pkg_q_items_points_pos"),
        Index("ix_pkg_q_items_qv", "question_version_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    section_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("package_sections.id", ondelete="CASCADE"),
        nullable=False,
    )
    question_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("question_versions.id", ondelete="RESTRICT"),
        nullable=False,
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    points: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False, default=Decimal("1.00"))


class StudentPackageGrant(Base):
    """Explicit access grant pinning a student to a specific package version."""

    __tablename__ = "student_package_grants"
    __table_args__ = (
        UniqueConstraint(
            "source_type",
            "source_ref",
            "student_id",
            "package_version_id",
            name="uq_student_pkg_grants_idempotent",
        ),
        CheckConstraint("max_attempts > 0", name="ck_student_pkg_grants_max_pos"),
        CheckConstraint("used_attempts >= 0", name="ck_student_pkg_grants_used_nonneg"),
        CheckConstraint("price_snapshot_idr >= 0", name="ck_student_pkg_grants_price_nonneg"),
        Index("ix_student_pkg_grants_student", "student_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="RESTRICT"), nullable=False
    )
    package_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("tryout_package_versions.id", ondelete="RESTRICT"),
        nullable=False,
    )
    # PILOT_ADMIN | VOUCHER | ORDER
    source_type: Mapped[str] = mapped_column(String(20), nullable=False, default="PILOT_ADMIN")
    source_ref: Mapped[str] = mapped_column(String(100), nullable=False)
    # ACTIVE | EXPIRED | REVOKED
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="ACTIVE")

    granted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    max_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    used_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    price_snapshot_idr: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    revoked_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )


class PackagePublicationLog(Base):
    """Audit trail of validation, publication, superseding, and archival events."""

    __tablename__ = "package_publication_logs"
    __table_args__ = (
        Index("ix_pkg_pub_logs_ver_created", "version_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("tryout_package_versions.id", ondelete="CASCADE"),
        nullable=False,
    )
    actor_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    # VALIDATED | PUBLISHED | SUPERSEDED | ARCHIVED | CLONED
    action: Mapped[str] = mapped_column(String(24), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
