"""Keep schema changes and audit trail modifications outside the web role."""

from .models import engine

with engine.begin() as connection:
    connection.exec_driver_sql("REVOKE ALL ON alembic_version FROM polis_app")
    connection.exec_driver_sql("REVOKE UPDATE, DELETE ON audit FROM polis_app")
