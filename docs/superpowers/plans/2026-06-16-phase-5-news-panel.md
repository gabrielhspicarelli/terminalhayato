# Phase 5: Painel de Notícias — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preencher o painel NOTÍCIAS com manchetes financeiras via RSS (geral por padrão, filtrável pelo ativo selecionado), com uma seção de notícias também dentro do modal do gráfico.

**Architecture:** Backend ganha um módulo `news` (padrão de `history`/`macro`) que agrega feeds RSS com `feedparser`, normaliza, cacheia 5 min e filtra por termo; expõe `GET /news?q=`. No frontend, um serviço `fetchNews`, a reescrita do `NewsPanel`, uma seção de notícias no `ChartModal`, e o nome do ativo selecionado é propagado pela seleção (watchlist/macro) até o painel e o modal.

**Tech Stack:** Python/FastAPI, feedparser; React/TypeScript, Vitest.

---

## Ambiente

- Raiz do projeto: `/Users/gabrielhayatosuzukipicarelli/Terminal Hayato` (ou o worktree dedicado, se criado)
- Backend venv (caminho completo, não existe dentro de worktree): `/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/.venv/bin/python3` e `.../bin/pytest`, `.../bin/pip`
- pytest a partir de `backend/`; vitest e `npx tsc --noEmit` a partir de `frontend/`
- Baseline: backend 30 testes, frontend 42 testes

---

## Estrutura de Arquivos

**Backend (novos):** `app/news/__init__.py`, `app/news/service.py`, `app/news/router.py`, `tests/news/__init__.py`, `tests/news/test_news_service.py`, `tests/news/test_news_router.py`
**Backend (modificados):** `app/main.py` (registra router), `requirements.txt` (`feedparser`)
**Frontend (novos):** `types/news.ts`, `services/news.ts`, `services/news.test.ts`, `components/panels/NewsPanel.test.tsx`
**Frontend (modificados):** `components/panels/NewsPanel.tsx` (reescrito), `components/panels/ChartModal.tsx` (+ seção notícias), `components/panels/ChartModal.test.tsx` (mock news), `components/panels/WatchlistPanel.tsx` (assinatura `onTickerSelect`), `components/panels/MacroPanel.tsx` (assinatura `onIndexSelect`), `components/layout/TerminalLayout.tsx` (propaga `name`, liga NewsPanel), `components/panels/panels.test.tsx` + `components/panels/MacroPanel.test.tsx` (asserções de clique), `styles/theme.css` (CSS)

---

## Task 1: Backend — serviço de notícias (RSS)

**Files:**
- Create: `backend/app/news/__init__.py`
- Create: `backend/app/news/service.py`
- Create: `backend/tests/news/__init__.py`
- Create: `backend/tests/news/test_news_service.py`
- Modify: `backend/requirements.txt`

- [ ] **Step 1: Adicionar `feedparser` e instalar**

Adicione a linha `feedparser==6.0.11` ao final de `backend/requirements.txt`, depois instale no venv:

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pip install feedparser==6.0.11
```
Expected: `Successfully installed feedparser-6.0.11 ...`

- [ ] **Step 2: Criar os pacotes**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && mkdir -p app/news tests/news && touch app/news/__init__.py tests/news/__init__.py
```

- [ ] **Step 3: Escrever os testes (falhando) — `backend/tests/news/test_news_service.py`**

```python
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
```

- [ ] **Step 4: Rodar os testes — confirmar que falham**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/news/test_news_service.py -v
```
Expected: FAIL (módulo `app.news.service` não existe)

- [ ] **Step 5: Implementar `backend/app/news/service.py`**

```python
from __future__ import annotations
import asyncio
import logging
from datetime import datetime, timezone, timedelta

import feedparser

_logger = logging.getLogger(__name__)

