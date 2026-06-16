from __future__ import annotations
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

_SAMPLE_MACRO = [{
    "ticker": "^BVSP", "name": "^BVSP", "price": 127430.0,
    "change_pct": 0.31, "change_abs": 394.2, "volume": 0,
    "low": 126800.0, "high": 127900.0, "market": "INTL",
}]


def test_ws_initial_message_includes_macro():
    with patch("app.market_data.router.fetch_all_prices", new=AsyncMock(return_value=[])), \
         patch("app.market_data.router.fetch_macro_prices", new=AsyncMock(return_value=_SAMPLE_MACRO)):
        with client.websocket_connect("/ws/market") as ws:
            msg = ws.receive_json()
    assert "tickers" in msg
    assert "macro" in msg
    assert msg["macro"][0]["ticker"] == "^BVSP"
    assert msg["macro"][0]["price"] == 127430.0
