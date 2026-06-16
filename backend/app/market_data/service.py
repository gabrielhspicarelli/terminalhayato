from __future__ import annotations
import asyncio
import re
from datetime import datetime, timezone, timedelta
from app.db import get_client
from app.market_data.sources.brapi import fetch_quote as brapi_fetch
from app.market_data.sources.yfinance_source import fetch_quote as yf_fetch

CACHE_TTL = timedelta(seconds=60)

# Símbolos macro de tempo real (índices, câmbio, cripto). Nenhum casa com
# _is_b3, então todos caem no yfinance via get_price().
MACRO_TICKERS: list[str] = [
    "^BVSP",     # Ibovespa
    "^GSPC",     # S&P 500
    "^IXIC",     # Nasdaq
    "BRL=X",     # Dólar/BRL
    "EURBRL=X",  # Euro/BRL
    "BTC-USD",   # Bitcoin
]


def _is_b3(ticker: str) -> bool:
    return bool(re.match(r'^[A-Z]{4}\d{1,2}$', ticker))


async def get_price(ticker: str) -> dict | None:
    client = get_client()

    result = client.table("price_cache").select("*").eq("ticker", ticker).execute()
    if result.data:
        row = result.data[0]
        try:
            cached_at = datetime.fromisoformat(row["cached_at"])
            if cached_at.tzinfo is None:
                cached_at = cached_at.replace(tzinfo=timezone.utc)
            if datetime.now(timezone.utc) - cached_at < CACHE_TTL:
                return row
        except (ValueError, KeyError):
            pass

    data: dict | None = None
    if _is_b3(ticker):
        data = await brapi_fetch(ticker)
    if data is None:
        loop = asyncio.get_running_loop()
        data = await loop.run_in_executor(None, yf_fetch, ticker)

    if data:
        # price_cache não tem coluna "name" — excluir antes do upsert
        cache_row = {k: v for k, v in data.items() if k != "name"}
        client.table("price_cache").upsert({
            **cache_row,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        }).execute()

    return data


async def fetch_all_prices() -> list[dict]:
    client = get_client()
    watchlist = client.table("watchlist").select("ticker").execute()
    tickers = [row["ticker"] for row in (watchlist.data or [])]

    results = []
    for ticker in tickers:
        data = await get_price(ticker)
        if data:
            results.append(data)
    return results


async def fetch_macro_prices() -> list[dict]:
    results = []
    for ticker in MACRO_TICKERS:
        data = await get_price(ticker)
        if data:
            results.append(data)
    return results