# (rótulo da fonte, url do feed)
FEEDS: list[tuple[str, str]] = [
    ("InfoMoney", "https://www.infomoney.com.br/feed/"),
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
```

- [ ] **Step 6: Rodar os testes — confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/news/test_news_service.py -v
```
Expected: 4 PASSED

- [ ] **Step 7: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/news/__init__.py backend/app/news/service.py backend/tests/news/__init__.py backend/tests/news/test_news_service.py backend/requirements.txt
git commit -m "feat: add news RSS service (feedparser, 5min cache, filter)"
```

---

## Task 2: Backend — router de notícias + registro

**Files:**
- Create: `backend/app/news/router.py`
- Modify: `backend/app/main.py`
- Create: `backend/tests/news/test_news_router.py`

- [ ] **Step 1: Escrever os testes (falhando) — `backend/tests/news/test_news_router.py`**

```python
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

    async def fake_get_news(q=None):
        captured["q"] = q
        return {"items": [], "query": q}

    with patch("app.news.router.get_news", new=fake_get_news):
        resp = client.get("/news?q=Petrobras")
    assert resp.status_code == 200
    assert captured["q"] == "Petrobras"
    assert resp.json()["query"] == "Petrobras"
```

- [ ] **Step 2: Rodar — confirmar que falham**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/news/test_news_router.py -v
```
Expected: FAIL (rota `/news` não existe → 404)

- [ ] **Step 3: Criar `backend/app/news/router.py`**

```python
from __future__ import annotations
from fastapi import APIRouter

from app.news.service import get_news

router = APIRouter(prefix="/news", tags=["news"])


@router.get("")
async def news(q: str | None = None) -> dict:
    return await get_news(q)
```

- [ ] **Step 4: Registrar em `backend/app/main.py`**

Leia o arquivo. Adicione o import após `from app.macro.router import router as macro_router`:

```python
from app.news.router import router as news_router
```

E o include após `app.include_router(macro_router)`:

```python
app.include_router(news_router)
```

- [ ] **Step 5: Rodar — confirmar que passam + suíte completa**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/news/ -v && .venv/bin/pytest -q
```
Expected: 6 PASSED em `tests/news/`; suíte completa 36 passed (30 baseline + 4 service + 2 router)

- [ ] **Step 6: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/news/router.py backend/app/main.py backend/tests/news/test_news_router.py
git commit -m "feat: add GET /news endpoint"
```

---

## Task 3: Frontend — tipos e serviço de notícias (TDD)

**Files:**
- Create: `frontend/src/types/news.ts`
- Create: `frontend/src/services/news.ts`
- Create: `frontend/src/services/news.test.ts`

- [ ] **Step 1: Criar `frontend/src/types/news.ts`**

```typescript
export interface NewsItem {
  title: string
  link: string
  source: string
  published: string | null
}

export interface NewsResponse {
  items: NewsItem[]
  query: string | null
}
```

- [ ] **Step 2: Escrever os testes (falhando) — `frontend/src/services/news.test.ts`**

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchNews } from './news'
import type { NewsResponse } from '../types/news'

const mockResponse: NewsResponse = {
  items: [{ title: 'X', link: 'http://x', source: 'InfoMoney', published: null }],
  query: null,
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('fetchNews', () => {
  it('fetches the general feed when no query', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    }))
    const result = await fetchNews()
    expect(result).toEqual(mockResponse)
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/news'))
    expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining('?q='))
  })

  it('encodes the query when filtering', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ items: [], query: 'Petrobras SA' }),
    }))
    await fetchNews('Petrobras SA')
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/news?q=Petrobras%20SA'))
  })

  it('throws on non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(fetchNews()).rejects.toThrow('500')
  })
})
```

- [ ] **Step 3: Rodar — confirmar que falham**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/services/news.test.ts
```
Expected: FAIL (`./news` não existe)

- [ ] **Step 4: Criar `frontend/src/services/news.ts`**

```typescript
import type { NewsResponse } from '../types/news'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'

export async function fetchNews(q?: string): Promise<NewsResponse> {
  const url = q ? `${API_URL}/news?q=${encodeURIComponent(q)}` : `${API_URL}/news`
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Erro ao buscar notícias: ${res.status}`)
  }
  return res.json() as Promise<NewsResponse>
}
```

- [ ] **Step 5: Rodar — confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/services/news.test.ts
```
Expected: 3 PASSED

