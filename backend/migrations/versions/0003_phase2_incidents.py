"""Phase 2: import runs, incidents, alerts, field reports.

Revision ID: 0003_phase2_incidents
Revises: 0002_phase1_trust
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0003_phase2_incidents"
down_revision = "0002_phase1_trust"
branch_labels = None
depends_on = None

JSON_VARIANT = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")
TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "import_runs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("trigger", sa.String(16), nullable=False),
        sa.Column("source", sa.String(255), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column("rows_read", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cambodia_rows", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("inserted", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("updated", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("scored", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("unscored", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("started_at", TS, nullable=False),
        sa.Column("finished_at", TS, nullable=True),
    )
    op.create_table(
        "incidents",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("incident_date", sa.Date(), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("radius_km", sa.Float(), nullable=False, server_default="0"),
        sa.Column("detection_count", sa.Integer(), nullable=False),
        sa.Column("max_frp", sa.Float(), nullable=False),
        sa.Column("total_frp", sa.Float(), nullable=False),
        sa.Column("max_score", sa.Float(), nullable=True),
        sa.Column("risk_level", sa.String(16), nullable=True),
        sa.Column("top_detection_id", sa.Integer(), nullable=True),
        sa.Column("protected_area_name", sa.String(255), nullable=True),
        sa.Column("satellites", sa.String(64), nullable=False, server_default=""),
        sa.Column("first_time_utc", sa.String(8), nullable=False, server_default=""),
        sa.Column("last_time_utc", sa.String(8), nullable=False, server_default=""),
        sa.Column("priority_score", sa.Float(), nullable=False, server_default="0"),
        sa.Column("priority_rank", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("priority_parts", JSON_VARIANT, nullable=True),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("updated_at", TS, nullable=False),
    )
    op.create_index("ix_incidents_incident_date", "incidents", ["incident_date"])
    op.create_index("ix_incidents_protected_area_name", "incidents", ["protected_area_name"])

    with op.batch_alter_table("wildfire_hotspots") as batch:
        batch.add_column(sa.Column("incident_id", sa.Integer(), nullable=True))
        batch.create_foreign_key(
            "fk_hotspot_incident", "incidents", ["incident_id"], ["id"], ondelete="SET NULL"
        )
        batch.create_index("ix_wildfire_hotspots_incident_id", ["incident_id"])

    op.create_table(
        "alerts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("incident_id", sa.Integer(), sa.ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("summary_km", sa.Text(), nullable=False),
        sa.Column("summary_en", sa.Text(), nullable=False),
        sa.Column("actions_km", JSON_VARIANT, nullable=False),
        sa.Column("actions_en", JSON_VARIANT, nullable=False),
        sa.Column("message_text", sa.Text(), nullable=False),
        sa.Column("writer", sa.String(64), nullable=False),
        sa.Column("validation", JSON_VARIANT, nullable=True),
        sa.Column("facts", JSON_VARIANT, nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("telegram_message_id", sa.String(64), nullable=True),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("approved_at", TS, nullable=True),
        sa.Column("sent_at", TS, nullable=True),
    )
    op.create_index("ix_alerts_incident_id", "alerts", ["incident_id"])
    op.create_index("ix_alerts_status", "alerts", ["status"])

    op.create_table(
        "field_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("incident_id", sa.Integer(), sa.ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("reporter", sa.String(100), nullable=True),
        sa.Column("photo_filename", sa.String(64), nullable=True),
        sa.Column("created_at", TS, nullable=False),
    )
    op.create_index("ix_field_reports_incident_id", "field_reports", ["incident_id"])


def downgrade() -> None:
    op.drop_table("field_reports")
    op.drop_table("alerts")
    with op.batch_alter_table("wildfire_hotspots") as batch:
        batch.drop_index("ix_wildfire_hotspots_incident_id")
        batch.drop_constraint("fk_hotspot_incident", type_="foreignkey")
        batch.drop_column("incident_id")
    op.drop_table("incidents")
    op.drop_table("import_runs")
