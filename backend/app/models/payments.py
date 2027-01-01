"""SQLAlchemy 2.0 models for Garuda Cerdas GC-07 (Payments per Test & Vouchers) and End-to-End SMA Voluntary Mentoring."""

from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PaymentVoucher(Base):
    """Canonical GC-07 voucher definition with atomic quota & per-student limits."""

    __tablename__ = "payment_vouchers"
    __table_args__ = (
        CheckConstraint("value > 0", name="ck_pay_vouchers_value_pos"),
        CheckConstraint("quota > 0", name="ck_pay_vouchers_quota_pos"),
        CheckConstraint("per_student_limit > 0", name="ck_pay_vouchers_per_stu_pos"),
        CheckConstraint("min_order_idr >= 0", name="ck_pay_vouchers_min_order_nonneg"),
        Index("ix_pay_vouchers_active_code", "active", "code_normalized"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    code_normalized: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False, default="Voucher Try Out")
    # PERCENT | FIXED
    discount_type: Mapped[str] = mapped_column(String(16), nullable=False, default="PERCENT")
    value: Mapped[int] = mapped_column(BigInteger, nullable=False)
    max_discount_idr: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    min_order_idr: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    quota: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    per_student_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_by: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class VoucherPackageScope(Base):
    """Optional package version restriction for a GC-07 voucher (empty = all eligible published packages)."""

    __tablename__ = "voucher_package_scopes"

    voucher_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("payment_vouchers.id", ondelete="CASCADE"),
        primary_key=True,
    )
    package_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("tryout_package_versions.id", ondelete="CASCADE"),
        primary_key=True,
    )


class Order(Base):
    """Server-authoritative checkout order pinning package version & price snapshot."""

    __tablename__ = "orders"
    __table_args__ = (
        UniqueConstraint("student_id", "idempotency_key", name="uq_orders_student_idemp"),
        CheckConstraint("subtotal_idr >= 0", name="ck_orders_subtotal_nonneg"),
        CheckConstraint("discount_idr >= 0", name="ck_orders_discount_nonneg"),
        CheckConstraint("total_idr >= 0", name="ck_orders_total_nonneg"),
        Index("ix_orders_student_created", "student_id", "created_at"),
        Index("ix_orders_status_expires", "status", "expires_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    order_no: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    student_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="RESTRICT"), nullable=False
    )
    package_version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("tryout_package_versions.id", ondelete="RESTRICT"),
        nullable=False,
    )
    # CREATED | PENDING | PAID | EXPIRED | FAILED | REFUND_PENDING | REFUNDED
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="CREATED")
    subtotal_idr: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    discount_idr: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    total_idr: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="IDR")
    # QRIS | VIRTUAL_ACCOUNT | EWALLET | ZERO_TOTAL
    payment_method: Mapped[str] = mapped_column(String(32), nullable=False, default="QRIS")

    voucher_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("payment_vouchers.id", ondelete="SET NULL"), nullable=True
    )
    voucher_code_snapshot: Mapped[str | None] = mapped_column(String(48), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(120), nullable=False)
    grant_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("student_package_grants.id", ondelete="SET NULL"),
        nullable=True,
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class VoucherRedemption(Base):
    """Transactional voucher reservation/redemption record (RESERVED -> REDEEMED | RELEASED)."""

    __tablename__ = "voucher_redemptions"
    __table_args__ = (
        UniqueConstraint("order_id", name="uq_voucher_redemptions_order"),
        Index("ix_voucher_redemptions_voucher_status", "voucher_id", "status"),
        Index("ix_voucher_redemptions_student", "voucher_id", "student_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    voucher_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("payment_vouchers.id", ondelete="RESTRICT"), nullable=False
    )
    order_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False
    )
    student_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="RESTRICT"), nullable=False
    )
    # RESERVED | REDEEMED | RELEASED
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="RESERVED")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )


class PaymentTransaction(Base):
    """Gateway payment attempt for an order (one effective settlement per order)."""

    __tablename__ = "payment_transactions"
    __table_args__ = (
        UniqueConstraint("provider", "provider_ref", name="uq_pay_tx_provider_ref"),
        CheckConstraint("amount_idr >= 0", name="ck_pay_tx_amount_nonneg"),
        Index("ix_pay_tx_order_created", "order_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    order_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False
    )
    provider: Mapped[str] = mapped_column(String(32), nullable=False, default="SANDBOX")
    provider_ref: Mapped[str] = mapped_column(String(120), nullable=False)
    method: Mapped[str] = mapped_column(String(32), nullable=False, default="QRIS")
    amount_idr: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    # PENDING | SETTLED | EXPIRED | FAILED
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    checkout_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    payment_code: Mapped[str | None] = mapped_column(String(160), nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )


class PaymentWebhookEvent(Base):
    """Durable, deduplicated payment gateway webhook audit log (never stores card PAN/CVV)."""

    __tablename__ = "payment_webhook_events"
    __table_args__ = (
        UniqueConstraint("provider", "event_id", name="uq_pay_webhooks_provider_event"),
        Index("ix_pay_webhooks_order", "order_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    event_id: Mapped[str] = mapped_column(String(120), nullable=False)
    order_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("orders.id", ondelete="SET NULL"), nullable=True
    )
    # VERIFIED | REJECTED_SIGNATURE | REJECTED_AMOUNT | LATE_RECONCILE | DUPLICATE
    verification_status: Mapped[str] = mapped_column(String(32), nullable=False)
    payload_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PaymentRefund(Base):
    """Audited refund request with pre-attempt revocation and post-attempt manual review."""

    __tablename__ = "payment_refunds"
    __table_args__ = (
        CheckConstraint("amount_idr > 0", name="ck_pay_refunds_amount_pos"),
        Index("ix_pay_refunds_order", "order_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    order_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False
    )
    provider_ref: Mapped[str | None] = mapped_column(String(120), nullable=True)
    amount_idr: Mapped[int] = mapped_column(BigInteger, nullable=False)
    # REQUESTED | MANUAL_REVIEW | REFUNDED | REJECTED
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="REQUESTED")
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    approved_by: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class MentoringRequest(Base):
    """Voluntary consent-gated teacher/psychologist support booking (End-to-End SMA Step 9, E2E-07)."""

    __tablename__ = "mentoring_requests"
    __table_args__ = (
        Index("ix_mentoring_student_created", "student_id", "created_at"),
        Index("ix_mentoring_type_status", "mentor_type", "status"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="RESTRICT"), nullable=False
    )
    result_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("attempt_results.id", ondelete="SET NULL"), nullable=True
    )
    # TEACHER | PSYCHOLOGIST
    mentor_type: Mapped[str] = mapped_column(String(24), nullable=False, default="TEACHER")
    preferred_schedule: Mapped[str] = mapped_column(String(120), nullable=False)
    topic_note: Mapped[str] = mapped_column(Text, nullable=False)
    consent_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # PENDING | OFFERED | CONFIRMED | COMPLETED | CANCELLED
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="PENDING")
    # STUDENT | TEACHER
    initiated_by: Mapped[str] = mapped_column(String(20), nullable=False, default="STUDENT")
    assigned_user_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    confirmed_schedule: Mapped[str | None] = mapped_column(String(160), nullable=True)
    meeting_link: Mapped[str | None] = mapped_column(String(300), nullable=True)
    counselor_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Student review & rating after COMPLETED + proposal session honor
    student_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    student_review: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    session_fee_idr: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Student-facing notification tracking: an update is unread while
    # status_changed_at is newer than student_seen_at.
    status_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    student_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )
