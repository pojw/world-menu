"""Reader reports and moderator hide and restore checks."""

import os
from uuid import uuid4

import pytest

import moderate
from storage import connect
from test_app import client, login
from test_app import seed as seed
from test_explore import owner as owner
from test_explore import page, publish


def report(headers, mid, reason="Rude title"):
    return client.post(
        f"/api/menus/{mid}/report", headers=headers, json={"reason": reason}
    )


@pytest.fixture
def run(monkeypatch, capsys):
    monkeypatch.setattr(
        moderate, "connection", lambda local: os.environ["DATABASE_URL"]
    )

    def command(*args):
        moderate.main(list(args))
        return capsys.readouterr().out

    return command


def test_report_hide_and_restore(owner, run):
    menu, other = publish(owner, "Bad\x1b[2J"), publish(owner, "Good")
    path, link = "/api/menus/" + menu["id"], "/api/shared/" + menu["share_token"]
    assert run("list") == "No reported or hidden menus.\n"
    reader = login()
    assert report(reader, menu["id"]).status_code == 204
    # Reports alone never remove a menu, and one account counts once.
    assert report(reader, menu["id"], "Again").status_code == 204
    assert len(page()["menus"]) == 2
    listing = run("list")
    assert menu["id"] in listing and "reports: 1" in listing
    assert "Rude title" in listing and "Again" not in listing
    assert "\x1b" not in listing and other["id"] not in listing

    run("hide", menu["id"])
    run("hide", menu["id"])
    assert [m["id"] for m in page()["menus"]] == [other["id"]]
    assert client.get(link).status_code == 404
    assert report(reader, menu["id"]).status_code == 404
    assert "HIDDEN" in run("list")
    mine = {
        m["id"]: m["hidden"] for m in client.get("/api/menus", headers=owner).json()
    }
    assert mine == {menu["id"]: True, other["id"]: False}

    # The author cannot undo hiding by editing or republishing the same menu.
    for change in (
        {"name": "New"},
        {"visibility": "private"},
        {"visibility": "public"},
    ):
        edited = client.patch(path, headers=owner, json=change).json()
        assert edited["hidden"]
    assert [m["id"] for m in page()["menus"]] == [other["id"]]
    assert client.get("/api/shared/" + edited["share_token"]).status_code == 404

    run("restore", menu["id"])
    assert len(page()["menus"]) == 2
    assert client.get("/api/shared/" + edited["share_token"]).is_success
    assert run("list") == "No reported or hidden menus.\n"
    # A dismissed report does not stop a later one.
    assert report(reader, menu["id"]).status_code == 204
    run("hide", menu["id"])
    assert client.delete(path, headers=owner).status_code == 204
    assert run("list") == "No reported or hidden menus.\n"


def test_hidden_menus_do_not_leave_gaps_in_pages(owner, run):
    ids = [publish(owner, f"Menu {n}")["id"] for n in range(4)][::-1]
    run("hide", ids[1])
    first = page(limit=2)
    assert [m["id"] for m in first["menus"]] == [ids[0], ids[2]]
    second = page(limit=2, cursor=first["next_cursor"])
    assert [m["id"] for m in second["menus"]] == [ids[3]]
    assert second["next_cursor"] is None


def test_report_rules(owner, run):
    menu, private = publish(owner, "Lunch"), publish(owner, "Mine", "private")
    reader = login()
    assert report({}, menu["id"]).status_code == 401
    assert report(owner, menu["id"]).status_code == 422
    assert report(reader, private["id"]).status_code == 404
    assert report(reader, uuid4()).status_code == 404
    for reason in ("", "   ", "x" * 501):
        assert report(reader, menu["id"], reason).status_code == 422
    assert report(reader, menu["id"]).status_code == 204
    # Deleting the reporter removes their report.
    assert client.delete("/api/me", headers=reader).is_success
    with connect() as db:
        count = db.execute("SELECT count(*) n FROM world_menu.reports").fetchone()["n"]
    assert count == 0
    with pytest.raises(SystemExit, match="No menu"):
        run("hide", str(uuid4()))
