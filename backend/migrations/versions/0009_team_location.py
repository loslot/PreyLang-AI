"""Team base location, for automatic nearest-team assignment.

Revision ID: 0009_team_location
Revises: 0008_user_profile_oauth
"""
from alembic import op
import sqlalchemy as sa


revision = "0009_team_location"
down_revision = "0008_user_profile_oauth"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("teams") as batch:
        batch.add_column(sa.Column("base_lat", sa.Float(), nullable=True))
        batch.add_column(sa.Column("base_lon", sa.Float(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("teams") as batch:
        batch.drop_column("base_lon")
        batch.drop_column("base_lat")
