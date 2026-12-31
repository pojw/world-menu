import os
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

import pricing
from app import app
from storage import connect, init

client = TestClient(app)
ramen = {"dish_id": "ramen", "quantity": 2}
items = [ramen]


@pytest.fixture(scope="session", autouse=True)
def seed():
    assert os.getenv("WORLD_MENU_TEST") == "true"
    init(
        [
            {
                "code": "JP",
                "currency": "JPY",
                "dishes": [{"id": "ramen", "estimated_price": 1200}],
            },
            {
                "code": "US",
                "currency": "USD",
                "dishes": [{"id": "burger", "estimated_price": 7}],
            },
        ]
    )


def login():
    username = str(uuid4())
    token = client.post("/api/dev/login", json={"username": username}).json()[
        "access_token"
    ]
    return {"Authorization": "Bearer " + token}


def test_catalog():
    result = client.get("/api/catalog?country=JP").json()
    assert len(result) == 1 and result[0]["dishes"][0]["id"] == "ramen"


def test_me():
    assert client.get("/api/me").status_code == 401
    headers = login()
    assert (
        client.patch(
            "/api/me", json={"preferred_currency": "GBP"}, headers=headers
        ).json()["preferred_currency"]
        == "GBP"
    )
    assert client.get("/api/me", headers=headers).json()["items"] == []


@pytest.mark.parametrize(
    "bad",
    [
        [ramen, ramen],
        [ramen | {"quantity": True}],
        [ramen | {"quantity": 0}],
        [ramen | {"quantity": 100}],
        [ramen | {"dish_id": "unknown"}],
        [ramen | {"price": 1}],
    ],
)
def test_cart_validation(bad):
    headers = login()
    assert (
        client.put("/api/cart", headers=headers, json={"items": items}).status_code
        == 200
    )
    assert (
        client.put("/api/cart", headers=headers, json={"items": bad}).status_code == 422
    )
    assert client.get("/api/me", headers=headers).json()["items"] == items


def test_merge():
    headers = login()
    payload = {"merge_id": str(uuid4()), "items": items}

    def merge(data):
        return client.post("/api/cart/merge", headers=headers, json=data)

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(merge, [payload] * 4))
    assert all(r.json() == {"items": items} for r in results)
    assert merge(payload | {"items": []}).status_code == 409
    assert (
        merge(payload | {"merge_id": str(uuid4())}).json()["items"][0]["quantity"] == 4
    )
    assert merge(payload).json()["items"] == items
    assert client.get("/api/me", headers=headers).json()["items"][0]["quantity"] == 4


def test_menu():
    headers = login()
    other = login()
    data = {"name": "Breakfast", "items": items}
    result = client.post("/api/menus", headers=headers, json=data).json()
    assert result["share_token"] is None
    path = "/api/menus/" + result["id"]
    assert client.patch(path, headers=other, json={"name": "Dinner"}).status_code == 404
    assert client.delete(path, headers=other).status_code == 404
    public = client.patch(
        path, headers=headers, json={"visibility": "public", "is_anonymous": True}
    ).json()
    assert public["creator"] is None and "owner" not in public
    assert public in client.get("/api/explore").json()["menus"]
    shared = "/api/shared/" + public["share_token"]
    assert client.get(shared).json() == public
    assert client.patch(
        path, headers=headers, json={"visibility": "private"}
    ).is_success
    assert client.get(shared).status_code == 404
    unlisted = client.patch(
        path, headers=headers, json={"visibility": "unlisted"}
    ).json()
    assert client.get("/api/explore").json()["menus"] == []
    assert unlisted["share_token"] != public["share_token"]
    assert client.delete("/api/me", headers=headers).is_success
    assert client.get("/api/shared/" + unlisted["share_token"]).status_code == 404
    assert client.get("/api/me", headers=headers).status_code == 401


def test_quote(monkeypatch):
    request = {
        "currency": "GBP",
        "items": [*items, {"dish_id": "burger", "quantity": 2}],
    }
    mock = Mock(
        return_value=(
            {"JPY": "150", "USD": "1", "GBP": "0.8"},
            datetime.now(UTC).date(),
        )
    )
    monkeypatch.setattr(pricing, "fetch", mock)
    for _ in range(2):
        result = client.post("/api/quote", json=request).json()
        assert result["total"] == "24.00"
        assert {g["currency"]: g["rate"] for g in result["groups"]} == {
            "USD": "1.25",
            "JPY": "187.5",
        }
        assert not result["stale"]
    mock.assert_called_once()
    with connect() as db:
        db.execute(
            "UPDATE world_menu.rates SET fetched_at=now()-interval '8 days',attempted_at=NULL"
        )
    mock.side_effect = ValueError
    fallback = client.post("/api/quote", json=request).json()
    assert fallback["stale"] and fallback["total"] == "24.00"


def test_production_auth_boundary(monkeypatch):
    import jwt
    from cryptography.hazmat.primitives.asymmetric import ec

    import auth

    key = ec.generate_private_key(ec.SECP256R1())
    jwks = Mock()
    jwks.get_signing_key_from_jwt.return_value.key = key.public_key()
    monkeypatch.setattr(auth, "keys", lambda: jwks)
    monkeypatch.setattr(auth, "LOCAL", False)
    monkeypatch.setattr(auth, "SUPABASE", "https://demo.supabase.co")
    monkeypatch.setattr(auth, "ISSUER", auth.SUPABASE + "/auth/v1")

    def headers(**override):
        claims = {
            "role": "authenticated",
            "sub": str(uuid4()),
            "exp": int(datetime.now(UTC).timestamp()) + 60,
            "iss": auth.ISSUER,
            "aud": "authenticated",
        }
        return {
            "Authorization": "Bearer "
            + jwt.encode(claims | override, key, algorithm="ES256")
        }

    for invalid in [
        headers(exp=10),
        headers(role="anon"),
        headers(aud="other"),
        headers(iss="another"),
        headers(sub="missing"),
    ]:
        assert client.get("/api/me", headers=invalid).status_code == 401
    named = headers(user_metadata={"username": "Marisol"})
    assert client.get("/api/me", headers=named).json()["username"] == "Marisol"
    assert client.patch("/api/me", json={"username": "Sol"}, headers=named).is_success
    assert client.get("/api/me", headers=named).json()["username"] == "Sol"
    valid = headers()
    assert client.get("/api/me", headers=valid).is_success
    # A deleted account must stay gone while its signed token hasn't yet expired.
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "dummy")
    deletion = Mock()
    monkeypatch.setattr(auth.httpx, "delete", deletion)
    assert client.delete("/api/me", headers=valid).status_code == 204
    deletion.assert_called_once()
    assert client.get("/api/me", headers=valid).status_code == 401
