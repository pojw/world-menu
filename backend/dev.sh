#!/bin/sh
# Dedicated, socket-only cluster for development. No connection to external databases.
set -eu
cd "$(dirname "$0")"
export PATH="$PWD/.venv/bin:$PATH"
export PGDATA="$PWD/.pgdata"
if [ ! -f "$PGDATA/PG_VERSION" ]; then
  initdb -U worldmenu -E UTF8 --locale=C -A trust >/dev/null
fi
if ! pg_ctl status >/dev/null; then
  pg_ctl -l "$PGDATA/server.log" -o "-c listen_addresses='' -k '$PGDATA'" -w start
fi
export DATABASE_URL="dbname=postgres user=worldmenu host='$PGDATA'"
export WORLD_MENU_LOCAL=true
unset SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY
python -m app
exec uvicorn app:app --host 127.0.0.1 --port 8791 --no-proxy-headers
