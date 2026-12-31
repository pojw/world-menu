"""Explore paging checks."""

import base64

import pytest

from storage import connect
from test_app import client, login, ramen
from test_app import seed as seed


def publish(headers, name, visibility="public"):
    data = {"name": name, "items": [ramen], "visibility": visibility}
    return client.post("/api/menus", headers=headers, json=data).json()


def page(**params):
    response = client.get("/api/explore", params=params)
    assert response.is_success, response.text
    return response.json()


@pytest.fixture
def owner():
    with connect() as db:
        db.execute("DELETE FROM world_menu.menus")
    headers = login()
    yield headers
    assert client.delete("/api/me", headers=headers).is_success


def test_pages_cover_every_public_menu_once(owner):
    ids = [publish(owner, f"Menu {n}")["id"] for n in range(5)]
    publish(owner, "Private", "private")
    publish(owner, "Unlisted", "unlisted")
    # Equal edit times must not drop or repeat menus at a page boundary.
    with connect() as db:
        db.execute("UPDATE world_menu.menus SET updated_at=now()")
    seen, cursor, sizes = [], None, []
    while True:
        result = page(limit=2, **({"cursor": cursor} if cursor else {}))
        seen += [m["id"] for m in result["menus"]]
        sizes.append(len(result["menus"]))
        cursor = result["next_cursor"]
        if cursor is None:
            break
    assert sizes == [2, 2, 1]
    assert sorted(seen) == sorted(ids) and len(seen) == 5
    assert "updated_at" not in result["menus"][0]


def test_new_menus_do_not_shift_the_next_page(owner):
    old, middle, new = (publish(owner, n)["id"] for n in ("Old", "Middle", "New"))
    first = page(limit=1)
    assert [m["id"] for m in first["menus"]] == [new]
    publish(owner, "Newest")
    second = page(limit=2, cursor=first["next_cursor"])
    assert [m["id"] for m in second["menus"]] == [middle, old]
    assert second["next_cursor"] is None


def test_default_page_is_bounded(owner):
    for n in range(21):
        publish(owner, f"Menu {n}")
    first = page()
    assert len(first["menus"]) == 20
    assert len(page(cursor=first["next_cursor"])["menus"]) == 1


@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 51},
        {"cursor": ""},
        {"cursor": "nonsense"},
        {"cursor": "\u00e9"},
        {"cursor": base64.urlsafe_b64encode(b"2026-01-01|x").decode()},
        {"cursor": "a" * 201},
    ],
)
def test_invalid_paging_is_rejected(params):
    assert client.get("/api/explore", params=params).status_code == 422
