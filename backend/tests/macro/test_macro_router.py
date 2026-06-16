from __future__ import annotations
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_rates_endpoint_success():
    fake = {"selic": 10.5, "cdi": 10.4, "ipca_12m": 4.23, "updated_at": "2026-06-16T00:00:00+00:00"}
    with patch("app.macro.router.get_rates", new=AsyncMock(return_value=fake)):
        resp = client.get("/macro/rates")
    assert resp.status_code == 200
    body = resp.json()
    assert body["selic"] == 10.5
    assert body["cdi"] == 10.4
    assert body["ipca_12m"] == 4.23


def test_rates_endpoint_nulls_when_source_down():
    fake = {"selic": None, "cdi": None, "ipca_12m": None, "updated_at": "2026-06-16T00:00:00+00:00"}
    with patch("app.macro.router.get_rates", new=AsyncMock(return_value=fake)):
        resp = client.get("/macro/rates")
    assert resp.status_code == 200
    assert resp.json()["selic"] is None