- [ ] **Step 6: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/types/news.ts frontend/src/services/news.ts frontend/src/services/news.test.ts
git commit -m "feat: add news types and fetchNews service (TDD)"
```

---

## Task 4: Frontend — CSS das notícias

**Files:**
- Modify: `frontend/src/styles/theme.css`

- [ ] **Step 1: Anexar ao final de `frontend/src/styles/theme.css`** (append; não altere regras existentes)

```css
/* ── News ─────────────────────────────────────────── */
.news-clear {
  margin-left: auto;
  background: none;
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  padding: 1px 8px;
  border-radius: 2px;
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
}

.news-clear:hover {
  color: var(--text-primary);
  border-color: var(--text-secondary);
}

.news-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.news-item {
  padding: 5px 2px;
  border-bottom: 1px solid var(--border-color);
}

.news-title {
  color: var(--text-primary);
  text-decoration: none;
  font-size: var(--font-size-sm);
  line-height: 1.3;
  display: block;
}

.news-title:hover {
  color: var(--accent-orange);
}

.news-meta {
  display: flex;
  gap: 8px;
  margin-top: 2px;
}

.news-source {
  color: var(--accent-orange);
  font-size: 10px;
}

.news-time {
  color: var(--text-secondary);
  font-size: 10px;
}

.news-error {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}

.news-error button {
  align-self: flex-start;
  background: none;
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  padding: 2px 10px;
  border-radius: 2px;
  cursor: pointer;
  font-family: var(--font-mono);
}

.news-error button:hover {
  color: var(--text-primary);
}

/* Seção de notícias dentro do modal do gráfico */
.chart-modal-news {
  border-top: 1px solid var(--border-color);
  padding: 6px 14px 10px;
  max-height: 160px;
  overflow-y: auto;
}

.chart-modal-news-header {
  color: var(--accent-orange);
  font-size: var(--font-size-sm);
  font-weight: bold;
  margin-bottom: 4px;
}

.chart-modal-news-empty {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}
```

- [ ] **Step 2: Rodar a suíte (nada deve quebrar)**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run
```
Expected: 45 passed (42 baseline + 3 news service)

- [ ] **Step 3: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/styles/theme.css
git commit -m "feat: add news CSS (list, meta, clear button, modal section)"
```

---

## Task 5: Frontend — propagar o nome do ativo na seleção

Threading do campo `name` pela seleção, sem ainda consumir (mantém tudo verde). Hoje `onTickerSelect`/`onIndexSelect` passam `(ticker, price, change)`; passam a incluir um 4º argumento `name`.

**Files:**
- Modify: `frontend/src/components/panels/WatchlistPanel.tsx`
- Modify: `frontend/src/components/panels/MacroPanel.tsx`
- Modify: `frontend/src/components/layout/TerminalLayout.tsx`
- Modify: `frontend/src/components/panels/panels.test.tsx`
- Modify: `frontend/src/components/panels/MacroPanel.test.tsx`

- [ ] **Step 1: WatchlistPanel — assinatura + chamada**

Em `frontend/src/components/panels/WatchlistPanel.tsx`, na interface de props, troque a linha do `onTickerSelect` por:

```tsx
  onTickerSelect?: (ticker: string, price: number, change: number, name: string) => void
```

E na linha do `<tr ... onClick=...>`, troque o handler por:

```tsx
                <tr key={t.ticker} onClick={() => onTickerSelect?.(t.ticker, t.price, t.change_pct, t.name)}>
```

- [ ] **Step 2: MacroPanel — assinatura + chamada**

Em `frontend/src/components/panels/MacroPanel.tsx`, na interface `MacroPanelProps`, troque a linha do `onIndexSelect` por:

```tsx
  onIndexSelect?: (ticker: string, price: number, change: number, name: string) => void
