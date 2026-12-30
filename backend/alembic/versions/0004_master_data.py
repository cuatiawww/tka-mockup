"""GC-04 Master Data schema: regions, sources, grade_subjects, academic_years, school import batches & extensions.

Revision ID: 0004_master_data
Revises: 0003_auth_access_management
Create Date: 2026-12-30
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0004_master_data"
down_revision = "0003_auth_access_management"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. regions
    op.create_table(
        "regions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "parent_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("regions.id", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column("kind", sa.String(15), nullable=False),
        sa.Column("source_namespace", sa.String(50), nullable=False),
        sa.Column("external_code", sa.String(50), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint(
            "source_namespace",
            "external_code",
            name="uq_regions_namespace_external_code",
        ),
    )
    op.create_index("ix_regions_parent_id", "regions", ["parent_id"])
    op.create_index("ix_regions_kind", "regions", ["kind"])

    # 2. master_data_sources
    op.create_table(
        "master_data_sources",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("code", sa.String(40), nullable=False, unique=True),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("base_url", sa.Text(), nullable=True),
        sa.Column("license_note", sa.Text(), nullable=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )

    # 3. Extend schools table (widen npsn varchar(8) -> varchar(32) + GC-04 fields)
    op.alter_column(
        "schools",
        "npsn",
        existing_type=sa.String(8),
        type_=sa.String(32),
        existing_nullable=True,
    )
    op.add_column(
        "schools",
        sa.Column(
            "region_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("regions.id", ondelete="RESTRICT"),
            nullable=True,
        ),
    )
    op.add_column("schools", sa.Column("form_code", sa.String(20), nullable=True))
    op.add_column("schools", sa.Column("ownership", sa.String(15), nullable=True))
    op.add_column("schools", sa.Column("address", sa.Text(), nullable=True))
    op.add_column(
        "schools",
        sa.Column(
            "source_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("master_data_sources.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.add_column("schools", sa.Column("external_id", sa.String(100), nullable=True))
    op.add_column("schools", sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_schools_region_id", "schools", ["region_id"])
    op.create_index(
        "uq_schools_source_external_id",
        "schools",
        ["source_id", "external_id"],
        unique=True,
        postgresql_where=sa.text("source_id IS NOT NULL AND external_id IS NOT NULL"),
    )

    # 4. Extend school_requests review columns
    op.add_column(
        "school_requests",
        sa.Column(
            "reviewed_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=True,
        ),
    )
    op.add_column(
        "school_requests",
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("school_requests", sa.Column("review_note", sa.Text(), nullable=True))

    # 5. Extend subjects with is_active
    op.add_column(
        "subjects",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
    )

    # 6. grade_subjects
    op.create_table(
        "grade_subjects",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "grade_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("grades.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "subject_id",
            sa.String(64),
            sa.ForeignKey("subjects.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("grade_id", "subject_id", name="uq_grade_subjects_grade_subject"),
    )
    op.create_index("ix_grade_subjects_subject_id", "grade_subjects", ["subject_id"])

    # 7. academic_years
    op.create_table(
        "academic_years",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("label", sa.String(20), nullable=False, unique=True),
        sa.Column("starts_on", sa.Date(), nullable=False),
        sa.Column("ends_on", sa.Date(), nullable=False),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("starts_on < ends_on", name="ck_academic_years_date_order"),
    )
    op.create_index(
        "uq_academic_years_single_default",
        "academic_years",
        ["is_default"],
        unique=True,
        postgresql_where=sa.text("is_default = true"),
    )

    # 8. school_import_batches
    op.create_table(
        "school_import_batches",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "source_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("master_data_sources.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "uploaded_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("checksum", sa.String(64), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="STAGED"),
        sa.Column(
            "approved_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=True,
        ),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("applied_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "summary",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint(
            "source_id", "checksum", name="uq_school_import_batches_source_checksum"
        ),
    )
    op.create_index("ix_school_import_batches_status", "school_import_batches", ["status"])

    # 9. school_import_rows
    op.create_table(
        "school_import_rows",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("school_import_batches.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("row_no", sa.Integer(), nullable=False),
        sa.Column(
            "raw_data",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "normalized_data",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "errors",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("action", sa.String(20), nullable=False, server_default="NEW"),
        sa.Column("before_data", postgresql.JSONB(), nullable=True),
        sa.Column("after_data", postgresql.JSONB(), nullable=True),
        sa.Column(
            "target_school_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("schools.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("batch_id", "row_no", name="uq_school_import_rows_batch_row"),
    )
    op.create_index(
        "ix_school_import_rows_action", "school_import_rows", ["batch_id", "action"]
    )


def downgrade() -> None:
    op.drop_index("ix_school_import_rows_action", table_name="school_import_rows")
    op.drop_table("school_import_rows")
    op.drop_index("ix_school_import_batches_status", table_name="school_import_batches")
    op.drop_table("school_import_batches")
    op.drop_index("uq_academic_years_single_default", table_name="academic_years")
    op.drop_table("academic_years")
    op.drop_index("ix_grade_subjects_subject_id", table_name="grade_subjects")
    op.drop_table("grade_subjects")
    op.drop_column("subjects", "is_active")
    op.drop_column("school_requests", "review_note")
    op.drop_column("school_requests", "reviewed_at")
    op.drop_column("school_requests", "reviewed_by")
    op.drop_index("uq_schools_source_external_id", table_name="schools")
    op.drop_index("ix_schools_region_id", table_name="schools")
    op.drop_column("schools", "last_synced_at")
    op.drop_column("schools", "external_id")
    op.drop_column("schools", "source_id")
    op.drop_column("schools", "address")
    op.drop_column("schools", "ownership")
    op.drop_column("schools", "form_code")
    op.drop_column("schools", "region_id")
    op.alter_column(
        "schools",
        "npsn",
        existing_type=sa.String(32),
        type_=sa.String(8),
        existing_nullable=True,
    )
    op.drop_table("master_data_sources")
    op.drop_index("ix_regions_kind", table_name="regions")
    op.drop_index("ix_regions_parent_id", table_name="regions")
    op.drop_table("regions")
