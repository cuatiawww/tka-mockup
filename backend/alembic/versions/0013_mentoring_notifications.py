"""Add student notification tracking (status_changed_at, student_seen_at) to mentoring_requests.

Revision ID: 0013_mentoring_notifications
Revises: 0012_mentoring_scheduling
Create Date: 2027-01-01
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0013_mentoring_notifications"
down_revision = "0012_mentoring_scheduling"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_cols = {c["name"] for c in insp.get_columns("mentoring_requests")}

    if "status_changed_at" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("status_changed_at", sa.DateTime(timezone=True), nullable=True),
        )
        # Existing scheduled/finished requests count as an unread update once.
        op.execute(
            "UPDATE mentoring_requests SET status_changed_at = updated_at WHERE status <> 'PENDING'"
        )
    if "student_seen_at" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("student_seen_at", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade() -> None:
    op.drop_column("mentoring_requests", "student_seen_at")
    op.drop_column("mentoring_requests", "status_changed_at")