```

E no `onClick` da `macro-row`, troque por (passa o `entry.label` como nome):

```tsx
                  onClick={clickable && index
                    ? () => onIndexSelect?.(entry.key, index.price, index.change_pct, entry.label)
                    : undefined}
```

- [ ] **Step 3: TerminalLayout — `SelectedAsset` ganha `name`**

Em `frontend/src/components/layout/TerminalLayout.tsx`:

Troque a interface:

```tsx
interface SelectedAsset {
  ticker: string
  price: number
  change: number
  name: string
}
```

Troque o `onTickerSelect` passado à WatchlistPanel:

```tsx
          onTickerSelect={(ticker, price, change, name) =>
            setSelectedAsset({ ticker, price, change, name })
          }
```

Troque o `onIndexSelect` passado à MacroPanel:

```tsx
          onIndexSelect={(ticker, price, change, name) =>
            setSelectedAsset({ ticker, price, change, name })
          }
```

- [ ] **Step 4: Atualizar asserção em `frontend/src/components/panels/panels.test.tsx`**

No teste `calls onTickerSelect when a ticker row is clicked`, troque a asserção:

```tsx
    expect(onTickerSelect).toHaveBeenCalledWith('PETR4', 37.42, 1.24)
```
por:
```tsx
    expect(onTickerSelect).toHaveBeenCalledWith('PETR4', 37.42, 1.24, 'Petrobras')
```

(O `MOCK_TICKERS` já define `name: 'Petrobras'`.)

- [ ] **Step 5: Atualizar asserção em `frontend/src/components/panels/MacroPanel.test.tsx`**

No teste `calls onIndexSelect for an index but not for a rate`, troque:

```tsx
    expect(onIndexSelect).toHaveBeenCalledWith('^BVSP', 127430, 0.31)
```
por:
```tsx
    expect(onIndexSelect).toHaveBeenCalledWith('^BVSP', 127430, 0.31, 'IBOV')
```

- [ ] **Step 6: Type check + suíte**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx tsc --noEmit && npx vitest run
```
Expected: sem erros de tipo; 45 passed

- [ ] **Step 7: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/components/panels/WatchlistPanel.tsx frontend/src/components/panels/MacroPanel.tsx frontend/src/components/layout/TerminalLayout.tsx frontend/src/components/panels/panels.test.tsx frontend/src/components/panels/MacroPanel.test.tsx
git commit -m "feat: thread asset name through selection callbacks"
```

---

## Task 6: Frontend — reescrever NewsPanel e ligar ao layout

**Files:**
- Modify: `frontend/src/components/panels/NewsPanel.tsx`
- Create: `frontend/src/components/panels/NewsPanel.test.tsx`
- Modify: `frontend/src/components/layout/TerminalLayout.tsx`

- [ ] **Step 1: Escrever os testes (falhando) — `frontend/src/components/panels/NewsPanel.test.tsx`**

```tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NewsPanel } from './NewsPanel'

vi.mock('../../services/news', () => ({ fetchNews: vi.fn() }))
import { fetchNews } from '../../services/news'

const ITEMS = [
  { title: 'Petrobras anuncia dividendos', link: 'https://ex.com/1', source: 'InfoMoney', published: '2026-06-16T13:40:00Z' },
]

describe('NewsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fetchNews).mockResolvedValue({ items: ITEMS, query: null })
  })

  it('renders headlines from the service', async () => {
    render(<NewsPanel />)
    await waitFor(() => expect(screen.getByText('Petrobras anuncia dividendos')).toBeInTheDocument())
  })

  it('shows empty message when no items', async () => {
    vi.mocked(fetchNews).mockResolvedValue({ items: [], query: null })
    render(<NewsPanel />)
    await waitFor(() => expect(screen.getByText(/sem notícias disponíveis/i)).toBeInTheDocument())
  })

  it('shows clear-filter button and calls onClearFilter when filtered', async () => {
    const onClearFilter = vi.fn()
    vi.mocked(fetchNews).mockResolvedValue({ items: ITEMS, query: 'Petrobras' })
    render(<NewsPanel selectedName="Petrobras" onClearFilter={onClearFilter} />)
    const btn = await screen.findByText(/Mercado/)
    fireEvent.click(btn)
    expect(onClearFilter).toHaveBeenCalled()
  })

  it('opens each headline in a new tab', async () => {
    render(<NewsPanel />)
    const link = await screen.findByText('Petrobras anuncia dividendos')
    const anchor = link.closest('a')
    expect(anchor).toHaveAttribute('target', '_blank')
    expect(anchor?.getAttribute('rel')).toContain('noopener')
  })
})
```

- [ ] **Step 2: Rodar — confirmar que falham**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/components/panels/NewsPanel.test.tsx
```
Expected: FAIL (NewsPanel placeholder não busca nem aceita props)

