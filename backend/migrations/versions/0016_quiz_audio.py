"""Read-aloud audio for the Mini App quiz, and 12 more quiz questions."""
from alembic import op
import sqlalchemy as sa

revision = "0016_quiz_audio"
down_revision = "0015_user_photos"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "mini_audio",
        sa.Column("key", sa.String(64), primary_key=True),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    # A new install gets every question from seed_mini_content; only add them to a quiz that already exists.
    conn = op.get_bind()
    if not conn.execute(sa.text("SELECT 1 FROM mini_quiz_questions LIMIT 1")).first():
        return
    from app.services.mini_content import EXTRA_QUESTIONS

    known = {r[0] for r in conn.execute(sa.text("SELECT question_en FROM mini_quiz_questions"))}
    top = conn.execute(sa.text("SELECT COALESCE(MAX(sort), 0) FROM mini_quiz_questions")).scalar() or 0
    table = sa.table(
        "mini_quiz_questions",
        sa.column("question_en", sa.String), sa.column("question_km", sa.String),
        sa.column("options_en", sa.JSON), sa.column("options_km", sa.JSON),
        sa.column("correct_index", sa.Integer),
        sa.column("explanation_en", sa.String), sa.column("explanation_km", sa.String),
        sa.column("sort", sa.Integer), sa.column("published", sa.Boolean),
    )
    rows = [q for q in EXTRA_QUESTIONS if q["question_en"] not in known]
    if rows:
        op.bulk_insert(table, [{**q, "sort": top + (i + 1) * 10, "published": True} for i, q in enumerate(rows)])


def downgrade() -> None:
    op.drop_table("mini_audio")
