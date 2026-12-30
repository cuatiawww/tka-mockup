"""SQLAlchemy 2.0 models for Garuda Cerdas GC-05: Bank Soal (Versioning, Review, Keys & Bulk Import)."""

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


class Competency(Base):
    __tablename__ = "competencies"
    __table_args__ = (
        UniqueConstraint(
            "subject_id", "level_id", "code", name="uq_competencies_subject_level_code"
        ),
        Index("ix_competencies_subject_level", "subject_id", "level_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    subject_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("subjects.id", ondelete="RESTRICT"), nullable=False
    )
    level_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("levels.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class Topic(Base):
    __tablename__ = "topics"
    __table_args__ = (
        UniqueConstraint("competency_id", "code", name="uq_topics_competency_code"),
        Index("ix_topics_competency_id", "competency_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    competency_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("competencies.id", ondelete="RESTRICT"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class QuestionBankItem(Base):
    """Permanent logical question identity (GC-05 `qb_questions`)."""

    __tablename__ = "qb_questions"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    created_by: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class QuestionVersion(Base):
    """Immutable versioned snapshot of a question (DRAFT -> IN_REVIEW -> APPROVED -> PUBLISHED)."""

    __tablename__ = "question_versions"
    __table_args__ = (
        UniqueConstraint("question_id", "version_no", name="uq_question_versions_q_ver"),
        CheckConstraint("version_no > 0", name="ck_question_versions_ver_pos"),
        CheckConstraint("points > 0", name="ck_question_versions_points_pos"),
        Index(
            "uq_question_versions_single_published",
            "question_id",
            unique=True,
            postgresql_where=text("status = 'PUBLISHED'"),
        ),
        Index(
            "ix_question_versions_filter",
            "status",
            "level_id",
            "grade_id",
            "subject_id",
        ),
        Index("ix_question_versions_comp_diff", "competency_id", "difficulty"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    question_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("qb_questions.id", ondelete="RESTRICT"), nullable=False
    )
    version_no: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    revision_no: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    # DRAFT | IN_REVIEW | REVISION_REQUIRED | APPROVED | PUBLISHED | SUPERSEDED | ARCHIVED
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="DRAFT")

    level_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("levels.id", ondelete="RESTRICT"), nullable=False
    )
    grade_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("grades.id", ondelete="RESTRICT"), nullable=False
    )
    subject_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("subjects.id", ondelete="RESTRICT"), nullable=False
    )
    competency_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("competencies.id", ondelete="RESTRICT"), nullable=False
    )
    topic_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("topics.id", ondelete="RESTRICT"), nullable=True
    )

    # SINGLE_CHOICE | MULTIPLE_CHOICE | TRUE_FALSE_GROUP
    question_type: Mapped[str] = mapped_column(String(30), nullable=False, default="SINGLE_CHOICE")
    # EASY | MEDIUM | HARD
    difficulty: Mapped[str] = mapped_column(String(10), nullable=False, default="MEDIUM")

    stimulus_html: Mapped[str | None] = mapped_column(Text, nullable=True)
    stem_html: Mapped[str] = mapped_column(Text, nullable=False)
    stem_text: Mapped[str] = mapped_column(Text, nullable=False)
    explanation_html: Mapped[str | None] = mapped_column(Text, nullable=True)
    points: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False, default=Decimal("1.00"))

    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_alt: Mapped[str | None] = mapped_column(Text, nullable=True)

    # ORIGINAL | LICENSED | PUBLIC_DOMAIN | UNKNOWN
    source_type: Mapped[str] = mapped_column(String(20), nullable=False, default="ORIGINAL")
    source_ref: Mapped[str | None] = mapped_column(Text, nullable=True)
    rights_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    tags: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    content_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)

    author_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    archived_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class QuestionOption(Base):
    __tablename__ = "question_options"
    __table_args__ = (
        UniqueConstraint("question_version_id", "position", name="uq_question_options_ver_pos"),
        Index("ix_question_options_ver_pos", "question_version_id", "position"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    question_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("question_versions.id", ondelete="CASCADE"),
        nullable=False,
    )
    position: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    label: Mapped[str] = mapped_column(String(8), nullable=False)
    content_html: Mapped[str] = mapped_column(Text, nullable=False)
    content_text: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)


class QuestionKey(Base):
    """Strictly separated answer key table (never queried by active exam student endpoints)."""

    __tablename__ = "question_keys"

    question_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("question_versions.id", ondelete="CASCADE"),
        primary_key=True,
    )
    scoring_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="EXACT_MATCH")
    answer_spec: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)


class QuestionReview(Base):
    __tablename__ = "question_reviews"
    __table_args__ = (
        Index("ix_question_reviews_ver_created", "question_version_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    question_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("question_versions.id", ondelete="CASCADE"),
        nullable=False,
    )
    reviewer_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    # APPROVE | REQUEST_CHANGES
    decision: Mapped[str] = mapped_column(String(20), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class QuestionImportBatch(Base):
    __tablename__ = "question_import_batches"
    __table_args__ = (
        UniqueConstraint("uploaded_by", "checksum", name="uq_q_import_batches_user_checksum"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    uploaded_by: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    filename: Mapped[str] = mapped_column(String(200), nullable=False, default="import.csv")
    checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    # STAGED | VALIDATED | APPLIED | FAILED
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="VALIDATED")
    summary: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class QuestionImportRow(Base):
    __tablename__ = "question_import_rows"
    __table_args__ = (
        UniqueConstraint("batch_id", "row_no", name="uq_q_import_rows_batch_row"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    batch_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("question_import_batches.id", ondelete="CASCADE"),
        nullable=False,
    )
    row_no: Mapped[int] = mapped_column(Integer, nullable=False)
    raw_data: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    normalized_data: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    errors: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    question_version_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("question_versions.id", ondelete="SET NULL"),
        nullable=True,
    )