- [ ] **Step 3: Reescrever `frontend/src/components/panels/NewsPanel.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { fetchNews } from '../../services/news'
import type { NewsItem } from '../../types/news'

interface NewsPanelProps {
  selectedName?: string | null
  onClearFilter?: () => void
}

function formatTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function NewsPanel({ selectedName, onClearFilter }: NewsPanelProps) {
  const [items, setItems] = useState<NewsItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)
    fetchNews(selectedName ?? undefined)
      .then(res => { if (!cancelled) setItems(res.items) })
      .catch(() => { if (!cancelled) setError(true) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [selectedName, retryKey])

  return (
    <div className="panel">
      <div className="panel-header">
        <span>NOTÍCIAS</span>
        {selectedName && (
          <button className="news-clear" onClick={onClearFilter}>✕ Mercado</button>
        )}
      </div>
      <div className="panel-body">
        {loading && <div className="panel-placeholder">carregando...</div>}
        {error && !loading && (
          <div className="news-error">
            <span>Erro ao carregar notícias.</span>
            <button onClick={() => setRetryKey(k => k + 1)}>Tentar novamente</button>
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className="panel-placeholder">
            {selectedName ? `sem notícias para ${selectedName}` : 'sem notícias disponíveis'}
          </div>
        )}
        {!loading && !error && items.length > 0 && (
          <ul className="news-list">
            {items.map((it, idx) => (
              <li key={`${it.link}-${idx}`} className="news-item">
                <a href={it.link} target="_blank" rel="noopener noreferrer" className="news-title">
                  {it.title}
                </a>
                <div className="news-meta">
                  <span className="news-source">{it.source}</span>
                  {formatTime(it.published) && <span className="news-time">{formatTime(it.published)}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Rodar — confirmar que os testes do NewsPanel passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/components/panels/NewsPanel.test.tsx
```
Expected: 4 PASSED

- [ ] **Step 5: Ligar no `frontend/src/components/layout/TerminalLayout.tsx`**

Troque a linha `<NewsPanel />` por:

```tsx
        <NewsPanel
          selectedName={selectedAsset?.name ?? null}
          onClearFilter={() => setSelectedAsset(null)}
        />
```

- [ ] **Step 6: Type check + suíte completa**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx tsc --noEmit && npx vitest run
```
Expected: sem erros; 49 passed (45 + 4 NewsPanel)

- [ ] **Step 7: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/components/panels/NewsPanel.tsx frontend/src/components/panels/NewsPanel.test.tsx frontend/src/components/layout/TerminalLayout.tsx
git commit -m "feat: news panel with general feed + asset filter"
```

---

## Task 7: Frontend — seção de notícias no modal do gráfico

**Files:**
- Modify: `frontend/src/components/panels/ChartModal.tsx`
- Modify: `frontend/src/components/panels/ChartModal.test.tsx`

- [ ] **Step 1: Mockar `services/news` em `frontend/src/components/panels/ChartModal.test.tsx`**

Após o bloco `vi.mock('../../services/history', ...)` existente, adicione:

```tsx
vi.mock('../../services/news', () => ({ fetchNews: vi.fn() }))
```

E logo após o import `import { fetchHistory } from '../../services/history'` (ou o import correspondente do serviço já presente no arquivo de teste), adicione:

