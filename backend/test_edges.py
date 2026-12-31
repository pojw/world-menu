"""Cross-account isolation and sharing lifecycle checks."""

from datetime import UTC, datetime
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi import HTTPException

import pricing
from storage import connect
from test_app import client, login, ramen
from test_app import seed as seed


def test_merge_overflow_is_atomic_and_receipts_are_per_account():
    owner, other = login(), login()
    full = [ramen | {"quantity": 98}]
    burger = {"dish_id": "burger", "quantity": 1}
    payload = {"merge_id": str(uuid4()), "items": [burger, ramen]}
    assert client.put("/api/cart", headers=owner, json={"items": full}).is_success
    assert (
        client.post("/api/cart/merge", headers=owner, json=payload).status_code == 409
    )
    assert client.get("/api/me", headers=owner).json()["items"] == full

    assert client.post("/api/cart/merge", headers=other, json=payload).json()[
        "items"
    ] == [burger, ramen]
    reduced = [ramen | {"quantity": 97}]
    assert client.put("/api/cart", headers=owner, json={"items": reduced}).is_success
    result = client.post("/api/cart/merge", headers=owner, json=payload)
    assert result.json()["items"] == [burger, ramen | {"quantity": 99}]
    assert client.get("/api/me", headers=other).json()["items"] == [burger, ramen]


def test_anonymise_edit_unlist_and_revoke():
    owner = login()
    name = client.get("/api/me", headers=owner).json()["username"]
    data = {"name": "Lunch", "items": [ramen], "visibility": "public"}
    original = client.post("/api/menus", headers=owner, json=data).json()
    assert original["creator"] == name
    path = "/api/menus/" + original["id"]
    link = "/api/shared/" + original["share_token"]
    assert client.get("/api/menus", headers=login()).json() == []
    assert client.put("/api/cart", headers=owner, json={"items": []}).is_success
    assert client.get(link).json() == original
    changes = {"name": "Dinner", "is_anonymous": True}
    assert (
        client.patch(path, headers=owner, json=changes | {"items": []}).status_code
        == 422
    )
    assert client.get(link).json() == original

    updated = client.patch(path, headers=owner, json=changes).json()
    assert updated["creator"] is None
    assert updated["name"] == "Dinner"
    assert client.get(link).json() == updated
    assert updated in client.get("/api/explore").json()["menus"]
    assert name not in client.get("/api/explore").text

    hidden = client.patch(path, headers=owner, json={"visibility": "unlisted"}).json()
    assert all(
        m["id"] != original["id"] for m in client.get("/api/explore").json()["menus"]
    )
    assert client.get(link).status_code == 404
    new_link = "/api/shared/" + hidden["share_token"]
    assert client.get(new_link).json() == hidden
    assert client.delete(path, headers=owner).status_code == 204
    assert client.get(new_link).status_code == 404


def test_cold_rate_cache_retries_after_cooldown(monkeypatch):
    refresh = Mock(
        side_effect=[
            ValueError("Unavailable"),
            ({"USD": "1", "JPY": "150.5"}, datetime.now(UTC).date()),
        ]
    )
    monkeypatch.setattr(pricing, "fetch", refresh)
    with connect() as db:
        # The cold failure commits its cooldown, so isolate it from all other quotes.
        db.execute("SET search_path TO world_menu")
        db.execute("CREATE TEMP TABLE rates (LIKE world_menu.rates INCLUDING ALL)")
        db.execute("INSERT INTO rates DEFAULT VALUES")
        for _ in range(2):
            with pytest.raises(HTTPException) as error:
                pricing.quote(db, {"burger": 1}, "JPY")
            assert error.value.status_code == 503
        refresh.assert_called_once()
        db.execute("UPDATE rates SET attempted_at=now()-interval '6 minutes'")
        quote = pricing.quote(db, {"burger": 1}, "JPY")
        assert refresh.call_count == 2
        assert not quote["stale"]
        assert quote["total"] == "1054"
