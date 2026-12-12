"""Province / district / commune on each detection (geoBoundaries KHM), filled for existing rows.

Revision ID: 0005_admin_areas
Revises: 0004_accounts
"""
from alembic import op
import sqlalchemy as sa

revision = "0005_admin_areas"
down_revision = "0004_accounts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("wildfire_hotspots") as batch:
        batch.add_column(sa.Column("province", sa.String(64), nullable=True))
        batch.add_column(sa.Column("district", sa.String(64), nullable=True))
        batch.add_column(sa.Column("commune", sa.String(64), nullable=True))
    op.create_index("ix_wildfire_hotspots_province", "wildfire_hotspots", ["province"])
    op.create_index("ix_wildfire_hotspots_district", "wildfire_hotspots", ["district"])

    # Backfill from the stored coordinates (real point-in-polygon lookup, nothing guessed).
    from app.services.firms_service import find_admin_area

    conn = op.get_bind()
    rows = conn.execute(sa.text("SELECT id, latitude, longitude FROM wildfire_hotspots")).fetchall()
    stmt = sa.text("UPDATE wildfire_hotspots SET province=:province, district=:district, commune=:commune WHERE id=:id")
    for rid, lat, lon in rows:
        conn.execute(stmt, {"id": rid, **find_admin_area(lat, lon)})


def downgrade() -> None:
    op.drop_index("ix_wildfire_hotspots_district", "wildfire_hotspots")
    op.drop_index("ix_wildfire_hotspots_province", "wildfire_hotspots")
    with op.batch_alter_table("wildfire_hotspots") as batch:
        batch.drop_column("commune")
        batch.drop_column("district")
        batch.drop_column("province")
