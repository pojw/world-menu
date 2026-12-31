# World Menu

A culinary travel journal with 56 illustrated dishes across seven countries. Build a private cart, compare estimated local and home prices and publish a named menu with optional attribution.

[Product requirements](docs/requirements.md) · [Architecture](docs/architecture.md) · [Design system](docs/design-system.md) · [HTTP API](docs/api.md) · [Content sources](docs/sources.md) · [Agent instructions](AGENTS.md)

## Choose a login

On the configured Mac, run `./start-hosted.sh` from the project root to start both services for [Supabase email sign-in](http://127.0.0.1:5174/login). This uses the hosted database. Stop both services with Ctrl-C. The launcher uses `lsof` to verify the API owns port 8792. For separate startup commands see [hosted development](#run-the-configured-supabase-project).

Port 5173 is the separate username-only demo. Its accounts, sessions and carts stay local. Use it for browser tests.

## Run locally

Run from the repository root in a POSIX shell as a regular user. The tested setup uses Python 3.14, Node 20.20.2, npm 10.8.2 and PostgreSQL 18. Put `initdb` and `pg_ctl` on PATH.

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

Choose **Open the menu**, select Japan, expand a second dish, add it and one from Mexico, then switch the cart to GBP. Reload and sign in with a demo username. The account currency takes over at sign-in and defaults to USD. The guest dishes appear in your cart alongside any previously saved dishes. Choose **Save cart** to keep the selection in your account. Further edits take effect immediately. Reload before saving to return to the last saved cart. Use **Save as menu** to create a separate named collection. Publish anonymously and open Explore in a private window. In My menus, edit the saved menu, choose a country and add a dish. Cancel and reopen to check that the draft was discarded. Open **Menu details and sharing**, set the original to private, save and reload the shared link.

## Verify

Run `./check.sh` after installation for backend lint, formatting, isolated PostgreSQL tests, frontend unit tests, TypeScript and production build. The test cluster is temporary. Check the journeys in [requirements](docs/requirements.md) on desktop and mobile as well.

With both local services running and Google Chrome installed, run `(cd frontend && node shell.journey.mjs)` for home, navigation and account settings. Run `(cd frontend && node book.journey.mjs)` for keyboard focus, page turns, screen fit and restaurant dialogs. Run `(cd frontend && node journey.mjs)` for a two-session browser test. It creates a temporary demo identity, publishes a sample to local Explore, verifies revocation and deletes that identity. Use a local demo database only.

## Run the configured Supabase project

On the configured workstation the private schema, catalogue and scoped login already exist. Start the hosted-data API and web client in separate terminals from the project root. Keep the demo on 5173 separate.

```sh
backend/.venv/bin/python backend/hosted.py check
backend/.venv/bin/python backend/hosted.py serve
```

```sh
(cd frontend && npm run dev -- --mode hosted --strictPort)
```

Use [the hosted-data client](http://127.0.0.1:5174). In Supabase Authentication → URL Configuration set the development Site URL and allow redirects to `http://127.0.0.1:5174/`. Confirm a test email account and verify a saved menu across sessions. Account deletion requires a server-only `SUPABASE_SECRET_KEY` in the ignored backend/.env.hosted.json file. Restart the backend after adding it. The helper refuses to run with an owner login in that file. Rerun `init` only to apply schema, catalogue or permission changes. It prompts for the owner password.

## Moderate public menus

Readers report menus from Explore or a shared link. Review reports from the project root. Commands use the hosted database and prompt for its owner password, which is not saved. Add `--local` before the command for the demo database.

```sh
backend/.venv/bin/python backend/moderate.py list
backend/.venv/bin/python backend/moderate.py hide MENU_ID
backend/.venv/bin/python backend/moderate.py restore MENU_ID
```

`hide` removes the menu from Explore and stops its share link. `restore` shows it again and dismisses its reports. Use `restore` on a visible menu to dismiss reports without hiding it. Nothing sends a notification, so run `list` regularly.

An existing hosted database needs the new tables. Back it up and run `hosted.py init` before starting or deploying this version of the API.

## Deploy on Vercel

Use two projects from the same repository. Set the FastAPI root to `backend` and the Vite root to `frontend`. Keep Ruff settings in `ruff.toml`. A lint-only `pyproject.toml` can cause Vercel to skip `requirements.txt`.

Set Production variables separately and redeploy each project after changes.

- Backend uses `SUPABASE_URL` and `DATABASE_URL` with the restricted `world_menu_api` login that `init` creates, never the `postgres` owner. Copy both from backend/.env.hosted.json and set `sslmode=verify-full` and `sslrootcert=supabase-root-2021.crt` in place of the local absolute path. The path is relative to the backend root. Leave `WORLD_MENU_LOCAL` unset. Only account deletion requires `SUPABASE_SECRET_KEY`.
- Frontend uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable key). Allow the frontend URL in Supabase Auth redirects. The API destination lives in `frontend/vercel.json`. Never put database or admin credentials in Vite variables.

Check `/docs` and `/api/catalog` on the backend, then `/api/catalog` on the frontend. The backend has no homepage.

## Provisioning another development project

Use a separate project with email authentication and ES256 or RS256 signing. In [Supabase](https://supabase.com/dashboard), find the project reference under project settings, the **session pooler** hostname in Connect, and the publishable and secret keys under API Keys. The database owner password is the one set at creation. Only `init` asks for it, and it is never saved. Allow `http://127.0.0.1:5174/` in Authentication URL Configuration and use it as the Site URL for this development project.

From the root, after installing dependencies, run these locally. Confirm the project shown by `init` before entering the owner password, and use only a dedicated project. Enter secrets only at the hidden prompts. The secret key enables account deletion and may be omitted for the first check.

```sh
backend/.venv/bin/python backend/hosted.py configure
backend/.venv/bin/python backend/hosted.py init
backend/.venv/bin/python backend/hosted.py check
```

`configure` generates a random password for the restricted `world_menu_api` login and writes ignored files `backend/.env.hosted.json` (contains that login) and `frontend/.env.hosted.local` (public values only). Keep both local. It refuses to overwrite them.

`init` connects as the owner, creates the world_menu schema, upserts the catalogue and applies [the role grants and row policies](backend/hosted_permissions.sql). It then enables the restricted login with the password from this checkout, so running it from a second checkout replaces the password used by the first and by any deployment. The API and `check` only use the restricted login, which cannot change the schema or catalogue.

The check command tests the Auth settings endpoint with the public key, inspects published signing algorithms and reads the database schema status as the restricted login over verified TLS. It fails until `init` has created that login. It does not exercise the admin secret or log in.

If an earlier setup saved the `postgres` owner login, the helper stops. Move both ignored files aside, then run `configure` and `init` again. Existing data is kept.

Start the API, then run the last command in another terminal from the root.

```sh
backend/.venv/bin/python backend/hosted.py serve
(cd frontend && npm run dev -- --mode hosted --strictPort)
```

Open [the hosted-data client](http://127.0.0.1:5174) and confirm a test email account. Verify a saved menu across sign-out and sign-in. The API listens on 8792. The local demo on 5173/8791 stays separate. Never use the demo login or browser test with hosted data. For deployment, supply the same variables through host-managed secrets, leave WORLD_MENU_LOCAL unset and use a same-origin /api route and SPA fallback. See [operational limits](docs/architecture.md#operational-boundaries).
