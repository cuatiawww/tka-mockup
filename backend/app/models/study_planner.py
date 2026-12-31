"""SQLAlchemy 2.0 models for Garuda Cerdas GC-10 MVP: Adaptive Isomorphic Practice Sessions & AI Career / Study Planner (SMA to PTN)."""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class StudyProgram(Base):
    """Curated reference catalog of university study programs (with source attribution; never invents fake admission cutoffs)."""

    __tablename__ = "study_programs"
    __table_args__ = (Index("ix_study_programs_field_status", "field", "status"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    field: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    typical_activities: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    related_subjects: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    interest_tags: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="ACTIVE")


class StudentGoal(Base):
    """Student's optional, self-directed study & exploration goal (E2E-09, E2E-10)."""

    __tablename__ = "student_goals"
    __table_args__ = (Index("ix_student_goals_student", "student_id"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False
    )
    # UNDECIDED | TARGETED
    exploration_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="UNDECIDED")
    target_program_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("study_programs.id", ondelete="SET NULL"), nullable=True
    )
    target_program_label: Mapped[str | None] = mapped_column(String(160), nullable=True)
    target_institution_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    target_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Personal internal study target — explicitly NOT a university admission threshold
    target_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    weekly_study_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="ACTIVE")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class StudyInterestProfile(Base):
    """Optional self-reported academic interest & learning preferences (non-clinical, editable anytime)."""

    __tablename__ = "study_interest_profiles"
    __table_args__ = (Index("ix_study_interest_student", "student_id", unique=True),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    interest_tags: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    preferred_activities: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    learning_style: Mapped[str] = mapped_column(String(64), nullable=False, default="LATIHAN_BERTAHAP")
    consent_scope: Mapped[str] = mapped_column(String(64), nullable=False, default="SELF_STUDY_ONLY")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class AdaptivePracticeSession(Base):
    """Auto-generated remediation practice session targeting missed competencies with fresh isomorphic/parallel questions."""

    __tablename__ = "adaptive_practice_sessions"
    __table_args__ = (
        Index("ix_adaptive_practice_student_created", "student_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False
    )
    source_attempt_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("cbt_attempts.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    target_competencies: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    questions_snapshot: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )
    answers_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    score: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    correct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # IN_PROGRESS | COMPLETED
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="IN_PROGRESS")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
