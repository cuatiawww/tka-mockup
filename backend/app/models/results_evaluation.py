"""SQLAlchemy 2.0 models for Garuda Cerdas GC-09: Versioned Deterministic Scoring Results, Breakdowns, Behavior Evidence & Regrade Requests."""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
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


class AttemptResult(Base):
    """Canonical versioned deterministic scoring result for a finalized GC-08 CBT attempt."""

    __tablename__ = "attempt_results"
    __table_args__ = (
        UniqueConstraint("attempt_id", "result_version", name="uq_attempt_results_attempt_ver"),
        CheckConstraint("result_version > 0", name="ck_attempt_results_ver_pos"),
        CheckConstraint("max_points > 0", name="ck_attempt_results_max_pts_pos"),
        CheckConstraint("score >= 0 AND score <= 100", name="ck_attempt_results_score_range"),
        CheckConstraint(
            "correct_count >= 0 AND incorrect_count >= 0 AND unanswered_count >= 0 AND partial_count >= 0",
            name="ck_attempt_results_counts_nonneg",
        ),
        CheckConstraint("duration_seconds >= 0", name="ck_attempt_results_duration_nonneg"),
        Index(
            "uq_attempt_results_single_current",
            "attempt_id",
            unique=True,
            postgresql_where=text("is_current = true AND state = 'READY'"),
        ),
        Index("ix_attempt_results_attempt_state", "attempt_id", "state"),
        Index("ix_attempt_results_scored_at", "scored_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    attempt_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("cbt_attempts.id", ondelete="RESTRICT"), nullable=False
    )
    result_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    scoring_policy: Mapped[str] = mapped_column(
        String(32), nullable=False, default="EXACT_MATCH_V1"
    )
    # PENDING | READY | FAILED | SUPERSEDED
    state: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")

    earned_points: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00")
    )
    max_points: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("1.00")
    )
    score: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("0.00"))
    # Istimewa (>=85) | Baik (>=70) | Memadai (>=55) | Kurang (<55)
    predicate: Mapped[str] = mapped_column(String(32), nullable=False, default="Kurang")

    correct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    incorrect_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unanswered_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    partial_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    scored_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    input_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class ResultQuestionItem(Base):
    """Per-question deterministic scoring outcome bound to a specific AttemptResult version."""

    __tablename__ = "result_question_items"
    __table_args__ = (
        UniqueConstraint("result_id", "attempt_question_id", name="uq_rqi_result_aq"),
        CheckConstraint("max_points > 0", name="ck_rqi_max_pts_pos"),
        Index("ix_rqi_result_id", "result_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    result_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("attempt_results.id", ondelete="CASCADE"), nullable=False
    )
    attempt_question_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("cbt_attempt_questions.id", ondelete="RESTRICT"),
        nullable=False,
    )
    earned_points: Mapped[Decimal] = mapped_column(
        Numeric(8, 2), nullable=False, default=Decimal("0.00")
    )
    max_points: Mapped[Decimal] = mapped_column(
        Numeric(8, 2), nullable=False, default=Decimal("1.00")
    )
    # CORRECT | INCORRECT | UNANSWERED | PARTIAL
    outcome: Mapped[str] = mapped_column(String(20), nullable=False, default="UNANSWERED")
    answer_revision_no: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class ResultBreakdown(Base):
    """Aggregated score breakdown per SUBJECT, COMPETENCY, TOPIC, FORMAT, or DIFFICULTY."""

    __tablename__ = "result_breakdowns"
    __table_args__ = (
        UniqueConstraint(
            "result_id", "dimension", "dimension_id", name="uq_result_breakdowns_dim"
        ),
        Index("ix_result_breakdowns_result_dim", "result_id", "dimension"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    result_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("attempt_results.id", ondelete="CASCADE"), nullable=False
    )
    # SUBJECT | COMPETENCY | TOPIC | FORMAT | DIFFICULTY
    dimension: Mapped[str] = mapped_column(String(24), nullable=False)
    dimension_id: Mapped[str] = mapped_column(String(120), nullable=False)
    label_snapshot: Mapped[str] = mapped_column(Text, nullable=False)
    meta_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    question_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    correct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    earned_points: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0.00")
    )
    max_points: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("1.00")
    )
    score: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("0.00"))


class AttemptBehaviorSummary(Base):
    """Aggregate behavioral evidence and event quality flags (zero clinical/psychological diagnosis)."""

    __tablename__ = "attempt_behavior_summaries"
    __table_args__ = (
        UniqueConstraint("result_id", name="uq_attempt_behavior_result"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    result_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("attempt_results.id", ondelete="CASCADE"), nullable=False
    )
    metrics_version: Mapped[str] = mapped_column(
        String(32), nullable=False, default="BEHAVIOR_V1"
    )
    summary: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    quality_flags: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class ResultRegradeRequest(Base):
    """Audited regrade request with separate approval; creates a new result_version without overwriting history."""

    __tablename__ = "result_regrade_requests"
    __table_args__ = (
        Index("ix_regrade_requests_result_status", "result_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    result_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("attempt_results.id", ondelete="RESTRICT"), nullable=False
    )
    proposed_policy: Mapped[str] = mapped_column(
        String(32), nullable=False, default="EXACT_MATCH_V1"
    )
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    requested_by: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    approved_by: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    # PENDING | APPROVED | REJECTED
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    decision_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    diff_summary: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    new_result_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("attempt_results.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
