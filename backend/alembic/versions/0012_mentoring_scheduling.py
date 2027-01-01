"""Add scheduling fields (confirmed_schedule, meeting_link, counselor_note) to mentoring_requests.

Revision ID: 0012_mentoring_scheduling
Revises: 0011_adaptive_career_planner
Create Date: 2027-01-01
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0012_mentoring_scheduling"
down_revision = "0011_adaptive_career_planner"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_cols = {c["name"] for c in insp.get_columns("mentoring_requests")}

    if "confirmed_schedule" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("confirmed_schedule", sa.String(length=160), nullable=True),
        )
    if "meeting_link" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("meeting_link", sa.String(length=300), nullable=True),
        )
    if "counselor_note" not in existing_cols:
        op.add_column(
            "mentoring_requests",
            sa.Column("counselor_note", sa.Text(), nullable=True),
        )


def downgrade() -> None:
    op.drop_column("mentoring_requests", "counselor_note")
    op.drop_column("mentoring_requests", "meeting_link")
    op.drop_column("mentoring_requests", "confirmed_schedule")
