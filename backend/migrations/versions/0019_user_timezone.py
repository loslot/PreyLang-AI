"""users.timezone: the zone the website shows times in. Default: Cambodia (UTC+7)."""
from alembic import op
import sqlalchemy as sa

revision = "0019_user_timezone"
down_revision = "0018_email_codes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("timezone", sa.String(40), nullable=False, server_default="Asia/Phnom_Penh"))


def downgrade() -> None:
    op.drop_column("users", "timezone")
