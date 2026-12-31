"""GC-05-06 Integration: question_legacy_mappings, subject_code_aliases & package_validation_runs."""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0008_integration_contracts"
down_revision: Union[str, None] = "0007_cbt_attempts"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "question_legacy_mappings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("source_namespace", sa.String(length=64), nullable=False),
        sa.Column("legacy_id", sa.String(length=120), nullable=False),
        sa.Column("question_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("question_version_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="PENDING", nullable=False),
        sa.Column("conflict_reason", sa.Text(), nullable=True),
        sa.Column(
            "raw_source",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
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
        sa.ForeignKeyConstraint(["question_id"], ["qb_questions.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(
            ["question_version_id"], ["question_versions.id"], ondelete="RESTRICT"
        ),
        sa.UniqueConstraint("source_namespace", "legacy_id", name="uq_q_legacy_map_ns_id"),
    )
    op.create_index("ix_q_legacy_map_status", "question_legacy_mappings", ["status"])

    op.create_table(
        "subject_code_aliases",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("source_namespace", sa.String(length=64), server_default="IMPORT_CSV", nullable=False),
        sa.Column("legacy_code", sa.String(length=40), nullable=False),
        sa.Column("subject_id", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["subject_id"], ["subjects.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("source_namespace", "legacy_code", name="uq_subj_alias_ns_code"),
    )
    op.create_index("ix_subj_alias_code", "subject_code_aliases", ["legacy_code"])

    op.create_table(
        "package_validation_runs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("package_version_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("input_hash", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=12), server_default="FAIL", nullable=False),
        sa.Column(
            "checked_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "issues",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["package_version_id"], ["tryout_package_versions.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="RESTRICT"),
    )
    op.create_index(
        "ix_pkg_val_runs_ver_checked",
        "package_validation_runs",
        ["package_version_id", "checked_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_pkg_val_runs_ver_checked", table_name="package_validation_runs")
    op.drop_table("package_validation_runs")
    op.drop_index("ix_subj_alias_code", table_name="subject_code_aliases")
    op.drop_table("subject_code_aliases")
    op.drop_index("ix_q_legacy_map_status", table_name="question_legacy_mappings")
    op.drop_table("question_legacy_mappings")