```tsx
import { fetchNews } from '../../services/news'
```

No `beforeEach` existente (que já chama `vi.clearAllMocks()`), adicione a linha para dar um retorno padrão ao mock:

```tsx
    vi.mocked(fetchNews).mockResolvedValue({ items: [], query: null })
```

(Os 6 testes existentes continuam válidos — agora apenas com o serviço de notícias mockado para não disparar fetch real.)

- [ ] **Step 2: Rodar os testes existentes do ChartModal — devem continuar passando**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/components/panels/ChartModal.test.tsx
```
Expected: 6 PASSED (com o mock de news ativo)

- [ ] **Step 3: Adicionar notícias ao `frontend/src/components/panels/ChartModal.tsx`**

Atualize os imports do topo:

```tsx
import { fetchHistory } from '../../services/history'
import { fetchNews } from '../../services/news'
import type { OHLCVBar, Period } from '../../types/history'
import type { NewsItem } from '../../types/news'
```

Adicione `name` às props:

```tsx
interface Props {
  ticker: string | null
  price: number | null
  change: number | null
  name?: string | null
  onClose: () => void
}
```

Atualize a desestruturação da função:

```tsx
export function ChartModal({ ticker, price, change, name, onClose }: Props) {
```

Adicione o estado de notícias junto aos demais `useState` (após `const [retryKey, setRetryKey] = useState(0)`):

```tsx
  const [news, setNews] = useState<NewsItem[]>([])
```

Adicione este `useEffect` após o efeito que carrega o histórico (após o bloco que termina em `}, [ticker, period, retryKey])`):

```tsx
  // Notícias do ativo quando o modal abre
  useEffect(() => {
    if (!ticker) return
    let cancelled = false
    fetchNews(name ?? ticker)
      .then(res => { if (!cancelled) setNews(res.items.slice(0, 5)) })
      .catch(() => { if (!cancelled) setNews([]) })
    return () => { cancelled = true }
  }, [ticker, name])
```

Adicione a seção de notícias logo após o fechamento da `<div className="chart-modal-body">...</div>` e antes do fechamento da `<div className="chart-modal">`:

```tsx
        <div className="chart-modal-news">
          <div className="chart-modal-news-header">NOTÍCIAS</div>
          {news.length === 0 ? (
            <div className="chart-modal-news-empty">sem notícias para {name ?? ticker}</div>
          ) : (
            <ul className="news-list">
              {news.map((it, idx) => (
                <li key={`${it.link}-${idx}`} className="news-item">
                  <a href={it.link} target="_blank" rel="noopener noreferrer" className="news-title">
                    {it.title}
                  </a>
                  <div className="news-meta">
                    <span className="news-source">{it.source}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
```

- [ ] **Step 4: Passar `name` ao ChartModal em `frontend/src/components/layout/TerminalLayout.tsx`**

No `<ChartModal ...>`, adicione a prop `name` (após `change=...`):

```tsx
        name={selectedAsset?.name ?? null}
```

- [ ] **Step 5: Type check + suíte completa**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx tsc --noEmit && npx vitest run
```
Expected: sem erros; 49 passed (contagem mantida — ChartModal segue com 6 testes)

- [ ] **Step 6: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/components/panels/ChartModal.tsx frontend/src/components/panels/ChartModal.test.tsx frontend/src/components/layout/TerminalLayout.tsx
git commit -m "feat: add asset news section to chart modal"
```

---

## Verificação Final

- [ ] **Backend:** `cd backend && .venv/bin/pytest -q` → 36 passed
- [ ] **Frontend:** `cd frontend && npx vitest run` → 49 passed
- [ ] **Tipos:** `cd frontend && npx tsc --noEmit` → sem erros
- [ ] **Teste manual:** subir backend e frontend; confirmar painel NOTÍCIAS com manchetes (geral); clicar num ativo → abre gráfico (com seção de notícias) e, ao fechar, painel filtrado pelo ativo com botão "✕ Mercado"; clicar numa manchete abre em nova aba.
