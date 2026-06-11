from __future__ import annotations
from app.db import get_client


def get_tickers() -> list[str]:
    result = get_client().table("watchlist").select("ticker").execute()
    return [row["ticker"] for row in result.data]


def add_ticker(ticker: str) -> None:
    get_client().table("watchlist").insert({"ticker": ticker}).execute()


def remove_ticker(ticker: str) -> None:
    get_client().table("watchlist").delete().eq("ticker", ticker).execute()
