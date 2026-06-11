from __future__ import annotations
import yfinance as yf


def fetch_quote(ticker: str) -> dict | None:
    try:
        t = yf.Ticker(ticker)
        fi = t.fast_info
        if fi.last_price is None:
            return None

        prev = fi.previous_close or fi.last_price
        change_abs = fi.last_price - prev
        change_pct = (change_abs / prev * 100) if prev else 0.0

        return {
            "ticker": ticker,
            "name": ticker,
            "price": round(fi.last_price, 2),
            "change_pct": round(change_pct, 2),
            "change_abs": round(change_abs, 2),
            "volume": int(fi.last_volume or 0),
            "low": round(fi.day_low or fi.last_price, 2),
            "high": round(fi.day_high or fi.last_price, 2),
            "market": "INTL",
        }
    except Exception:
        return None
