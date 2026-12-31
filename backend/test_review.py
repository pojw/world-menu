"""Hosted account removal against a simulated identity provider."""

from unittest.mock import Mock
from uuid import uuid4

import httpx
import pytest

import auth
from test_app import client, items
from test_app import seed as seed


@pytest.mark.parametrize(
    "missing_user",
    [
        {"code": 404, "error_code": "user_not_found", "msg": "User not found"},
        {"code": "user_not_found", "message": "User not found"},
    ],
)
def test_retry_deletion_after_lost_provider_response(monkeypatch, missing_user):
    uid = str(uuid4())
    monkeypatch.setattr(auth, "LOCAL", False)
    monkeypatch.setattr(auth, "SUPABASE", "https://example.invalid")
    monkeypatch.setattr(auth, "ISSUER", auth.SUPABASE + "/auth/v1")
    monkeypatch.setattr(auth, "keys", Mock())
    claims = {"sub": uid, "role": "authenticated"}
    monkeypatch.setattr(auth.jwt, "decode", Mock(return_value=claims))
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_test")
    request = httpx.Request("DELETE", f"{auth.ISSUER}/admin/users/{uid}")
    responses = [
        httpx.ReadTimeout("Lost response", request=request),
        httpx.Response(404, request=request, text="Route unavailable"),
        httpx.Response(
            404,
            request=request,
            json=missing_user,
        ),
    ]
    monkeypatch.setattr(auth.httpx, "delete", Mock(side_effect=responses))
    headers = {"Authorization": "Bearer test"}
    menu = {"name": "Dinner", "items": items, "visibility": "unlisted"}
    created = client.post("/api/menus", headers=headers, json=menu).json()
    link = "/api/shared/" + created["share_token"]

    # A gateway error does not establish whether the provider removed this user.
    for _ in range(2):
        assert client.delete("/api/me", headers=headers).status_code == 503
        assert client.get(link).status_code == 200
    assert client.delete("/api/me", headers=headers).status_code == 204
    sent = auth.httpx.delete.call_args.kwargs["headers"]
    assert sent["apikey"] == "sb_secret_test" and "Authorization" not in sent
    assert client.get(link).status_code == 404
    assert client.get("/api/me", headers=headers).status_code == 401
