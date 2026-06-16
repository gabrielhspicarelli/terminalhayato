from __future__ import annotations
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from app.main import app

MOCK_PRICES = [
    {"ticker": "PETR4", "name": "PETROBRAS", "price": 37.42, "change_pct": 1.24,
     "change_abs": 0.46, "volume": 12340000, "low": 36.80, "high": 38.10, "market": "B3"}
]


def test_websocket_sends_market_update_on_connect():
    with patch("app.market_data.router.fetch_all_prices", new_callable=AsyncMock, return_value=MOCK_PRICES), \
         patch("app.market_data.router.fetch_macro_prices", new_callable=AsyncMock, return_value=[]):
        with TestClient(app) as client:
            with client.websocket_connect("/ws/market") as ws:
                data = ws.receive_json()

    assert "tickers" in data
    assert "updated_at" in data
    assert data["tickers"][0]["ticker"] == "PETR4"


def test_websocket_sends_empty_tickers_when_watchlist_empty():
    with patch("app.market_data.router.fetch_all_prices", new_callable=AsyncMock, return_value=[]), \
         patch("app.market_data.router.fetch_macro_prices", new_callable=AsyncMock, return_value=[]):
        with TestClient(app) as client:
            with client.websocket_connect("/ws/market") as ws:
                data = ws.receive_json()

    assert data["tickers"] == []
