# World Menu

A culinary travel journal with 56 illustrated dishes across seven countries. Build a private cart, compare estimated local and home prices and publish a named menu with optional attribution.

[Product requirements](docs/requirements.md) · [Architecture](docs/architecture.md) · [HTTP API](docs/api.md) · [Content sources](docs/sources.md) · [Agent instructions](AGENTS.md)

## Run locally

Use a POSIX shell with Python 3.14, Node 20.20+ and npm, and PostgreSQL 18 tools including initdb and pg_ctl on PATH. Use a regular account. Run from the repository root.

```sh
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
(cd frontend && npm ci)
./backend/dev.sh
```

In a second terminal at the root run the following command.

```sh
cd frontend && npm run dev -- --strictPort
```

Open [World Menu](http://127.0.0.1:5173/) and [interactive API docs](http://127.0.0.1:8791/docs). If the journal cannot load, check [the catalogue](http://127.0.0.1:8791/api/catalog) and confirm ports 8791 and 5173 are free before restarting. Local data lives in backend/.pgdata. Stop both terminals with Ctrl-C and run the following from the root to stop the local database.

```sh
pg_ctl -D "$PWD/backend/.pgdata" stop
```

Local demo sign-in uses a username only. Anyone with local access can use that identity. Keep both services on loopback and use fictional names. No hosted account is needed. Quotes request Frankfurter rates and can use a dated demo snapshot offline.

## Try it

Open Japan, expand a second dish, add it and one from Mexico, then switch the cart to GBP. Reload and sign in with a demo username. The account currency takes over at sign-in and defaults to USD. Changing the display name leaves the local login name unchanged. Save a named menu. Publish anonymously, open Explore in a private window, then set the original to private and reload the shared link.

## Verify

Run `./check.sh` after installation for backend lint, formatting, isolated PostgreSQL tests, frontend unit tests, TypeScript and production build. The test cluster is temporary. Check the journeys in [requirements](docs/requirements.md) on desktop and mobile as well.

With both local services running and Google Chrome installed, run `(cd frontend && node journey.mjs)` for a two-session browser test. It creates a temporary demo identity, publishes a sample to local Explore, verifies revocation and deletes that identity. Use a local demo database only.

## Hosted configuration

For Supabase use an isolated project, asymmetric signing keys, and a PostgreSQL connection with schema privileges. Set DATABASE_URL, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the backend environment and leave WORLD_MENU_LOCAL unset. From backend/ run `.venv/bin/python -m app` to initialise, then `.venv/bin/uvicorn app:app --port 8791`. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env.local before building. Never expose the service role to Vite. Production needs a same-origin /api route and an SPA fallback. See [operational limits](docs/architecture.md#operational-boundaries). Hosted services and deployment are outside the local demo.
