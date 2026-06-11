from __future__ import annotations
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from app.market_data.sources.brapi import fetch_quote

MOCK_BRAPI_RESPONSE = {
    "results": [{
        "symbol": "PETR4",
        "shortName": "PETROBRAS PN N2",
        "regularMarketPrice": 37.42,
        "regularMarketChangePercent": 1.24,
        "regularMarketChange": 0.46,
        "regularMarketVolume": 12340000,
        "regularMarketDayLow": 36.80,
        "regularMarketDayHigh": 38.10,
    }]
}


def _mock_httpx_get(json_data: dict):
    mock_resp = MagicMock()
    mock_resp.json.return_value = json_data
    mock_resp.raise_for_status = MagicMock()
    mock_client = MagicMock()
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)
    mock_client.get = AsyncMock(return_value=mock_resp)
    return mock_client


@pytest.mark.asyncio
async def test_fetch_quote_returns_ticker_data():
    with patch("app.market_data.sources.brapi.httpx.AsyncClient", return_value=_mock_httpx_get(MOCK_BRAPI_RESPONSE)):
        result = await fetch_quote("PETR4")

    assert result is not None
    assert result["ticker"] == "PETR4"
    assert result["price"] == 37.42
    assert result["change_pct"] == 1.24
    assert result["change_abs"] == 0.46
    assert result["volume"] == 12340000
    assert result["low"] == 36.80
    assert result["high"] == 38.10
    assert result["market"] == "B3"


@pytest.mark.asyncio
async def test_fetch_quote_returns_none_on_empty_results():
    with patch("app.market_data.sources.brapi.httpx.AsyncClient", return_value=_mock_httpx_get({"results": []})):
        result = await fetch_quote("INVALID")
    assert result is None


@pytest.mark.asyncio
async def test_fetch_quote_returns_none_on_http_error():
    mock_client = MagicMock()
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)
    mock_client.get = AsyncMock(side_effect=Exception("connection error"))

    with patch("app.market_data.sources.brapi.httpx.AsyncClient", return_value=mock_client):
        result = await fetch_quote("PETR4")
    assert result is None
