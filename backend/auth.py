import os
from functools import lru_cache
from typing import Annotated
from uuid import UUID, uuid4

import httpx
import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg import Connection

from storage import LOCAL, database

DB = Annotated[Connection, Depends(database, scope="function")]
SUPABASE = os.getenv("SUPABASE_URL", "").rstrip("/")
ISSUER = SUPABASE + "/auth/v1"
if LOCAL and (
    SUPABASE
    or not os.environ["DATABASE_URL"].startswith("dbname=postgres user=worldmenu host=")
):
    raise RuntimeError("Use dev.sh for local authentication")


@lru_cache
def keys():
    return jwt.PyJWKClient(ISSUER + "/.well-known/jwks.json", timeout=5)


def login(db, request: Request, username):
    if request.client.host not in ("::1", "127.0.0.1", "testclient"):
        raise HTTPException(403, "Local demo only")
    db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (username,))
    token = db.execute(
        "SELECT token FROM dev_users WHERE username=%s", (username,)
    ).fetchone()
    if token:
        return {"access_token": token["token"]}
    uid = uuid4()
    db.execute("INSERT INTO profiles(id,username) VALUES (%s,%s)", (uid, username))
    token = db.execute(
        "INSERT INTO dev_users(username,id) VALUES (%s,%s) RETURNING token",
        (username, uid),
    ).fetchone()
    return {"access_token": token["token"]}


def authenticate(
    db: DB,
    authorization: Annotated[
        HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
    ],
):
    invalid = HTTPException(401, "Sign in again")
    if not authorization:
        raise invalid
    token = authorization.credentials
    if LOCAL:
        try:
            key = UUID(token)
        except ValueError:
            raise invalid
        row = db.execute("SELECT id FROM dev_users WHERE token=%s", (key,)).fetchone()
        if not row:
            raise invalid
        uid = row["id"]
    else:
        if not SUPABASE.startswith("https://"):
            raise HTTPException(503, "Authentication is not configured")
        try:
            key = keys().get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                key.key,
                algorithms=["ES256", "RS256"],
                issuer=ISSUER,
                audience="authenticated",
                options={"require": ["exp", "sub"]},
            )
            uid = UUID(claims["sub"])
            if claims.get("role") != "authenticated":
                raise invalid
        except jwt.exceptions.PyJWKClientConnectionError:
            raise HTTPException(503, "Authentication unavailable")
        except (ValueError, jwt.PyJWTError):
            raise invalid
        # Serialize first access and deletion even before a profile exists.
        db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (str(uid),))
        if db.execute("SELECT 1 FROM deleted_users WHERE id=%s", (uid,)).fetchone():
            raise invalid
        # Metadata provides an initial display label only. Ownership always uses sub.
        meta = claims.get("user_metadata")
        label = meta.get("username") if isinstance(meta, dict) else None
        name = label.strip() if isinstance(label, str) else ""
        if not 1 <= len(name) <= 48 or not name.isprintable():
            name = f"Traveler-{str(uid)[:6]}"
        db.execute(
            "INSERT INTO profiles(id,username) VALUES (%s,%s) ON CONFLICT DO NOTHING",
            (uid, name),
        )
    # A per-account row lock serializes competing cart writes and guest merges.
    if not db.execute(
        "SELECT 1 FROM profiles WHERE id=%s FOR UPDATE", (uid,)
    ).fetchone():
        raise invalid
    return uid


User = Annotated[UUID, Depends(authenticate, scope="function")]


def delete_account(db, uid):
    if not LOCAL:
        key = os.getenv("SUPABASE_SECRET_KEY") or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        if not key:
            raise HTTPException(503, "Account deletion is not configured")
        headers = {"apikey": key, "X-Supabase-Api-Version": "2024-01-01"}
        if not key.startswith("sb_secret_"):
            headers["Authorization"] = f"Bearer {key}"
        try:
            r = httpx.delete(
                f"{ISSUER}/admin/users/{uid}",
                headers=headers,
                timeout=6,
            )
            # A retry can arrive after Auth committed but its response was lost.
            if r.status_code == 404:
                detail = r.json()
                if (
                    not isinstance(detail, dict)
                    or detail.get("error_code", detail.get("code")) != "user_not_found"
                ):
                    r.raise_for_status()
            else:
                r.raise_for_status()
        except (httpx.HTTPError, ValueError):
            raise HTTPException(503, "Account deletion unavailable")
        # Supabase access tokens may remain valid until expiry after deletion.
        db.execute("INSERT INTO deleted_users VALUES (%s)", (uid,))
    db.execute("DELETE FROM profiles WHERE id=%s", (uid,))
