"""Connect the local app to a dedicated hosted Supabase development project."""

import argparse
import json
import os
import re
from getpass import getpass
from pathlib import Path

import httpx
import psycopg
from psycopg.conninfo import make_conninfo

ROOT = Path(__file__).resolve().parent
CONFIG = ROOT / ".env.hosted.json"
WEB = ROOT.parent / "frontend" / ".env.hosted.local"


def configure():
    if CONFIG.exists() or WEB.exists():
        raise SystemExit(
            "Hosted files already exist. Review them before changing projects."
        )
    ref = input("Supabase project reference (not URL): ").strip()
    host = input("Session pooler hostname only: ").strip()
    public = getpass("Publishable key (sb_publishable_…): ").strip()
    secret = getpass("Backend secret key (sb_secret_…, optional for now): ").strip()
    password = getpass("Database password: ")
    if not re.fullmatch(r"[a-z0-9]{20}", ref) or not re.fullmatch(
        r"[a-z0-9-]+\.pooler\.supabase\.com", host
    ):
        raise SystemExit("Check the project reference and session pooler host.")
    if not re.fullmatch(r"sb_publishable_[\w-]+", public) or not password:
        raise SystemExit("Enter a publishable key and a nonempty database password.")
    if secret and not re.fullmatch(r"sb_secret_[\w-]+", secret):
        raise SystemExit("Use a backend secret key or leave it blank.")
    url = f"https://{ref}.supabase.co"
    db = make_conninfo(
        host=host,
        user=f"postgres.{ref}",
        password=password,
        dbname="postgres",
        port=5432,
        sslmode="verify-full",
        sslrootcert=str(ROOT / "supabase-root-2021.crt"),
        connect_timeout=8,
    )
    values = {"SUPABASE_URL": url, "DATABASE_URL": db, "SUPABASE_SECRET_KEY": secret}
    os.umask(0o077)
    with CONFIG.open("x") as f:
        json.dump(values, f, indent=2)
    with WEB.open("x") as f:
        f.write(f"VITE_SUPABASE_URL={url}\nVITE_SUPABASE_ANON_KEY={public}\n")
    print("Local files created. Run the check command before initialization.")


def preflight():
    url = os.environ["SUPABASE_URL"]
    fields = dict(line.split("=", 1) for line in WEB.read_text().splitlines() if line)
    if fields["VITE_SUPABASE_URL"] != url:
        raise SystemExit("Frontend and backend project URLs differ.")
    headers = {"apikey": fields["VITE_SUPABASE_ANON_KEY"]}
    settings = httpx.get(f"{url}/auth/v1/settings", headers=headers, timeout=8)
    settings.raise_for_status()
    jwks = httpx.get(f"{url}/auth/v1/.well-known/jwks.json", timeout=8)
    jwks.raise_for_status()
    if not any(k.get("alg") in ("ES256", "RS256") for k in jwks.json()["keys"]):
        raise SystemExit("No supported asymmetric signing key found.")
    with psycopg.connect(os.environ["DATABASE_URL"]) as db:
        exists = db.execute(
            "SELECT to_regnamespace('world_menu') IS NOT NULL"
        ).fetchone()[0]
    print(f"Connected to {url}. World Menu schema present: {exists}.")
    if not os.environ.get("SUPABASE_SECRET_KEY"):
        print("Account deletion unavailable until a backend secret key is configured.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["configure", "check", "init", "serve"])
    command = parser.parse_args().command
    if command == "configure":
        configure()
        return
    if not CONFIG.exists() or not WEB.exists():
        raise SystemExit("Run configure first.")
    os.environ.pop("WORLD_MENU_LOCAL", None)
    os.environ.pop("SUPABASE_SERVICE_ROLE_KEY", None)
    os.environ.update(json.loads(CONFIG.read_text()))
    preflight()
    if command == "init":
        from storage import init

        init()
        print("Schema and catalogue initialized.")
    elif command == "serve":
        import uvicorn

        uvicorn.run("app:app", host="127.0.0.1", port=8792, proxy_headers=False)


if __name__ == "__main__":
    try:
        main()
    except (httpx.HTTPError, psycopg.Error, ValueError, KeyError) as exc:
        raise SystemExit(
            f"Hosted setup failed ({type(exc).__name__}). Check project, keys, TLS and database settings."
        ) from None
