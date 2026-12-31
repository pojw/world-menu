import json
import os
from datetime import UTC, datetime
from unittest.mock import MagicMock, Mock
from uuid import uuid4

import psycopg
import pytest
from psycopg.conninfo import conninfo_to_dict, make_conninfo

import auth
import hosted
import pricing
from test_app import client


def test_setup_isolated_files_and_preflight(tmp_path, monkeypatch):
    private = tmp_path / "backend"
    public = tmp_path / "frontend"
    monkeypatch.setattr(hosted, "CONFIG", private)
    monkeypatch.setattr(hosted, "WEB", public)
    monkeypatch.setattr(hosted.os, "umask", Mock())
    monkeypatch.setattr(
        "builtins.input", Mock(side_effect=["a" * 20, "aws-0-test.pooler.supabase.com"])
    )
    monkeypatch.setattr(
        hosted,
        "getpass",
        Mock(side_effect=["sb_publishable_example", "sb_secret_private"]),
    )
    hosted.configure()
    values = json.loads(private.read_text())
    saved = conninfo_to_dict(values["DATABASE_URL"])
    assert saved["user"] == "world_menu_api." + "a" * 20
    assert len(saved["password"]) >= 32
    assert "sb_secret" not in public.read_text()
    assert "DATABASE_URL" not in public.read_text()
    with pytest.raises(SystemExit, match="already exist"):
        hosted.configure()
    for key, value in values.items():
        monkeypatch.setenv(key, value)
    response = Mock()
    request = Mock(return_value=response)
    connect = Mock()
    monkeypatch.setattr(hosted.httpx, "get", request)
    monkeypatch.setattr(hosted.psycopg, "connect", connect)
    response.json.return_value = {"keys": []}
    with pytest.raises(SystemExit, match="asymmetric"):
        hosted.check_project()
    connect.assert_not_called()
    response.json.return_value = {"keys": [{"alg": "ES256"}]}
    hosted.require_api_login()
    hosted.check_project()
    monkeypatch.setattr(hosted, "getpass", Mock(return_value="p' a=ss%#"))
    owner = conninfo_to_dict(hosted.owner_conninfo())
    assert owner["user"] == "postgres." + "a" * 20
    assert owner["password"] == "p' a=ss%#"
    assert owner["sslmode"] == "verify-full" and owner["host"] == saved["host"]
    assert "p' a=ss%#" not in private.read_text()
    db = MagicMock()
    connect.return_value = db
    hosted.check_database()
    db.__enter__.return_value.execute.assert_called_once_with(
        "SELECT to_regnamespace('world_menu') IS NOT NULL"
    )


def test_owner_login_is_refused(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "user=postgres.example dbname=postgres")
    with pytest.raises(SystemExit, match="restricted world_menu_api"):
        hosted.require_api_login()


@pytest.fixture
def hosted_database(monkeypatch):
    """Provision a separate database as a non-superuser owner, as on Supabase."""
    assert os.getenv("WORLD_MENU_TEST") == "true"
    admin = os.environ["DATABASE_URL"]
    with psycopg.connect(admin, autocommit=True) as db:
        db.execute("CREATE ROLE hosted_owner LOGIN CREATEROLE")
        db.execute("CREATE DATABASE hosted_check OWNER hosted_owner")
    owner = make_conninfo(admin, dbname="hosted_check", user="hosted_owner")
    api = make_conninfo(owner, user="world_menu_api", password="runtime")
    monkeypatch.setenv("DATABASE_URL", api)
    monkeypatch.setattr("storage.LOCAL", False)
    try:
        # A second run must succeed, because init also refreshes the catalogue.
        hosted.initialize(owner)
        hosted.initialize(owner)
        assert os.environ["DATABASE_URL"] == api
        yield admin
    finally:
        with psycopg.connect(admin, autocommit=True) as db:
            db.execute("DROP DATABASE hosted_check WITH (FORCE)")
            db.execute("DROP ROLE IF EXISTS world_menu_api")
            db.execute("DROP ROLE hosted_owner")


def test_api_runs_with_restricted_login(hosted_database, monkeypatch):
    with psycopg.connect(hosted_database) as db:
        role = db.execute(
            """SELECT rolcanlogin,rolsuper,rolcreaterole,rolcreatedb,rolbypassrls,
            rolpassword LIKE 'SCRAM-SHA-256$%' FROM pg_authid
            WHERE rolname='world_menu_api'"""
        ).fetchone()
    assert role == (True, False, False, False, False, True)

    for statement in (
        "CREATE TABLE world_menu.extra (id int)",
        "UPDATE world_menu.dishes SET position=0",
        "DELETE FROM world_menu.countries",
        "DELETE FROM world_menu.deleted_users",
        "INSERT INTO world_menu.hidden_menus SELECT id FROM world_menu.menus",
        "DELETE FROM world_menu.hidden_menus",
        "DELETE FROM world_menu.reports",
        "DROP TABLE world_menu.cart",
        "ALTER TABLE world_menu.menus DISABLE ROW LEVEL SECURITY",
    ):
        with psycopg.connect(os.environ["DATABASE_URL"]) as db:
            assert db.execute("SELECT current_user").fetchone()[0] == "world_menu_api"
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                db.execute(statement)

    # Every hosted operation must still work under the limited grants.
    monkeypatch.setattr(auth, "LOCAL", False)
    monkeypatch.setattr(auth, "SUPABASE", "https://example.invalid")
    monkeypatch.setattr(auth, "keys", Mock())
    claims = {"sub": str(uuid4()), "role": "authenticated"}
    monkeypatch.setattr(auth.jwt, "decode", Mock(return_value=claims))
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_test")
    monkeypatch.setattr(auth.httpx, "delete", Mock(return_value=Mock(status_code=200)))
    rates = dict.fromkeys(pricing.CURRENCIES, "1")
    today = datetime.now(UTC).date()
    monkeypatch.setattr(pricing, "fetch", Mock(return_value=(rates, today)))
    headers = {"Authorization": "Bearer test"}

    def call(method, path, body=None):
        response = client.request(method, "/api" + path, headers=headers, json=body)
        assert response.is_success, response.text
        return response.json() if response.content else None

    dish = call("GET", "/catalog")[0]["dishes"][0]["id"]
    items = [{"dish_id": dish, "quantity": 2}]
    assert not call("POST", "/quote", {"currency": "GBP", "items": items})["stale"]
    call("PATCH", "/me", {"preferred_currency": "GBP"})
    assert call("PUT", "/cart", {"items": items})["items"] == items
    merged = call("POST", "/cart/merge", {"merge_id": str(uuid4()), "items": items})
    assert merged["items"][0]["quantity"] == 4
    draft = {"name": "Lunch", "items": items, "visibility": "public"}
    menu = call("POST", "/menus", draft)
    path = "/menus/" + menu["id"]
    call("PATCH", path, {"name": "Dinner", "items": items})
    assert call("GET", "/menus")[0]["name"] == "Dinner"
    assert call("GET", "/explore")["menus"][0]["id"] == menu["id"]
    assert call("GET", "/shared/" + menu["share_token"])["id"] == menu["id"]
    reader = {"sub": str(uuid4()), "role": "authenticated"}
    monkeypatch.setattr(auth.jwt, "decode", Mock(return_value=reader))
    call("POST", path + "/report", {"reason": "Rude title"})
    monkeypatch.setattr(auth.jwt, "decode", Mock(return_value=claims))
    call("DELETE", path)
    call("POST", "/menus", draft)
    call("DELETE", "/me")
    assert client.get("/api/explore").json()["menus"] == []
    assert client.get("/api/me", headers=headers).status_code == 401
