"""Baseline: schema as created by the original create_all() prototype.

Revision ID: 0001_baseline
Revises:
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None

JSON_VARIANT = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "wildfire_hotspots",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("acq_date", sa.Date(), nullable=False),
        sa.Column("acq_time", sa.String(16), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("lat_grid", sa.Float(), nullable=False),
        sa.Column("lon_grid", sa.Float(), nullable=False),
        sa.Column("bright_ti4", sa.Float(), nullable=False),
        sa.Column("bright_ti5", sa.Float(), nullable=False),
        sa.Column("frp", sa.Float(), nullable=False),
        sa.Column("confidence", sa.String(32), nullable=False),
        sa.Column("daynight", sa.String(8), nullable=False),
        sa.Column("protected_area_name", sa.String(255), nullable=True),
        sa.Column("risk_score", sa.Float(), nullable=False),
        sa.Column("risk_level", sa.String(16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_wildfire_hotspots_id", "wildfire_hotspots", ["id"])
    op.create_index("ix_wildfire_hotspots_acq_date", "wildfire_hotspots", ["acq_date"])
    op.create_index("ix_wildfire_hotspots_lat_grid", "wildfire_hotspots", ["lat_grid"])
    op.create_index("ix_wildfire_hotspots_lon_grid", "wildfire_hotspots", ["lon_grid"])
    op.create_index("ix_wildfire_hotspots_protected_area_name", "wildfire_hotspots", ["protected_area_name"])
    op.create_index("ix_wildfire_hotspots_risk_level", "wildfire_hotspots", ["risk_level"])
    op.create_index("ix_hotspot_grid_date", "wildfire_hotspots", ["lat_grid", "lon_grid", "acq_date"])

    op.create_table(
        "weather_observations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("obs_date", sa.Date(), nullable=False),
        sa.Column("lat_grid", sa.Float(), nullable=False),
        sa.Column("lon_grid", sa.Float(), nullable=False),
        sa.Column("temp_max_c", sa.Float(), nullable=False),
        sa.Column("wind_speed_kmh", sa.Float(), nullable=False),
        sa.Column("wind_direction_deg", sa.Float(), nullable=False),
        sa.Column("precip_mm", sa.Float(), nullable=False),
        sa.Column("soil_moisture", sa.Float(), nullable=False),
        sa.Column("dry_heat_index", sa.Float(), nullable=False),
        sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_weather_observations_id", "weather_observations", ["id"])
    op.create_index("ix_weather_observations_obs_date", "weather_observations", ["obs_date"])
    op.create_index("ix_weather_grid_date", "weather_observations", ["obs_date", "lat_grid", "lon_grid"])

    op.create_table(
        "ai_advisories",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "hotspot_id",
            sa.Integer(),
            sa.ForeignKey("wildfire_hotspots.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("risk_level", sa.String(16), nullable=False),
        sa.Column("alert_khmer", sa.Text(), nullable=False),
        sa.Column("alert_english", sa.Text(), nullable=False),
        sa.Column("recommended_actions_khmer", JSON_VARIANT, nullable=False),
        sa.Column("model_used", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_ai_advisories_id", "ai_advisories", ["id"])
    op.create_index("ix_ai_advisories_hotspot_id", "ai_advisories", ["hotspot_id"])


def downgrade() -> None:
    op.drop_table("ai_advisories")
    op.drop_table("weather_observations")
    op.drop_table("wildfire_hotspots")
