#!/bin/sh
set -eu

echo "[entrypoint] Waiting for PostgreSQL to accept connections..."
python - <<'PY'
import os
import sys
import time
import psycopg

db_url = os.environ.get("DATABASE_URL", "")
# Convert SQLAlchemy driver prefix to plain libpq URL for psycopg.connect
conn_url = db_url.replace("postgresql+psycopg://", "postgresql://", 1)

for attempt in range(1, 31):
    try:
        with psycopg.connect(conn_url, connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1")
        print("[entrypoint] PostgreSQL is ready.")
        sys.exit(0)
    except Exception as exc:
        print(f"[entrypoint] DB not ready yet ({attempt}/30): {exc}")
        time.sleep(2)

print("[entrypoint] ERROR: PostgreSQL did not become ready in time.", file=sys.stderr)
sys.exit(1)
PY

if [ "${AUTO_MIGRATE:-true}" = "true" ]; then
    echo "[entrypoint] Running Alembic migrations (alembic upgrade head)..."
    alembic upgrade head
fi

if [ "${AUTO_SEED:-false}" = "true" ]; then
    echo "[entrypoint] Running idempotent seed..."
    python -m app.db.seed
fi

echo "[entrypoint] Starting server: $*"
exec "$@"
