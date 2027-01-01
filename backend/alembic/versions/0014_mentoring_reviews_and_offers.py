"""Add student reviews, teacher offers, and proposal honor fee to mentoring_requests.

Revision ID: 0014_mentoring_reviews_and_offers
Revises: 0013_mentoring_notifications
Create Date: 2027-01-02
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0014_mentoring_reviews_and_offers"
down_revision = "0013_mentoring_notifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_cols = {c["name"] for c in insp.get_columns("mentoring_requests")}

    if "initiated_by" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("initiated_by", sa.String(length=20), nullable=False, server_default="STUDENT"),
        )
    if "student_rating" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("student_rating", sa.Integer(), nullable=True),
        )
    if "student_review" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("student_review", sa.Text(), nullable=True),
        )
    if "reviewed_at" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        )
    if "session_fee_idr" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("session_fee_idr", sa.Integer(), nullable=True),
        )
        # Backfill proposal honor for already-completed sessions (Rp150.000 guru / Rp130.000 psikolog)
        op.execute(
            "UPDATE mentoring_requests SET session_fee_idr = CASE WHEN mentor_type = 'PSYCHOLOGIST' THEN 130000 ELSE 150000 END WHERE status = 'COMPLETED' AND session_fee_idr IS NULL"
        )


def downgrade() -> None:
    op.drop_column("mentoring_requests", "session_fee_idr")
    op.drop_column("mentoring_requests", "reviewed_at")
    op.drop_column("mentoring_requests", "student_review")
    op.drop_column("mentoring_requests", "student_rating")
    op.drop_column("mentoring_requests", "initiated_by")
