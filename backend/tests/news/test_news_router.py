from __future__ import annotations
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_news_general():
    fake = {"items": [{"title": "X", "link": "http://x", "source": "InfoMoney", "published": None}], "query": None}
    with patch("app.news.router.get_news", new=AsyncMock(return_value=fake)):
        resp = client.get("/news")
    assert resp.status_code == 200
    assert resp.json()["items"][0]["title"] == "X"
    assert resp.json()["query"] is None


def test_news_filtered_passes_q():
    captured = {}

    async def fake_get_news(q=None, ticker=None):
        captured["q"] = q
        captured["ticker"] = ticker
        return {"items": [], "query": q}

    with patch("app.news.router.get_news", new=fake_get_news):
        resp = client.get("/news?q=Petrobras")
    assert resp.status_code == 200
    assert captured["q"] == "Petrobras"
    assert resp.json()["query"] == "Petrobras"


def test_news_passes_ticker():
    captured = {}

    async def fake_get_news(q=None, ticker=None):
        captured["q"] = q
        captured["ticker"] = ticker
        return {"items": [], "query": ticker}

    with patch("app.news.router.get_news", new=fake_get_news):
        resp = client.get("/news?ticker=VALE3")
    assert resp.status_code == 200
    assert captured["ticker"] == "VALE3"
