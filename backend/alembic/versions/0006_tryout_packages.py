"""GC-06 Try Out Packages: versioned packages, blueprint sections, pinned question items, student grants & publication logs."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006_tryout_packages"
down_revision: Union[str, None] = "0005_question_bank"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "tryout_packages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("code", name="uq_tryout_packages_code"),
        sa.UniqueConstraint("slug", name="uq_tryout_packages_slug"),
    )

    op.create_table(
        "tryout_package_versions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("package_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("version_no", sa.Integer(), server_default="1", nullable=False),
        sa.Column("revision_no", sa.Integer(), server_default="1", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="DRAFT", nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("level_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("grade_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("academic_year_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("access_type", sa.String(length=20), server_default="PILOT_FREE", nullable=False),
        sa.Column("price_idr", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("duration_seconds", sa.Integer(), server_default="1500", nullable=False),
        sa.Column("max_attempts", sa.Integer(), server_default="1", nullable=False),
        sa.Column("opens_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closes_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("access_days", sa.Integer(), server_default="30", nullable=False),
        sa.Column("selection_mode", sa.String(length=24), server_default="FIXED", nullable=False),
        sa.Column("scoring_policy", sa.String(length=32), server_default="EXACT_MATCH_V1", nullable=False),
        sa.Column(
            "release_policy",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text(
                '\'{"show_score_immediately": true, "show_explanation_after_submit": true, "hide_key_during_exam": true}\'::jsonb'
            ),
            nullable=False,
        ),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["package_id"], ["tryout_packages.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["level_id"], ["levels.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["grade_id"], ["grades.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["academic_year_id"], ["academic_years.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("package_id", "version_no", name="uq_pkg_versions_pkg_ver"),
        sa.CheckConstraint("version_no > 0", name="ck_pkg_versions_ver_pos"),
        sa.CheckConstraint("price_idr >= 0", name="ck_pkg_versions_price_nonneg"),
        sa.CheckConstraint("duration_seconds > 0", name="ck_pkg_versions_duration_pos"),
        sa.CheckConstraint("max_attempts > 0", name="ck_pkg_versions_attempts_pos"),
        sa.CheckConstraint("access_days > 0", name="ck_pkg_versions_access_days_pos"),
        sa.CheckConstraint(
            "opens_at IS NULL OR closes_at IS NULL OR opens_at < closes_at",
            name="ck_pkg_versions_window_valid",
        ),
    )
    op.create_index(
        "uq_pkg_versions_single_published",
        "tryout_package_versions",
        ["package_id"],
        unique=True,
        postgresql_where=sa.text("status = 'PUBLISHED'"),
    )
    op.create_index(
        "ix_pkg_versions_catalog",
        "tryout_package_versions",
        ["status", "level_id", "grade_id", "academic_year_id"],
    )

    op.create_table(
        "package_sections",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("package_version_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("subject_id", sa.String(length=64), nullable=False),
        sa.Column("section_type", sa.String(length=20), server_default="REQUIRED", nullable=False),
        sa.Column("position", sa.SmallInteger(), server_default="1", nullable=False),
        sa.Column("target_count", sa.Integer(), server_default="1", nullable=False),
        sa.ForeignKeyConstraint(
            ["package_version_id"], ["tryout_package_versions.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["subject_id"], ["subjects.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("package_version_id", "position", name="uq_pkg_sections_ver_pos"),
        sa.UniqueConstraint("package_version_id", "subject_id", name="uq_pkg_sections_ver_subj"),
        sa.CheckConstraint("position > 0", name="ck_pkg_sections_pos_pos"),
        sa.CheckConstraint("target_count > 0", name="ck_pkg_sections_target_pos"),
    )

    op.create_table(
        "package_question_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("section_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("question_version_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("position", sa.Integer(), server_default="1", nullable=False),
        sa.Column("points", sa.Numeric(8, 2), server_default="1.00", nullable=False),
        sa.ForeignKeyConstraint(["section_id"], ["package_sections.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["question_version_id"], ["question_versions.id"], ondelete="RESTRICT"
        ),
        sa.UniqueConstraint("section_id", "position", name="uq_pkg_q_items_sec_pos"),
        sa.UniqueConstraint("section_id", "question_version_id", name="uq_pkg_q_items_sec_qv"),
        sa.CheckConstraint("position > 0", name="ck_pkg_q_items_pos_pos"),
        sa.CheckConstraint("points > 0", name="ck_pkg_q_items_points_pos"),
    )
    op.create_index("ix_pkg_q_items_qv", "package_question_items", ["question_version_id"])

    op.create_table(
        "student_package_grants",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("student_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("package_version_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_type", sa.String(length=20), server_default="PILOT_ADMIN", nullable=False),
        sa.Column("source_ref", sa.String(length=100), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="ACTIVE", nullable=False),
        sa.Column(
            "granted_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("max_attempts", sa.Integer(), server_default="1", nullable=False),
        sa.Column("used_attempts", sa.Integer(), server_default="0", nullable=False),
        sa.Column("price_snapshot_idr", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("revoked_reason", sa.Text(), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.ForeignKeyConstraint(["student_id"], ["student_profiles.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(
            ["package_version_id"], ["tryout_package_versions.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint(
            "source_type",
            "source_ref",
            "student_id",
            "package_version_id",
            name="uq_student_pkg_grants_idempotent",
        ),
        sa.CheckConstraint("max_attempts > 0", name="ck_student_pkg_grants_max_pos"),
        sa.CheckConstraint("used_attempts >= 0", name="ck_student_pkg_grants_used_nonneg"),
        sa.CheckConstraint("price_snapshot_idr >= 0", name="ck_student_pkg_grants_price_nonneg"),
    )
    op.create_index(
        "ix_student_pkg_grants_student", "student_package_grants", ["student_id", "status"]
    )

    op.create_table(
        "package_publication_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("version_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("action", sa.String(length=24), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["version_id"], ["tryout_package_versions.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="RESTRICT"),
    )
    op.create_index(
        "ix_pkg_pub_logs_ver_created", "package_publication_logs", ["version_id", "created_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_pkg_pub_logs_ver_created", table_name="package_publication_logs")
    op.drop_table("package_publication_logs")
    op.drop_index("ix_student_pkg_grants_student", table_name="student_package_grants")
    op.drop_table("student_package_grants")
    op.drop_index("ix_pkg_q_items_qv", table_name="package_question_items")
    op.drop_table("package_question_items")
    op.drop_table("package_sections")
    op.drop_index("ix_pkg_versions_catalog", table_name="tryout_package_versions")
    op.drop_index("uq_pkg_versions_single_published", table_name="tryout_package_versions")
    op.drop_table("tryout_package_versions")
    op.drop_table("tryout_packages")
