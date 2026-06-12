from __future__ import annotations
import asyncio
import logging
import os
import re
from datetime import datetime, timezone

import httpx
import yfinance as yf

_logger = logging.getLogger(__name__)

_BRAPI_BASE = "https://brapi.dev/api/quote"

_BRAPI_PARAMS: dict[str, tuple[str, str]] = {
    "1M": ("1mo", "1d"),
    "3M": ("3mo", "1d"),
    "1A": ("1y", "1wk"),
}

_YF_PARAMS: dict[str, tuple[str, str]] = {
    "1D": ("1d", "5m"),
    "1M": ("1mo", "1d"),
    "3M": ("3mo", "1d"),
    "1A": ("1y", "1wk"),
}


def _is_b3(ticker: str) -> bool:
    return bool(re.match(r"^[A-Z]{4,6}\d{1,2}$", ticker))


async def _fetch_brapi(ticker: str, period: str) -> list[dict] | None:
    brapi_range, brapi_interval = _BRAPI_PARAMS[period]
    token = os.environ.get("BRAPI_TOKEN", "")
    params: dict[str, str] = {"range": brapi_range, "interval": brapi_interval}
    if token:
        params["token"] = token
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(f"{_BRAPI_BASE}/{ticker}", params=params)
            resp.raise_for_status()
            data = resp.json()
    except Exception:
        _logger.warning("brapi fetch failed for %s/%s", ticker, period, exc_info=True)
        return None

    results = data.get("results", [])
    if not results:
        return None
    historical = results[0].get("historicalDataPrice", [])
    if not historical:
        return None

    bars = []
    for h in historical:
        if not all(h.get(f) is not None for f in ("open", "high", "low", "close")):
            continue
        date_str = datetime.fromtimestamp(h["date"], tz=timezone.utc).strftime("%Y-%m-%d")
        bars.append({
            "time": date_str,
            "open": round(float(h["open"]), 2),
            "high": round(float(h["high"]), 2),
            "low": round(float(h["low"]), 2),
            "close": round(float(h["close"]), 2),
            "volume": int(h.get("volume") or 0),
        })
    return bars or None


def _fetch_yfinance(ticker: str, period: str) -> list[dict] | None:
    yf_period, yf_interval = _YF_PARAMS[period]
    yf_ticker = (ticker + ".SA") if _is_b3(ticker) else ticker
    try:
        df = yf.Ticker(yf_ticker).history(period=yf_period, interval=yf_interval)
    except Exception:
        _logger.warning("yfinance fetch failed for %s/%s", ticker, period, exc_info=True)
        return None

    if df.empty:
        return None

    bars = []
    for ts, row in df.iterrows():
        time_val: str | int = (
            int(ts.timestamp()) if yf_interval == "5m" else ts.strftime("%Y-%m-%d")
        )
        bars.append({
            "time": time_val,
            "open": round(float(row["Open"]), 2),
            "high": round(float(row["High"]), 2),
            "low": round(float(row["Low"]), 2),
            "close": round(float(row["Close"]), 2),
            "volume": int(row["Volume"]),
        })
    return bars or None


async def get_history(ticker: str, period: str) -> dict | None:
    if period not in _YF_PARAMS:
        return None
    bars: list[dict] | None = None

    if _is_b3(ticker) and period != "1D":
        bars = await _fetch_brapi(ticker, period)

    if bars is None:
        # yfinance uses sync requests internally; run in executor to avoid blocking the event loop
        loop = asyncio.get_running_loop()
        bars = await loop.run_in_executor(None, _fetch_yfinance, ticker, period)

    if not bars:
        return None

    return {"ticker": ticker, "period": period, "bars": bars}
