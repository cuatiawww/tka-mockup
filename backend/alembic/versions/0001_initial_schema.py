"""initial schema for garuda cerdas tka platform

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-29 14:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")

    op.create_table(
        "users",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False, server_default="murid"),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("nisn", sa.String(length=32), nullable=True),
        sa.Column("jenjang", sa.String(length=16), nullable=True),
        sa.Column("kelas", sa.String(length=48), nullable=True),
        sa.Column("school_name", sa.String(length=150), nullable=True),
        sa.Column("chosen_subject_ids", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
        sa.Column("parent_name", sa.String(length=150), nullable=True),
        sa.Column("parent_consent", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_demo_seed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_role", "users", ["role"], unique=False)
    op.create_index("ix_users_nisn", "users", ["nisn"], unique=False)

    op.create_table(
        "subjects",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("jenjang", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
        sa.Column("category", sa.String(length=16), nullable=False, server_default="wajib"),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("topics", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
        sa.UniqueConstraint("code", name="uq_subjects_code"),
    )

    op.create_table(
        "questions",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("jenjang", sa.String(length=16), nullable=False),
        sa.Column(
            "subject_id",
            sa.String(length=64),
            sa.ForeignKey("subjects.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("topic", sa.String(length=150), nullable=False),
        sa.Column("subtopic", sa.String(length=150), nullable=False),
        sa.Column("format", sa.String(length=24), nullable=False, server_default="pg"),
        sa.Column("difficulty", sa.String(length=16), nullable=False, server_default="sedang"),
        sa.Column("cognitive_level", sa.String(length=24), nullable=False, server_default="aplikasi"),
        sa.Column("curation_status", sa.String(length=32), nullable=False, server_default="approved"),
        sa.Column("stimulus", sa.Text(), nullable=True),
        sa.Column("image_url", sa.Text(), nullable=True),
        sa.Column("image_caption", sa.String(length=255), nullable=True),
        sa.Column("stem", sa.Text(), nullable=False),
        sa.Column("options", sa.JSON(), nullable=True),
        sa.Column("correct_key", sa.String(length=16), nullable=True),
        sa.Column("correct_keys", sa.JSON(), nullable=True),
        sa.Column("statements", sa.JSON(), nullable=True),
        sa.Column("explanation", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_by", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index("ix_questions_jenjang", "questions", ["jenjang"], unique=False)
    op.create_index("ix_questions_subject_id", "questions", ["subject_id"], unique=False)
    op.create_index("ix_questions_subtopic", "questions", ["subtopic"], unique=False)
    op.create_index("ix_questions_curation_status", "questions", ["curation_status"], unique=False)

    op.create_table(
        "exam_packages",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("jenjang", sa.String(length=16), nullable=False),
        sa.Column("subject_ids", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
        sa.Column("duration_minutes", sa.Integer(), nullable=False, server_default="60"),
        sa.Column("question_ids", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="published"),
        sa.Column("is_adaptive", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column(
            "target_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("adaptive_summary", sa.JSON(), nullable=True),
        sa.Column("price_idr", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_by", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index("ix_exam_packages_jenjang", "exam_packages", ["jenjang"], unique=False)
    op.create_index("ix_exam_packages_status", "exam_packages", ["status"], unique=False)
    op.create_index("ix_exam_packages_target_user_id", "exam_packages", ["target_user_id"], unique=False)

    op.create_table(
        "attempts",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "exam_id",
            sa.String(length=64),
            sa.ForeignKey("exam_packages.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("exam_title", sa.String(length=200), nullable=False),
        sa.Column("jenjang", sa.String(length=16), nullable=False),
        sa.Column("is_adaptive", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("duration_used_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("question_ids", sa.JSON(), nullable=False, server_default=sa.text("'[]'::json")),
        sa.Column("answers", sa.JSON(), nullable=False, server_default=sa.text("'{}'::json")),
        sa.Column("evaluation", sa.JSON(), nullable=False, server_default=sa.text("'{}'::json")),
    )
    op.create_index("ix_attempts_user_id", "attempts", ["user_id"], unique=False)
    op.create_index("ix_attempts_exam_id", "attempts", ["exam_id"], unique=False)

    op.create_table(
        "vouchers",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("code", sa.String(length=48), nullable=False),
        sa.Column("voucher_type", sa.String(length=24), nullable=False, server_default="gratis"),
        sa.Column("jenjang", sa.String(length=16), nullable=True),
        sa.Column("discount_pct", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("max_uses", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("used_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index("ix_vouchers_code", "vouchers", ["code"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_vouchers_code", table_name="vouchers")
    op.drop_table("vouchers")
    op.drop_index("ix_attempts_exam_id", table_name="attempts")
    op.drop_index("ix_attempts_user_id", table_name="attempts")
    op.drop_table("attempts")
    op.drop_index("ix_exam_packages_target_user_id", table_name="exam_packages")
    op.drop_index("ix_exam_packages_status", table_name="exam_packages")
    op.drop_index("ix_exam_packages_jenjang", table_name="exam_packages")
    op.drop_table("exam_packages")
    op.drop_index("ix_questions_curation_status", table_name="questions")
    op.drop_index("ix_questions_subtopic", table_name="questions")
    op.drop_index("ix_questions_subject_id", table_name="questions")
    op.drop_index("ix_questions_jenjang", table_name="questions")
    op.drop_table("questions")
    op.drop_table("subjects")
    op.drop_index("ix_users_nisn", table_name="users")
    op.drop_index("ix_users_role", table_name="users")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
