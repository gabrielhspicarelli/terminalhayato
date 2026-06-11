from __future__ import annotations
from unittest.mock import MagicMock, patch
from app.market_data.sources.yfinance_source import fetch_quote


def _mock_ticker(last_price, prev_close, volume, day_low, day_high):
    fi = MagicMock()
    fi.last_price = last_price
    fi.previous_close = prev_close
    fi.last_volume = volume
    fi.day_low = day_low
    fi.day_high = day_high
    t = MagicMock()
    t.fast_info = fi
    return t


def test_fetch_quote_returns_ticker_data():
    mock_t = _mock_ticker(213.50, 211.74, 45200000, 211.10, 214.80)
    with patch("app.market_data.sources.yfinance_source.yf.Ticker", return_value=mock_t):
        result = fetch_quote("AAPL")

    assert result is not None
    assert result["ticker"] == "AAPL"
    assert result["price"] == 213.50
    assert result["market"] == "INTL"
    assert result["volume"] == 45200000
    assert result["low"] == 211.10
    assert result["high"] == 214.80


def test_fetch_quote_calculates_change():
    mock_t = _mock_ticker(213.50, 210.0, 1000, 210.0, 214.0)
    with patch("app.market_data.sources.yfinance_source.yf.Ticker", return_value=mock_t):
        result = fetch_quote("AAPL")

    assert result is not None
    assert round(result["change_abs"], 2) == 3.50
    assert round(result["change_pct"], 2) == round(3.50 / 210.0 * 100, 2)


def test_fetch_quote_returns_none_when_no_price():
    mock_t = _mock_ticker(None, None, None, None, None)
    with patch("app.market_data.sources.yfinance_source.yf.Ticker", return_value=mock_t):
        result = fetch_quote("INVALID")
    assert result is None


def test_fetch_quote_returns_none_on_exception():
    with patch("app.market_data.sources.yfinance_source.yf.Ticker", side_effect=Exception("network error")):
        result = fetch_quote("AAPL")
    assert result is None
