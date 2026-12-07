"""Alembic environment. Uses the application's DATABASE_URL and metadata."""

from alembic import context
from sqlalchemy import create_engine

from app.config import get_settings
from app.database import Base
from app import models  # noqa: F401  (register tables on Base.metadata)

target_metadata = Base.metadata


def _configure(connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        render_as_batch=connection.dialect.name == "sqlite",
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connection = context.config.attributes.get("connection")
    if connection is not None:
        _configure(connection)
        return
    engine = create_engine(get_settings().database_url)
    with engine.connect() as conn:
        _configure(conn)


if context.is_offline_mode():
    raise SystemExit("Offline migrations are not supported; run against a database.")
run_migrations_online()
