#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PATH="$PWD/.venv/bin:$PATH"
ruff check .
ruff format --check .
export PGDATA="$(mktemp -d /tmp/world-check.XXXXXX)"
trap 'pg_ctl -m fast stop >/dev/null 2>&1 || :; rm -rf "$PGDATA"' EXIT
initdb -U worldmenu -E UTF8 --locale=C -A trust >/dev/null
pg_ctl -l "$PGDATA/server.log" -o "-c listen_addresses='' -k '$PGDATA'" -w start
export DATABASE_URL="dbname=postgres user=worldmenu host='$PGDATA'" WORLD_MENU_LOCAL=true WORLD_MENU_TEST=true
unset SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY
python -m pytest -q
