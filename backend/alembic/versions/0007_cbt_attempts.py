"""GC-08 Computer Based Test & Activity Log: attempts, question snapshots, answers, revisions, events, leases & submissions."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0007_cbt_attempts"
down_revision: Union[str, None] = "0006_tryout_packages"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "cbt_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("student_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("grant_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("package_version_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("state", sa.String(length=24), server_default="IN_PROGRESS", nullable=False),
        sa.Column("attempt_no", sa.Integer(), server_default="1", nullable=False),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("scoring_status", sa.String(length=20), server_default="PENDING", nullable=False),
        sa.Column("idempotency_key", sa.String(length=120), nullable=False),
        sa.Column("invalidated_reason", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["student_id"], ["student_profiles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["grant_id"], ["student_package_grants.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(
            ["package_version_id"], ["tryout_package_versions.id"], ondelete="RESTRICT"
        ),
        sa.UniqueConstraint("grant_id", "attempt_no", name="uq_cbt_attempts_grant_no"),
        sa.UniqueConstraint("student_id", "idempotency_key", name="uq_cbt_attempts_student_idemp"),
        sa.CheckConstraint("attempt_no > 0", name="ck_cbt_attempts_no_pos"),
    )
    op.create_index(
        "uq_cbt_attempts_single_in_progress",
        "cbt_attempts",
        ["grant_id"],
        unique=True,
        postgresql_where=sa.text("state = 'IN_PROGRESS'"),
    )
    op.create_index("ix_cbt_attempts_student_state", "cbt_attempts", ["student_id", "state"])

    op.create_table(
        "cbt_attempt_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("attempt_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("question_version_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("package_item_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("subject_id", sa.String(length=64), nullable=False),
        sa.Column("subject_name", sa.String(length=150), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("points", sa.Numeric(8, 2), server_default="10.00", nullable=False),
        sa.Column(
            "option_order",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["attempt_id"], ["cbt_attempts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["question_version_id"], ["question_versions.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["package_item_id"], ["package_question_items.id"], ondelete="RESTRICT"
        ),
        sa.UniqueConstraint("attempt_id", "position", name="uq_cbt_aq_attempt_pos"),
        sa.CheckConstraint("position > 0", name="ck_cbt_aq_pos_pos"),
        sa.CheckConstraint("points > 0", name="ck_cbt_aq_points_pos"),
    )
    op.create_index("ix_cbt_aq_attempt", "cbt_attempt_questions", ["attempt_id"])

    op.create_table(
        "cbt_attempt_answers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("attempt_question_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("answer_spec", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("revision_no", sa.Integer(), server_default="0", nullable=False),
        sa.Column("flagged", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("saved_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["attempt_question_id"], ["cbt_attempt_questions.id"], ondelete="CASCADE"
        ),
        sa.UniqueConstraint("attempt_question_id", name="uq_cbt_answers_aq"),
        sa.CheckConstraint("revision_no >= 0", name="ck_cbt_answers_rev_nonneg"),
    )

    op.create_table(
        "cbt_attempt_answer_revisions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("attempt_question_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("revision_no", sa.Integer(), nullable=False),
        sa.Column("answer_spec", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("flagged", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("event_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "server_saved_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["attempt_question_id"], ["cbt_attempt_questions.id"], ondelete="CASCADE"
        ),
        sa.UniqueConstraint("attempt_question_id", "revision_no", name="uq_cbt_ans_rev_aq_rev"),
    )
    op.create_index("ix_cbt_ans_rev_aq", "cbt_attempt_answer_revisions", ["attempt_question_id"])

    op.create_table(
        "cbt_attempt_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("attempt_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("event_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("attempt_question_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("client_session_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("seq", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("client_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "server_received_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "payload",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("late", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("schema_version", sa.SmallInteger(), server_default="1", nullable=False),
        sa.ForeignKeyConstraint(["attempt_id"], ["cbt_attempts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["attempt_question_id"], ["cbt_attempt_questions.id"], ondelete="SET NULL"
        ),
        sa.UniqueConstraint("attempt_id", "event_id", name="uq_cbt_events_attempt_event"),
    )
    op.create_index(
        "ix_cbt_events_attempt_time", "cbt_attempt_events", ["attempt_id", "server_received_at"]
    )

    op.create_table(
        "cbt_attempt_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("attempt_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("client_session_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "last_seen_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["attempt_id"], ["cbt_attempts.id"], ondelete="CASCADE"),
    )
    op.create_index(
        "ix_cbt_sessions_attempt_active", "cbt_attempt_sessions", ["attempt_id", "revoked_at"]
    )

    op.create_table(
        "cbt_attempt_submissions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("attempt_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("final_answers_digest", sa.String(length=64), nullable=False),
        sa.Column("answered_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("total_questions", sa.Integer(), server_default="0", nullable=False),
        sa.Column(
            "submitted_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("reason", sa.String(length=24), server_default="MANUAL_SUBMIT", nullable=False),
        sa.ForeignKeyConstraint(["attempt_id"], ["cbt_attempts.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("attempt_id", name="uq_cbt_submissions_attempt"),
    )


def downgrade() -> None:
    op.drop_table("cbt_attempt_submissions")
    op.drop_index("ix_cbt_sessions_attempt_active", table_name="cbt_attempt_sessions")
    op.drop_table("cbt_attempt_sessions")
    op.drop_index("ix_cbt_events_attempt_time", table_name="cbt_attempt_events")
    op.drop_table("cbt_attempt_events")
    op.drop_index("ix_cbt_ans_rev_aq", table_name="cbt_attempt_answer_revisions")
    op.drop_table("cbt_attempt_answer_revisions")
    op.drop_table("cbt_attempt_answers")
    op.drop_index("ix_cbt_aq_attempt", table_name="cbt_attempt_questions")
    op.drop_table("cbt_attempt_questions")
    op.drop_index("ix_cbt_attempts_student_state", table_name="cbt_attempts")
    op.drop_index("uq_cbt_attempts_single_in_progress", table_name="cbt_attempts")
    op.drop_table("cbt_attempts")
