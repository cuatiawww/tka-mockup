"""SQLAlchemy 2.0 models for GC-05-06 Integration: Legacy Question Mappings, Subject Code Aliases & Package Validation Runs."""

from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class QuestionLegacyMapping(Base):
    """Deterministic mapping between legacy/demo question IDs and canonical GC-05 question versions."""

    __tablename__ = "question_legacy_mappings"
    __table_args__ = (
        UniqueConstraint("source_namespace", "legacy_id", name="uq_q_legacy_map_ns_id"),
        Index("ix_q_legacy_map_status", "status"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    source_namespace: Mapped[str] = mapped_column(String(64), nullable=False)
    legacy_id: Mapped[str] = mapped_column(String(120), nullable=False)
    question_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("qb_questions.id", ondelete="RESTRICT"), nullable=True
    )
    question_version_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("question_versions.id", ondelete="RESTRICT"),
        nullable=True,
    )
    # PENDING | VERIFIED | CONFLICT
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    conflict_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    raw_source: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class SubjectCodeAlias(Base):
    """Canonical alias table mapping legacy/import subject codes (e.g. MTK-W) to GC-04 subjects.id."""

    __tablename__ = "subject_code_aliases"
    __table_args__ = (
        UniqueConstraint("source_namespace", "legacy_code", name="uq_subj_alias_ns_code"),
        Index("ix_subj_alias_code", "legacy_code"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    source_namespace: Mapped[str] = mapped_column(String(64), nullable=False, default="IMPORT_CSV")
    legacy_code: Mapped[str] = mapped_column(String(40), nullable=False)
    subject_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("subjects.id", ondelete="RESTRICT"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class PackageValidationRun(Base):
    """Persisted pre-publish validation run with SHA-256 input_hash to enforce stale-hash 409 guard."""

    __tablename__ = "package_validation_runs"
    __table_args__ = (
        Index("ix_pkg_val_runs_ver_checked", "package_version_id", "checked_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    package_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("tryout_package_versions.id", ondelete="CASCADE"),
        nullable=False,
    )
    input_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    # PASS | FAIL
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="FAIL")
    checked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    actor_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    issues: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
