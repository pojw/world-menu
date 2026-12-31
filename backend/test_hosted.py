import json
from unittest.mock import Mock

import pytest
from psycopg.conninfo import conninfo_to_dict

import hosted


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
        Mock(side_effect=["sb_publishable_example", "sb_secret_private", "p' a=ss%#"]),
    )
    hosted.configure()
    values = json.loads(private.read_text())
    assert conninfo_to_dict(values["DATABASE_URL"])["password"] == "p' a=ss%#"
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
        hosted.preflight()
    connect.assert_not_called()
    response.json.return_value = {"keys": [{"alg": "ES256"}]}
    from unittest.mock import MagicMock

    db = MagicMock()
    connect.return_value = db
    hosted.preflight()
    db.__enter__.return_value.execute.assert_called_once_with(
        "SELECT to_regnamespace('world_menu') IS NOT NULL"
    )
