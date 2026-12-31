"""Add GC-10 Adaptive Remediation Practice & AI Career/Study Planner tables.

Revision ID: 0011_adaptive_career_planner
Revises: 0010_payments_vouchers_e2e
Create Date: 2026-12-31
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0011_adaptive_career_planner"
down_revision = "0010_payments_vouchers_e2e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "study_programs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("code", sa.String(40), nullable=False, unique=True),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("field", sa.String(80), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column(
            "typical_activities",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "related_subjects",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "interest_tags",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("source_url", sa.Text(), nullable=True),
        sa.Column("source_updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("verified", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("status", sa.String(20), nullable=False, server_default="ACTIVE"),
    )
    op.create_index("ix_study_programs_field_status", "study_programs", ["field", "status"])

    op.create_table(
        "student_goals",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("student_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("exploration_mode", sa.String(24), nullable=False, server_default="UNDECIDED"),
        sa.Column(
            "target_program_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("study_programs.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("target_program_label", sa.String(160), nullable=True),
        sa.Column("target_institution_name", sa.String(160), nullable=True),
        sa.Column("target_year", sa.Integer(), nullable=True),
        sa.Column("target_score", sa.Integer(), nullable=True),
        sa.Column("weekly_study_hours", sa.Integer(), nullable=False, server_default="4"),
        sa.Column("status", sa.String(20), nullable=False, server_default="ACTIVE"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_student_goals_student", "student_goals", ["student_id"])

    op.create_table(
        "study_interest_profiles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("student_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "interest_tags",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "preferred_activities",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("learning_style", sa.String(64), nullable=False, server_default="LATIHAN_BERTAHAP"),
        sa.Column("consent_scope", sa.String(64), nullable=False, server_default="SELF_STUDY_ONLY"),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_study_interest_student", "study_interest_profiles", ["student_id"], unique=True)

    op.create_table(
        "adaptive_practice_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "student_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("student_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "source_attempt_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("cbt_attempts.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column(
            "target_competencies",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "questions_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "answers_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("score", sa.Numeric(5, 2), nullable=True),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("total_questions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(20), nullable=False, server_default="IN_PROGRESS"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_adaptive_practice_student_created",
        "adaptive_practice_sessions",
        ["student_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_adaptive_practice_student_created", table_name="adaptive_practice_sessions")
    op.drop_table("adaptive_practice_sessions")
    op.drop_index("ix_study_interest_student", table_name="study_interest_profiles")
    op.drop_table("study_interest_profiles")
    op.drop_index("ix_student_goals_student", table_name="student_goals")
    op.drop_table("student_goals")
    op.drop_index("ix_study_programs_field_status", table_name="study_programs")
    op.drop_table("study_programs")
