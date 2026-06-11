from __future__ import annotations
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def _mock_supabase(tickers: list[str]):
    mock_result = MagicMock()
    mock_result.data = [{"ticker": t} for t in tickers]
    mock_sb = MagicMock()
    mock_sb.table.return_value.select.return_value.execute.return_value = mock_result
    mock_sb.table.return_value.insert.return_value.execute.return_value = MagicMock()
    mock_sb.table.return_value.delete.return_value.eq.return_value.execute.return_value = MagicMock()
    return mock_sb


def test_get_watchlist_returns_tickers():
    with patch("app.watchlist.service.get_client", return_value=_mock_supabase(["PETR4", "VALE3"])):
        response = client.get("/watchlist")
    assert response.status_code == 200
    assert response.json() == {"tickers": ["PETR4", "VALE3"]}


def test_get_watchlist_returns_empty_list():
    with patch("app.watchlist.service.get_client", return_value=_mock_supabase([])):
        response = client.get("/watchlist")
    assert response.status_code == 200
    assert response.json() == {"tickers": []}


def test_add_ticker_returns_201():
    with patch("app.watchlist.service.get_client", return_value=_mock_supabase([])):
        response = client.post("/watchlist", json={"ticker": "aapl"})
    assert response.status_code == 201
    assert response.json()["ticker"] == "AAPL"


def test_add_ticker_normalizes_to_uppercase():
    with patch("app.watchlist.service.get_client", return_value=_mock_supabase([])):
        response = client.post("/watchlist", json={"ticker": "petr4"})
    assert response.json()["ticker"] == "PETR4"


def test_remove_ticker_returns_200():
    with patch("app.watchlist.service.get_client", return_value=_mock_supabase([])):
        response = client.delete("/watchlist/PETR4")
    assert response.status_code == 200
    assert response.json()["removed"] == "PETR4"
