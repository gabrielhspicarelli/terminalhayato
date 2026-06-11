from __future__ import annotations
import os
import httpx

BRAPI_BASE = "https://brapi.dev/api/quote"


async def fetch_quote(ticker: str) -> dict | None:
    token = os.environ.get("BRAPI_TOKEN", "")
    params = {"token": token} if token else {}
    url = f"{BRAPI_BASE}/{ticker}"
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()
    except Exception:
        return None

    results = data.get("results", [])
    if not results:
        return None

    r = results[0]
    return {
        "ticker": ticker,
        "name": r.get("shortName", ticker),
        "price": r.get("regularMarketPrice", 0),
        "change_pct": r.get("regularMarketChangePercent", 0),
        "change_abs": r.get("regularMarketChange", 0),
        "volume": r.get("regularMarketVolume", 0),
        "low": r.get("regularMarketDayLow", 0),
        "high": r.get("regularMarketDayHigh", 0),
        "market": "B3",
    }
