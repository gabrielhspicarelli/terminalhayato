from __future__ import annotations
import types
from unittest.mock import MagicMock, patch

import pytest

import app.news.service as news_service


def _reset_cache():
    news_service._cache = None
    news_service._cache_at = None


def _fake_parsed(entries):
    # imita o retorno de feedparser.parse: objeto com .entries
    return types.SimpleNamespace(entries=entries)


_E1 = {"title": "Petrobras anuncia dividendos", "link": "http://a", "published_parsed": (2026, 6, 16, 13, 0, 0, 0, 0, 0)}
_E2 = {"title": "Vale recua na bolsa", "link": "http://b", "published_parsed": (2026, 6, 16, 12, 0, 0, 0, 0, 0)}


@pytest.mark.asyncio
async def test_parse_returns_normalized_items():
    _reset_cache()
    with patch("app.news.service.feedparser.parse", return_value=_fake_parsed([_E1, _E2])):
        result = await news_service.get_news()
    assert result["query"] is None
    assert len(result["items"]) >= 2
    item = result["items"][0]
    assert set(item.keys()) == {"title", "link", "source", "published"}
    titles = [i["title"] for i in result["items"]]
    assert "Petrobras anuncia dividendos" in titles


@pytest.mark.asyncio
async def test_filter_by_query():
    _reset_cache()
    with patch("app.news.service.feedparser.parse", return_value=_fake_parsed([_E1, _E2])):
        result = await news_service.get_news("petrobras")
    assert result["query"] == "petrobras"
    assert len(result["items"]) >= 1
    assert all("petrobras" in i["title"].lower() for i in result["items"])


@pytest.mark.asyncio
async def test_cache_not_refetched():
    _reset_cache()
    mock = MagicMock(return_value=_fake_parsed([_E1]))
    with patch("app.news.service.feedparser.parse", new=mock):
        await news_service.get_news()
        await news_service.get_news()
    # 2 feeds buscados só na primeira chamada (segunda usa cache)
    assert mock.call_count == 2


@pytest.mark.asyncio
async def test_all_feeds_down_returns_empty():
    _reset_cache()
    with patch("app.news.service.feedparser.parse", side_effect=Exception("boom")):
        result = await news_service.get_news()
    assert result == {"items": [], "query": None}


@pytest.mark.asyncio
async def test_ticker_fallback_when_rss_has_no_match():
    # RSS tem itens, mas nenhum casa "VALE" → cai no yfinance por ticker
    _reset_cache()
    ticker_items = [{"title": "VALE news", "link": "http://v", "source": "Zacks", "published": None}]
    with patch("app.news.service.feedparser.parse", return_value=_fake_parsed([_E1])), \
         patch("app.news.service._fetch_ticker_news", return_value=ticker_items) as tn:
        result = await news_service.get_news("VALE3", "VALE3")
    tn.assert_called_once_with("VALE3")
    assert result["items"] == ticker_items
    assert result["query"] == "VALE3"


@pytest.mark.asyncio
async def test_ticker_fallback_skipped_when_rss_matches():
    # RSS casa "petrobras" → NÃO chama o yfinance
    _reset_cache()
    with patch("app.news.service.feedparser.parse", return_value=_fake_parsed([_E1])), \
         patch("app.news.service._fetch_ticker_news") as tn:
        result = await news_service.get_news("petrobras", "PETR4")
    tn.assert_not_called()
    assert all("petrobras" in i["title"].lower() for i in result["items"])


def test_fetch_ticker_news_normalizes_b3_symbol():
    # B3 ganha sufixo .SA; estrutura aninhada do yfinance v1.x é normalizada
    fake_news = [{
        "content": {
            "title": "Petrobras Signs Contract",
            "pubDate": "2026-06-16T14:23:00Z",
            "provider": {"displayName": "Zacks"},
            "canonicalUrl": {"url": "https://finance.yahoo.com/x"},
        }
    }]
    mock_ticker = MagicMock()
    mock_ticker.news = fake_news
    with patch("app.news.service.yf.Ticker", return_value=mock_ticker) as yft:
        items = news_service._fetch_ticker_news("PETR4")
    yft.assert_called_once_with("PETR4.SA")
    assert items == [{
        "title": "Petrobras Signs Contract",
        "link": "https://finance.yahoo.com/x",
        "source": "Zacks",
        "published": "2026-06-16T14:23:00Z",
    }]
