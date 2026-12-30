"""GC-05 Bank Soal schema: competencies, topics, versioned questions, options, keys, reviews & bulk import.

Revision ID: 0005_question_bank
Revises: 0004_master_data
Create Date: 2026-12-30
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0005_question_bank"
down_revision = "0004_master_data"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "competencies",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("subject_id", sa.String(64), sa.ForeignKey("subjects.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("level_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("levels.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("code", sa.String(40), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("subject_id", "level_id", "code", name="uq_competencies_subject_level_code"),
    )
    op.create_index("ix_competencies_subject_level", "competencies", ["subject_id", "level_id"])

    op.create_table(
        "topics",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("competency_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("competencies.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("code", sa.String(40), nullable=False),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("competency_id", "code", name="uq_topics_competency_code"),
    )
    op.create_index("ix_topics_competency_id", "topics", ["competency_id"])

    op.create_table(
        "qb_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(30), nullable=False, unique=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )

    op.create_table(
        "question_versions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("question_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("qb_questions.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("version_no", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("revision_no", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("status", sa.String(24), nullable=False, server_default="DRAFT"),
        sa.Column("level_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("levels.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("grade_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("grades.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("subject_id", sa.String(64), sa.ForeignKey("subjects.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("competency_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("competencies.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("topic_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("topics.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("question_type", sa.String(30), nullable=False, server_default="SINGLE_CHOICE"),
        sa.Column("difficulty", sa.String(10), nullable=False, server_default="MEDIUM"),
        sa.Column("stimulus_html", sa.Text(), nullable=True),
        sa.Column("stem_html", sa.Text(), nullable=False),
        sa.Column("stem_text", sa.Text(), nullable=False),
        sa.Column("explanation_html", sa.Text(), nullable=True),
        sa.Column("points", sa.Numeric(8, 2), nullable=False, server_default="1.00"),
        sa.Column("image_url", sa.Text(), nullable=True),
        sa.Column("image_alt", sa.Text(), nullable=True),
        sa.Column("source_type", sa.String(20), nullable=False, server_default="ORIGINAL"),
        sa.Column("source_ref", sa.Text(), nullable=True),
        sa.Column("rights_note", sa.Text(), nullable=True),
        sa.Column("tags", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("content_hash", sa.String(64), nullable=True),
        sa.Column("author_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("archived_reason", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("question_id", "version_no", name="uq_question_versions_q_ver"),
        sa.CheckConstraint("version_no > 0", name="ck_question_versions_ver_pos"),
        sa.CheckConstraint("points > 0", name="ck_question_versions_points_pos"),
    )
    op.create_index(
        "uq_question_versions_single_published",
        "question_versions",
        ["question_id"],
        unique=True,
        postgresql_where=sa.text("status = 'PUBLISHED'"),
    )
    op.create_index(
        "ix_question_versions_filter",
        "question_versions",
        ["status", "level_id", "grade_id", "subject_id"],
    )
    op.create_index(
        "ix_question_versions_comp_diff",
        "question_versions",
        ["competency_id", "difficulty"],
    )

    op.create_table(
        "question_options",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("question_version_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("question_versions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("label", sa.String(8), nullable=False),
        sa.Column("content_html", sa.Text(), nullable=False),
        sa.Column("content_text", sa.Text(), nullable=False),
        sa.Column("image_url", sa.Text(), nullable=True),
        sa.UniqueConstraint("question_version_id", "position", name="uq_question_options_ver_pos"),
    )
    op.create_index("ix_question_options_ver_pos", "question_options", ["question_version_id", "position"])

    op.create_table(
        "question_keys",
        sa.Column("question_version_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("question_versions.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("scoring_mode", sa.String(24), nullable=False, server_default="EXACT_MATCH"),
        sa.Column("answer_spec", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
    )

    op.create_table(
        "question_reviews",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("question_version_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("question_versions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("reviewer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("decision", sa.String(20), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index("ix_question_reviews_ver_created", "question_reviews", ["question_version_id", "created_at"])

    op.create_table(
        "question_import_batches",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("uploaded_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("filename", sa.String(200), nullable=False, server_default="import.csv"),
        sa.Column("checksum", sa.String(64), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="VALIDATED"),
        sa.Column("summary", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("uploaded_by", "checksum", name="uq_q_import_batches_user_checksum"),
    )

    op.create_table(
        "question_import_rows",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("batch_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("question_import_batches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("row_no", sa.Integer(), nullable=False),
        sa.Column("raw_data", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("normalized_data", postgresql.JSONB(), nullable=True),
        sa.Column("errors", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("question_version_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("question_versions.id", ondelete="SET NULL"), nullable=True),
        sa.UniqueConstraint("batch_id", "row_no", name="uq_q_import_rows_batch_row"),
    )


def downgrade() -> None:
    op.drop_table("question_import_rows")
    op.drop_table("question_import_batches")
    op.drop_index("ix_question_reviews_ver_created", table_name="question_reviews")
    op.drop_table("question_reviews")
    op.drop_table("question_keys")
    op.drop_index("ix_question_options_ver_pos", table_name="question_options")
    op.drop_table("question_options")
    op.drop_index("ix_question_versions_comp_diff", table_name="question_versions")
    op.drop_index("ix_question_versions_filter", table_name="question_versions")
    op.drop_index("uq_question_versions_single_published", table_name="question_versions")
    op.drop_table("question_versions")
    op.drop_table("qb_questions")
    op.drop_index("ix_topics_competency_id", table_name="topics")
    op.drop_table("topics")
    op.drop_index("ix_competencies_subject_level", table_name="competencies")
    op.drop_table("competencies")
