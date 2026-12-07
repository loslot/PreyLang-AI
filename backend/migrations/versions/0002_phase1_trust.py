"""Phase 1 trust fixes.

- Delete simulator rows (confidence = 'simulated'): they are not NASA detections.
- Delete all AI advisories: they quote scores from the old synthetic model / fallback scorer.
- Clear the weather cache: rows may come from the removed invented-weather fallback.
- Remove duplicate detections, then add a unique key (date, time, lat, lon, satellite).
- Scores and weather become nullable. Existing scores came from the synthetic model, so
  they are cleared and marked 'needs_rescore'.

Revision ID: 0002_phase1_trust
Revises: 0001_baseline
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0002_phase1_trust"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None

JSON_VARIANT = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.execute("DELETE FROM ai_advisories")
    op.execute("DELETE FROM wildfire_hotspots WHERE confidence = 'simulated'")
    op.execute(
        """
        DELETE FROM wildfire_hotspots WHERE id NOT IN (
            SELECT MIN(id) FROM wildfire_hotspots
            GROUP BY acq_date, acq_time, latitude, longitude
        )
        """
    )
    op.execute("DELETE FROM weather_observations")

    with op.batch_alter_table("wildfire_hotspots") as batch:
        batch.add_column(sa.Column("satellite", sa.String(16), nullable=False, server_default=""))
        batch.add_column(sa.Column("score_status", sa.String(32), nullable=False, server_default="pending"))
        batch.add_column(sa.Column("model_features", JSON_VARIANT, nullable=True))
        batch.add_column(sa.Column("score_explanation", JSON_VARIANT, nullable=True))
        batch.add_column(sa.Column("model_version", sa.String(128), nullable=True))
        batch.add_column(sa.Column("scored_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True))
        batch.alter_column("risk_score", existing_type=sa.Float(), nullable=True)
        batch.alter_column("risk_level", existing_type=sa.String(16), nullable=True)
        batch.create_unique_constraint(
            "uq_hotspot_detection", ["acq_date", "acq_time", "latitude", "longitude", "satellite"]
        )

    op.execute(
        "UPDATE wildfire_hotspots SET risk_score = NULL, risk_level = NULL, score_status = 'needs_rescore'"
    )

    with op.batch_alter_table("weather_observations") as batch:
        for col in ("temp_max_c", "wind_speed_kmh", "wind_direction_deg", "precip_mm",
                    "soil_moisture", "dry_heat_index"):
            batch.alter_column(col, existing_type=sa.Float(), nullable=True)
        batch.add_column(sa.Column("source", sa.String(32), nullable=False, server_default="open-meteo"))
        batch.create_unique_constraint("uq_weather_grid_date", ["obs_date", "lat_grid", "lon_grid"])


def downgrade() -> None:
    raise NotImplementedError("Phase 1 removes untrusted data; downgrade is not supported.")
