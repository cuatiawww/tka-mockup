"""Add GC-09 Results & Evaluation tables (attempt_results, result_question_items, result_breakdowns, attempt_behavior_summaries, result_regrade_requests).

Revision ID: 0009_results_evaluation
Revises: 0008_integration_contracts
Create Date: 2026-12-31
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0009_results_evaluation"
down_revision = "0008_integration_contracts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "attempt_results",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "attempt_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cbt_attempts.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("result_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("scoring_policy", sa.String(32), nullable=False, server_default="EXACT_MATCH_V1"),
        sa.Column("state", sa.String(20), nullable=False, server_default="PENDING"),
        sa.Column("earned_points", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("max_points", sa.Numeric(12, 2), nullable=False, server_default="1.00"),
        sa.Column("score", sa.Numeric(5, 2), nullable=False, server_default="0.00"),
        sa.Column("predicate", sa.String(32), nullable=False, server_default="Kurang"),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("incorrect_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("unanswered_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("partial_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("duration_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("scored_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("input_digest", sa.String(64), nullable=False),
        sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("attempt_id", "result_version", name="uq_attempt_results_attempt_ver"),
        sa.CheckConstraint("result_version > 0", name="ck_attempt_results_ver_pos"),
        sa.CheckConstraint("max_points > 0", name="ck_attempt_results_max_pts_pos"),
        sa.CheckConstraint("score >= 0 AND score <= 100", name="ck_attempt_results_score_range"),
        sa.CheckConstraint(
            "correct_count >= 0 AND incorrect_count >= 0 AND unanswered_count >= 0 AND partial_count >= 0",
            name="ck_attempt_results_counts_nonneg",
        ),
        sa.CheckConstraint("duration_seconds >= 0", name="ck_attempt_results_duration_nonneg"),
    )
    op.create_index(
        "uq_attempt_results_single_current",
        "attempt_results",
        ["attempt_id"],
        unique=True,
        postgresql_where=sa.text("is_current = true AND state = 'READY'"),
    )
    op.create_index(
        "ix_attempt_results_attempt_state", "attempt_results", ["attempt_id", "state"]
    )
    op.create_index("ix_attempt_results_scored_at", "attempt_results", ["scored_at"])

    op.create_table(
        "result_question_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "result_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("attempt_results.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "attempt_question_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cbt_attempt_questions.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("earned_points", sa.Numeric(8, 2), nullable=False, server_default="0.00"),
        sa.Column("max_points", sa.Numeric(8, 2), nullable=False, server_default="1.00"),
        sa.Column("outcome", sa.String(20), nullable=False, server_default="UNANSWERED"),
        sa.Column("answer_revision_no", sa.Integer(), nullable=False, server_default="0"),
        sa.UniqueConstraint("result_id", "attempt_question_id", name="uq_rqi_result_aq"),
        sa.CheckConstraint("max_points > 0", name="ck_rqi_max_pts_pos"),
    )
    op.create_index("ix_rqi_result_id", "result_question_items", ["result_id"])

    op.create_table(
        "result_breakdowns",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "result_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("attempt_results.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("dimension", sa.String(24), nullable=False),
        sa.Column("dimension_id", sa.String(120), nullable=False),
        sa.Column("label_snapshot", sa.Text(), nullable=False),
        sa.Column(
            "meta_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("question_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("earned_points", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
        sa.Column("max_points", sa.Numeric(12, 2), nullable=False, server_default="1.00"),
        sa.Column("score", sa.Numeric(5, 2), nullable=False, server_default="0.00"),
        sa.UniqueConstraint(
            "result_id", "dimension", "dimension_id", name="uq_result_breakdowns_dim"
        ),
    )
    op.create_index(
        "ix_result_breakdowns_result_dim", "result_breakdowns", ["result_id", "dimension"]
    )

    op.create_table(
        "attempt_behavior_summaries",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "result_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("attempt_results.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("metrics_version", sa.String(32), nullable=False, server_default="BEHAVIOR_V1"),
        sa.Column(
            "summary",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "quality_flags",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("result_id", name="uq_attempt_behavior_result"),
    )

    op.create_table(
        "result_regrade_requests",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "result_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("attempt_results.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("proposed_policy", sa.String(32), nullable=False, server_default="EXACT_MATCH_V1"),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column(
            "requested_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "approved_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column("status", sa.String(20), nullable=False, server_default="PENDING"),
        sa.Column("decision_note", sa.Text(), nullable=True),
        sa.Column("diff_summary", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "new_result_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("attempt_results.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_regrade_requests_result_status", "result_regrade_requests", ["result_id", "status"]
    )


def downgrade() -> None:
    op.drop_index("ix_regrade_requests_result_status", table_name="result_regrade_requests")
    op.drop_table("result_regrade_requests")
    op.drop_table("attempt_behavior_summaries")
    op.drop_index("ix_result_breakdowns_result_dim", table_name="result_breakdowns")
    op.drop_table("result_breakdowns")
    op.drop_index("ix_rqi_result_id", table_name="result_question_items")
    op.drop_table("result_question_items")
    op.drop_index("ix_attempt_results_scored_at", table_name="attempt_results")
    op.drop_index("ix_attempt_results_attempt_state", table_name="attempt_results")
    op.drop_index("uq_attempt_results_single_current", table_name="attempt_results")
    op.drop_table("attempt_results")
