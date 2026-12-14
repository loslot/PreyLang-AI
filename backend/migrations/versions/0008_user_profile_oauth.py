"""Add user address fields and external identity links.

Revision ID: 0008_user_profile_oauth
Revises: 0007_team_delivery
"""
from alembic import op
import sqlalchemy as sa


revision = "0008_user_profile_oauth"
down_revision = "0007_team_delivery"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("village", sa.String(length=100), nullable=True))
        batch.add_column(sa.Column("commune", sa.String(length=100), nullable=True))
        batch.add_column(sa.Column("district", sa.String(length=100), nullable=True))
        batch.add_column(sa.Column("province", sa.String(length=100), nullable=True))
    op.create_table(
        "oauth_identities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("provider", sa.String(length=16), nullable=False),
        sa.Column("subject", sa.String(length=255), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("provider", "subject", name="uq_oauth_provider_subject"),
    )
    op.create_index("ix_oauth_identities_user_id", "oauth_identities", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_oauth_identities_user_id", table_name="oauth_identities")
    op.drop_table("oauth_identities")
    with op.batch_alter_table("users") as batch:
        batch.drop_column("province")
        batch.drop_column("district")
        batch.drop_column("commune")
        batch.drop_column("village")
