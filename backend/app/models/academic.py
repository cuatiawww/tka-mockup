from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Subject(Base):
    __tablename__ = "subjects"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    jenjang: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    category: Mapped[str] = mapped_column(String(16), nullable=False, default="wajib")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    topics: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: f"q-{uuid4().hex[:12]}"
    )
    jenjang: Mapped[str] = mapped_column(String(16), index=True, nullable=False)
    subject_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("subjects.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    topic: Mapped[str] = mapped_column(String(150), nullable=False)
    subtopic: Mapped[str] = mapped_column(String(150), index=True, nullable=False)
    format: Mapped[str] = mapped_column(String(24), nullable=False, default="pg")
    difficulty: Mapped[str] = mapped_column(String(16), nullable=False, default="sedang")
    cognitive_level: Mapped[str] = mapped_column(String(24), nullable=False, default="aplikasi")

    curation_status: Mapped[str] = mapped_column(
        String(32), index=True, nullable=False, default="approved"
    )

    stimulus: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_caption: Mapped[str | None] = mapped_column(String(255), nullable=True)
    stem: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    correct_key: Mapped[str | None] = mapped_column(String(16), nullable=True)
    correct_keys: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    statements: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    explanation: Mapped[str] = mapped_column(Text, nullable=False, default="")

    created_by: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class ExamPackage(Base):
    __tablename__ = "exam_packages"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: f"exam-{uuid4().hex[:12]}"
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    jenjang: Mapped[str] = mapped_column(String(16), index=True, nullable=False)
    subject_ids: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    question_ids: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(16), index=True, nullable=False, default="published")

    is_adaptive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    target_user_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    adaptive_summary: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    price_idr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    created_by: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class Attempt(Base):
    __tablename__ = "attempts"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: f"att-{uuid4().hex[:12]}"
    )
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    exam_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("exam_packages.id", ondelete="CASCADE"), index=True, nullable=False
    )
    exam_title: Mapped[str] = mapped_column(String(200), nullable=False)
    jenjang: Mapped[str] = mapped_column(String(16), nullable=False)
    is_adaptive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    duration_used_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    question_ids: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    answers: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    evaluation: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)


class Voucher(Base):
    __tablename__ = "vouchers"

    id: Mapped[str] = mapped_column(
        String(64), primary_key=True, default=lambda: f"vch-{uuid4().hex[:12]}"
    )
    code: Mapped[str] = mapped_column(String(48), unique=True, index=True, nullable=False)
    voucher_type: Mapped[str] = mapped_column(String(24), nullable=False, default="gratis")
    jenjang: Mapped[str | None] = mapped_column(String(16), nullable=True)
    discount_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    max_uses: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    used_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
