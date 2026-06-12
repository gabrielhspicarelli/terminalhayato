from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

_SAMPLE_BARS = [
    {"time": "2026-05-12", "open": 37.80, "high": 39.10, "low": 37.50, "close": 38.72, "volume": 48200000}
]


def test_history_b3_ticker():
    with patch("app.history.router.get_history", new=AsyncMock(return_value={
        "ticker": "PETR4", "period": "1M", "bars": _SAMPLE_BARS
    })):
        resp = client.get("/history/PETR4?period=1M")
    assert resp.status_code == 200
    data = resp.json()
    assert data["ticker"] == "PETR4"
    assert data["period"] == "1M"
    assert len(data["bars"]) == 1
    assert data["bars"][0]["close"] == 38.72


def test_history_international_ticker():
    with patch("app.history.router.get_history", new=AsyncMock(return_value={
        "ticker": "AAPL", "period": "1M", "bars": _SAMPLE_BARS
    })):
        resp = client.get("/history/AAPL?period=1M")
    assert resp.status_code == 200
    assert resp.json()["ticker"] == "AAPL"


def test_history_ticker_not_found():
    with patch("app.history.router.get_history", new=AsyncMock(return_value=None)):
        resp = client.get("/history/INVALID999?period=1M")
    assert resp.status_code == 404


def test_history_invalid_period():
    resp = client.get("/history/PETR4?period=5Y")
    assert resp.status_code == 400
