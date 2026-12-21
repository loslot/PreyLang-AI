"""When a reported photo/video was really taken (EXIF / MP4 metadata), to catch old media."""
from alembic import op
import sqlalchemy as sa

revision = "0013_report_media_date"
down_revision = "0012_report_lifecycle"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("mini_observations") as batch:
        batch.add_column(sa.Column("media_taken_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("media_date_source", sa.String(length=16), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("mini_observations") as batch:
        batch.drop_column("media_date_source")
        batch.drop_column("media_taken_at")
