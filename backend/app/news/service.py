from __future__ import annotations
import asyncio
import logging
from datetime import datetime, timezone, timedelta

import feedparser

_logger = logging.getLogger(__name__)

# (rótulo da fonte, url do feed)
FEEDS: list[tuple[str, str]] = [
    ("Money Times", "https://www.moneytimes.com.br/feed/"),
    ("Yahoo Finance", "https://finance.yahoo.com/news/rssindex"),
]

_CACHE_TTL = timedelta(minutes=5)
_MAX_ITEMS = 30
_cache: list[dict] | None = None
_cache_at: datetime | None = None


def _fetch_feed(source: str, url: str) -> list[dict]:
    # feedparser.parse é síncrono e faz I/O de rede; chamado via executor.
    items: list[dict] = []
    try:
        parsed = feedparser.parse(url)
        for entry in parsed.entries:
            pp = entry.get("published_parsed")
            published = (
                datetime(*pp[:6], tzinfo=timezone.utc).isoformat() if pp else None
            )
            items.append({
                "title": entry.get("title", ""),
                "link": entry.get("link", ""),
                "source": source,
                "published": published,
            })
    except Exception:
        _logger.warning("RSS fetch falhou para %s", source, exc_info=True)
    return items


async def _fetch_all() -> list[dict]:
    loop = asyncio.get_running_loop()
    all_items: list[dict] = []
    for source, url in FEEDS:
        items = await loop.run_in_executor(None, _fetch_feed, source, url)
        all_items.extend(items)
    # mais recentes primeiro; itens sem data ao fim
    all_items.sort(key=lambda i: i["published"] or "", reverse=True)
    return all_items[:_MAX_ITEMS]


async def get_news(q: str | None = None) -> dict:
    global _cache, _cache_at
    now = datetime.now(timezone.utc)

    if _cache is not None and _cache_at is not None and now - _cache_at < _CACHE_TTL:
        items = _cache
    else:
        fetched = await _fetch_all()
        if fetched:
            _cache = fetched
            _cache_at = now
            items = fetched
        elif _cache is not None:
            items = _cache  # fetch falhou mas há cache: serve o cache
        else:
            items = []

    if q:
        ql = q.lower()
        filtered = [i for i in items if ql in i["title"].lower()][:_MAX_ITEMS]
        return {"items": filtered, "query": q}
    return {"items": items, "query": None}
