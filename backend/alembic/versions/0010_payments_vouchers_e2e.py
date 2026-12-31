"""Add GC-07 Payments, Vouchers, Orders, Webhooks, Refunds & E2E SMA Voluntary Mentoring tables.

Revision ID: 0010_payments_vouchers_e2e
Revises: 0009_results_evaluation
Create Date: 2026-12-31
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0010_payments_vouchers_e2e"
down_revision = "0009_results_evaluation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "payment_vouchers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("code_normalized", sa.String(48), nullable=False, unique=True),
        sa.Column("title", sa.String(160), nullable=False, server_default="Voucher Try Out"),
        sa.Column("discount_type", sa.String(16), nullable=False, server_default="PERCENT"),
        sa.Column("value", sa.BigInteger(), nullable=False),
        sa.Column("max_discount_idr", sa.BigInteger(), nullable=True),
        sa.Column("min_order_idr", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("quota", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("per_student_limit", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "created_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("value > 0", name="ck_pay_vouchers_value_pos"),
        sa.CheckConstraint("quota > 0", name="ck_pay_vouchers_quota_pos"),
        sa.CheckConstraint("per_student_limit > 0", name="ck_pay_vouchers_per_stu_pos"),
        sa.CheckConstraint("min_order_idr >= 0", name="ck_pay_vouchers_min_order_nonneg"),
    )
    op.create_index(
        "ix_pay_vouchers_active_code", "payment_vouchers", ["active", "code_normalized"]
    )

    op.create_table(
        "voucher_package_scopes",
        sa.Column(
            "voucher_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("payment_vouchers.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "package_version_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("tryout_package_versions.id", ondelete="CASCADE"),
            primary_key=True,
        ),
    )

    op.create_table(
        "orders",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("order_no", sa.String(48), nullable=False, unique=True),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("student_profiles.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "package_version_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("tryout_package_versions.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("status", sa.String(24), nullable=False, server_default="CREATED"),
        sa.Column("subtotal_idr", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("discount_idr", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("total_idr", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("currency", sa.String(8), nullable=False, server_default="IDR"),
        sa.Column("payment_method", sa.String(32), nullable=False, server_default="QRIS"),
        sa.Column(
            "voucher_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("payment_vouchers.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("voucher_code_snapshot", sa.String(48), nullable=True),
        sa.Column("idempotency_key", sa.String(120), nullable=False),
        sa.Column(
            "grant_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("student_package_grants.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("student_id", "idempotency_key", name="uq_orders_student_idemp"),
        sa.CheckConstraint("subtotal_idr >= 0", name="ck_orders_subtotal_nonneg"),
        sa.CheckConstraint("discount_idr >= 0", name="ck_orders_discount_nonneg"),
        sa.CheckConstraint("total_idr >= 0", name="ck_orders_total_nonneg"),
    )
    op.create_index("ix_orders_student_created", "orders", ["student_id", "created_at"])
    op.create_index("ix_orders_status_expires", "orders", ["status", "expires_at"])

    op.create_table(
        "voucher_redemptions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "voucher_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("payment_vouchers.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "order_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("orders.id", ondelete="RESTRICT"),
            nullable=False,
            unique=True,
        ),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("student_profiles.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("status", sa.String(20), nullable=False, server_default="RESERVED"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index(
        "ix_voucher_redemptions_voucher_status",
        "voucher_redemptions",
        ["voucher_id", "status"],
    )
    op.create_index(
        "ix_voucher_redemptions_student", "voucher_redemptions", ["voucher_id", "student_id"]
    )

    op.create_table(
        "payment_transactions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "order_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("orders.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("provider", sa.String(32), nullable=False, server_default="SANDBOX"),
        sa.Column("provider_ref", sa.String(120), nullable=False),
        sa.Column("method", sa.String(32), nullable=False, server_default="QRIS"),
        sa.Column("amount_idr", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(20), nullable=False, server_default="PENDING"),
        sa.Column("checkout_url", sa.Text(), nullable=True),
        sa.Column("payment_code", sa.String(160), nullable=True),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("provider", "provider_ref", name="uq_pay_tx_provider_ref"),
        sa.CheckConstraint("amount_idr >= 0", name="ck_pay_tx_amount_nonneg"),
    )
    op.create_index("ix_pay_tx_order_created", "payment_transactions", ["order_id", "created_at"])

    op.create_table(
        "payment_webhook_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("provider", sa.String(32), nullable=False),
        sa.Column("event_id", sa.String(120), nullable=False),
        sa.Column(
            "order_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("orders.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("verification_status", sa.String(32), nullable=False),
        sa.Column("payload_hash", sa.String(64), nullable=False),
        sa.Column(
            "received_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("provider", "event_id", name="uq_pay_webhooks_provider_event"),
    )
    op.create_index("ix_pay_webhooks_order", "payment_webhook_events", ["order_id"])

    op.create_table(
        "payment_refunds",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "order_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("orders.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("provider_ref", sa.String(120), nullable=True),
        sa.Column("amount_idr", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(24), nullable=False, server_default="REQUESTED"),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column(
            "approved_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("amount_idr > 0", name="ck_pay_refunds_amount_pos"),
    )
    op.create_index("ix_pay_refunds_order", "payment_refunds", ["order_id"])

    op.create_table(
        "mentoring_requests",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("student_profiles.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "result_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("attempt_results.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("mentor_type", sa.String(24), nullable=False, server_default="TEACHER"),
        sa.Column("preferred_schedule", sa.String(120), nullable=False),
        sa.Column("topic_note", sa.Text(), nullable=False),
        sa.Column("consent_accepted", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("status", sa.String(24), nullable=False, server_default="PENDING"),
        sa.Column(
            "assigned_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index(
        "ix_mentoring_student_created", "mentoring_requests", ["student_id", "created_at"]
    )
    op.create_index("ix_mentoring_type_status", "mentoring_requests", ["mentor_type", "status"])


def downgrade() -> None:
    op.drop_index("ix_mentoring_type_status", table_name="mentoring_requests")
    op.drop_index("ix_mentoring_student_created", table_name="mentoring_requests")
    op.drop_table("mentoring_requests")
    op.drop_index("ix_pay_refunds_order", table_name="payment_refunds")
    op.drop_table("payment_refunds")
    op.drop_index("ix_pay_webhooks_order", table_name="payment_webhook_events")
    op.drop_table("payment_webhook_events")
    op.drop_index("ix_pay_tx_order_created", table_name="payment_transactions")
    op.drop_table("payment_transactions")
    op.drop_index("ix_voucher_redemptions_student", table_name="voucher_redemptions")
    op.drop_index("ix_voucher_redemptions_voucher_status", table_name="voucher_redemptions")
    op.drop_table("voucher_redemptions")
    op.drop_index("ix_orders_status_expires", table_name="orders")
    op.drop_index("ix_orders_student_created", table_name="orders")
    op.drop_table("orders")
    op.drop_table("voucher_package_scopes")
    op.drop_index("ix_pay_vouchers_active_code", table_name="payment_vouchers")
    op.drop_table("payment_vouchers")
