"""SQLAlchemy 2.0 models for Garuda Cerdas GC-08: CBT Attempts, Snapshots, Answer Revisions, Leases & Activity Logs."""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    Boolean,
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


class CbtAttempt(Base):
    """Server-authoritative CBT attempt bound to a student's GC-06 package grant."""

    __tablename__ = "cbt_attempts"
    __table_args__ = (
        UniqueConstraint("grant_id", "attempt_no", name="uq_cbt_attempts_grant_no"),
        UniqueConstraint("student_id", "idempotency_key", name="uq_cbt_attempts_student_idemp"),
        CheckConstraint("attempt_no > 0", name="ck_cbt_attempts_no_pos"),
        Index(
            "uq_cbt_attempts_single_in_progress",
            "grant_id",
            unique=True,
            postgresql_where=text("state = 'IN_PROGRESS'"),
        ),
        Index("ix_cbt_attempts_student_state", "student_id", "state"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="RESTRICT"), nullable=False
    )
    grant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("student_package_grants.id", ondelete="RESTRICT"),
        nullable=False,
    )
    package_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("tryout_package_versions.id", ondelete="RESTRICT"),
        nullable=False,
    )
    # IN_PROGRESS | SUBMITTED | AUTO_SUBMITTED | INVALIDATED
    state: Mapped[str] = mapped_column(String(24), nullable=False, default="IN_PROGRESS")
    attempt_no: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    deadline_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # PENDING | COMPLETE | FAILED
    scoring_status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    idempotency_key: Mapped[str] = mapped_column(String(120), nullable=False)
    invalidated_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class CbtAttemptQuestion(Base):
    """Immutable question snapshot per attempt (pinned question_version & option order)."""

    __tablename__ = "cbt_attempt_questions"
    __table_args__ = (
        UniqueConstraint("attempt_id", "position", name="uq_cbt_aq_attempt_pos"),
        CheckConstraint("position > 0", name="ck_cbt_aq_pos_pos"),
        CheckConstraint("points > 0", name="ck_cbt_aq_points_pos"),
        Index("ix_cbt_aq_attempt", "attempt_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    attempt_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("cbt_attempts.id", ondelete="CASCADE"), nullable=False
    )
    question_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("question_versions.id", ondelete="RESTRICT"), nullable=False
    )
    package_item_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("package_question_items.id", ondelete="RESTRICT"),
        nullable=False,
    )
    subject_id: Mapped[str] = mapped_column(String(64), nullable=False)
    subject_name: Mapped[str] = mapped_column(String(150), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    points: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False, default=Decimal("10.00"))
    option_order: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)


class CbtAttemptAnswer(Base):
    """Current latest acknowledged answer for an attempt question (optimistic revision_no)."""

    __tablename__ = "cbt_attempt_answers"
    __table_args__ = (
        UniqueConstraint("attempt_question_id", name="uq_cbt_answers_aq"),
        CheckConstraint("revision_no >= 0", name="ck_cbt_answers_rev_nonneg"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    attempt_question_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("cbt_attempt_questions.id", ondelete="CASCADE"),
        nullable=False,
    )
    answer_spec: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    revision_no: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    flagged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    saved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CbtAttemptAnswerRevision(Base):
    """Append-only acknowledged answer revision history (audit & learning telemetry)."""

    __tablename__ = "cbt_attempt_answer_revisions"
    __table_args__ = (
        UniqueConstraint("attempt_question_id", "revision_no", name="uq_cbt_ans_rev_aq_rev"),
        Index("ix_cbt_ans_rev_aq", "attempt_question_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    attempt_question_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("cbt_attempt_questions.id", ondelete="CASCADE"),
        nullable=False,
    )
    revision_no: Mapped[int] = mapped_column(Integer, nullable=False)
    answer_spec: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    flagged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    event_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), nullable=False)
    server_saved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class CbtAttemptEvent(Base):
    """Idempotent CBT activity log (deduplicated per attempt_id + event_id)."""

    __tablename__ = "cbt_attempt_events"
    __table_args__ = (
        UniqueConstraint("attempt_id", "event_id", name="uq_cbt_events_attempt_event"),
        Index("ix_cbt_events_attempt_time", "attempt_id", "server_received_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    attempt_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("cbt_attempts.id", ondelete="CASCADE"), nullable=False
    )
    event_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), nullable=False)
    attempt_question_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("cbt_attempt_questions.id", ondelete="SET NULL"),
        nullable=True,
    )
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    client_session_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), nullable=True)
    seq: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    client_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    server_received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    late: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    schema_version: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)


class CbtAttemptSession(Base):
    """Single active writer session lease per attempt (multi-tab/device conflict protection)."""

    __tablename__ = "cbt_attempt_sessions"
    __table_args__ = (
        Index("ix_cbt_sessions_attempt_active", "attempt_id", "revoked_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    attempt_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("cbt_attempts.id", ondelete="CASCADE"), nullable=False
    )
    client_session_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), nullable=False)
    lease_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class CbtAttemptSubmission(Base):
    """Immutable final submission freeze record with SHA-256 acknowledged answers digest."""

    __tablename__ = "cbt_attempt_submissions"
    __table_args__ = (
        UniqueConstraint("attempt_id", name="uq_cbt_submissions_attempt"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    attempt_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("cbt_attempts.id", ondelete="CASCADE"), nullable=False
    )
    final_answers_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    answered_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    # MANUAL_SUBMIT | AUTO_DEADLINE
    reason: Mapped[str] = mapped_column(String(24), nullable=False, default="MANUAL_SUBMIT")
