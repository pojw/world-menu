#!/bin/sh
# Keep the web client and API pointed at the same Supabase project.
set -eu
cd "$(dirname "$0")"
backend/.venv/bin/python backend/hosted.py serve &
api=$!
cleanup() {
  kill "$api" 2>/dev/null || :
  wait "$api" 2>/dev/null || :
}
trap cleanup EXIT
trap 'exit 130' INT TERM
# Don't launch a client against another process already occupying the API port.
for attempt in $(seq 1 100); do
  if ! kill -0 "$api" 2>/dev/null; then
    wait "$api"
    exit 1
  fi
  if lsof -nP -a -p "$api" -iTCP:8792 -sTCP:LISTEN >/dev/null; then
    cd frontend
    npm run dev -- --mode hosted --strictPort
    exit
  fi
  sleep 0.3
done
echo "Supabase API did not start on port 8792." >&2
exit 1
