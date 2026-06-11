from __future__ import annotations
from fastapi import APIRouter
from pydantic import BaseModel
from . import service

router = APIRouter(prefix="/watchlist", tags=["watchlist"])


class AddTickerRequest(BaseModel):
    ticker: str


@router.get("")
def get_watchlist():
    return {"tickers": service.get_tickers()}


@router.post("", status_code=201)
def add_ticker(req: AddTickerRequest):
    ticker = req.ticker.upper().strip()
    service.add_ticker(ticker)
    return {"ticker": ticker}


@router.delete("/{ticker}")
def remove_ticker(ticker: str):
    service.remove_ticker(ticker.upper())
    return {"removed": ticker.upper()}
