from __future__ import annotations
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime, timezone, timedelta
from app.market_data.service import fetch_all_prices, get_price

FRESH_CACHE_ROW = {
    "ticker": "PETR4",
    "name": "PETROBRAS PN",
    "price": 37.42,
    "change_pct": 1.24,
    "change_abs": 0.46,
    "volume": 12340000,
    "low": 36.80,
    "high": 38.10,
    "market": "B3",
    "cached_at": datetime.now(timezone.utc).isoformat(),
}

STALE_CACHE_ROW = {
    **FRESH_CACHE_ROW,
    "cached_at": (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat(),
}

BRAPI_DATA = {
    "ticker": "PETR4", "name": "PETROBRAS PN", "price": 38.00,
    "change_pct": 2.0, "change_abs": 0.74, "volume": 13000000,
    "low": 37.0, "high": 38.50, "market": "B3",
}


def _mock_sb_with_cache(cache_rows: list, watchlist_rows: list | None = None):
    mock_sb = MagicMock()

    def table_side_effect(name: str):
        t = MagicMock()
        if name == "price_cache":
            t.select.return_value.eq.return_value.execute.return_value = MagicMock(data=cache_rows)
            t.upsert.return_value.execute.return_value = MagicMock()
        elif name == "watchlist":
            t.select.return_value.execute.return_value = MagicMock(data=watchlist_rows or [])
        return t

    mock_sb.table.side_effect = table_side_effect
    return mock_sb


@pytest.mark.asyncio
async def test_get_price_uses_fresh_cache():
    with patch("app.market_data.service.get_client", return_value=_mock_sb_with_cache([FRESH_CACHE_ROW])):
        with patch("app.market_data.service.brapi_fetch", new_callable=AsyncMock) as mock_brapi:
            result = await get_price("PETR4")

    assert result["price"] == 37.42
    mock_brapi.assert_not_called()


@pytest.mark.asyncio
async def test_get_price_fetches_when_cache_stale():
    with patch("app.market_data.service.get_client", return_value=_mock_sb_with_cache([STALE_CACHE_ROW])):
        with patch("app.market_data.service.brapi_fetch", new_callable=AsyncMock, return_value=BRAPI_DATA):
            result = await get_price("PETR4")

    assert result["price"] == 38.00


@pytest.mark.asyncio
async def test_fetch_all_prices_returns_list():
    watchlist = [{"ticker": "PETR4"}]
    with patch("app.market_data.service.get_client", return_value=_mock_sb_with_cache([FRESH_CACHE_ROW], watchlist)):
        result = await fetch_all_prices()

    assert len(result) == 1
    assert result[0]["ticker"] == "PETR4"


@pytest.mark.asyncio
async def test_fetch_all_prices_returns_empty_for_empty_watchlist():
    with patch("app.market_data.service.get_client", return_value=_mock_sb_with_cache([], [])):
        result = await fetch_all_prices()
    assert result == []
