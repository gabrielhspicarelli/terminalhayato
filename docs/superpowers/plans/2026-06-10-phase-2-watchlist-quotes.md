# Phase 2: Watchlist + Cotações em Tempo Real — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** WatchlistPanel funcional com cotações em tempo real via WebSocket, adição/remoção de tickers persistida no Supabase, dados de B3 (brapi.dev) e mercado internacional (yfinance).

**Architecture:** O backend expõe endpoints REST para CRUD da watchlist e um WebSocket que faz broadcast de preços a cada 15 segundos. O backend é o único que fala com Supabase e APIs externas. O frontend tem um hook `useMarketSocket` que consome o WebSocket e um serviço `watchlist.ts` que chama o REST.

**Tech Stack:** FastAPI + supabase-py 2.4.0 + python-dotenv + yfinance + httpx (backend); React 19 + TypeScript 6 + Vitest (frontend); Supabase (PostgreSQL hospedado)

---

## Mapa de Arquivos

```
backend/
├── app/
│   ├── db.py                          # cliente Supabase singleton
│   ├── main.py                        # MODIFICAR: lifespan + novos routers
│   ├── market_data/
│   │   ├── __init__.py
│   │   ├── router.py                  # WebSocket /ws/market + ConnectionManager
│   │   ├── service.py                 # fetch_all_prices() + cache TTL
│   │   └── sources/
│   │       ├── __init__.py
│   │       ├── brapi.py               # fetch B3 via brapi.dev
│   │       └── yfinance_source.py     # fetch internacional via yfinance lib
│   └── watchlist/
│       ├── __init__.py
│       ├── router.py                  # GET/POST/DELETE /watchlist
│       └── service.py                 # CRUD Supabase (sync)
├── tests/
│   ├── market_data/
│   │   ├── __init__.py
│   │   ├── test_brapi.py
│   │   ├── test_yfinance_source.py
│   │   ├── test_market_service.py
│   │   └── test_websocket.py
│   └── watchlist/
│       ├── __init__.py
│       └── test_watchlist_router.py
└── requirements.txt                   # MODIFICAR: adicionar supabase + python-dotenv + yfinance

frontend/
├── src/
│   ├── services/
│   │   └── watchlist.ts               # add/remove/get tickers via backend REST
│   ├── hooks/
│   │   └── useMarketSocket.ts         # WebSocket hook com reconexão automática
│   ├── components/panels/
│   │   └── WatchlistPanel.tsx         # SUBSTITUIR: tabela real com preços
│   └── styles/
│       └── theme.css                  # MODIFICAR: adicionar classes da tabela
```

---

## Task 1: Supabase — criar projeto, tabelas e variáveis de ambiente

**Files:**
- Create: `backend/.env`
- Create: `frontend/.env.local`
- Modify: `backend/requirements.txt`

> **Nota:** Esta tarefa inclui passos manuais no supabase.com antes de criar os arquivos.

- [ ] **Step 1: Criar projeto Supabase**

Acesse [supabase.com](https://supabase.com), crie uma conta gratuita e um novo projeto. Anote:
- Project URL (ex: `https://abcdefgh.supabase.co`)
- `anon` / public key (em Project Settings → API)
- `service_role` key (em Project Settings → API — **nunca expor no frontend**)

- [ ] **Step 2: Criar as tabelas no Supabase**

No painel do Supabase, vá em **SQL Editor** e execute:

```sql
CREATE TABLE watchlist (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  ticker text NOT NULL UNIQUE,
  name text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE price_cache (
  ticker text PRIMARY KEY,
  price numeric,
  change_pct numeric,
  change_abs numeric,
  volume bigint,
  low numeric,
  high numeric,
  market text,
  cached_at timestamptz DEFAULT now()
);
```

- [ ] **Step 3: Criar `backend/.env`**

```
SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_SERVICE_KEY=eyJ...sua-service-role-key...
BRAPI_TOKEN=
```

(BRAPI_TOKEN pode ficar vazio — brapi.dev funciona sem token com limite menor)

- [ ] **Step 4: Criar `frontend/.env.local`**

```
VITE_API_URL=http://localhost:8000
```

- [ ] **Step 5: Atualizar `backend/requirements.txt`**

Substituir o conteúdo de `backend/requirements.txt`:

```
fastapi==0.111.0
uvicorn[standard]==0.29.0
httpx==0.27.0
pytest==8.2.0
pytest-asyncio==0.23.6
supabase==2.4.0
python-dotenv==1.0.1
yfinance==0.2.38
```

- [ ] **Step 6: Instalar novas dependências**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pip install -r requirements.txt
```

Expected: instalação sem erros.

- [ ] **Step 7: Verificar que os testes existentes continuam passando**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/ -v
```

Expected: `2 passed` (testes do health endpoint).

- [ ] **Step 8: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/requirements.txt frontend/.env.local
git commit -m "chore: add supabase + dotenv + yfinance dependencies"
```

(Não commitar `backend/.env` — já está no .gitignore)

---

## Task 2: Cliente Supabase singleton (db.py)

**Files:**
- Create: `backend/app/db.py`

- [ ] **Step 1: Criar `backend/app/db.py`**

```python
from __future__ import annotations
import os
from supabase import create_client, Client

_client: Client | None = None


def get_client() -> Client:
    global _client
    if _client is None:
        url = os.environ["SUPABASE_URL"]
        key = os.environ["SUPABASE_SERVICE_KEY"]
        _client = create_client(url, key)
    return _client
```

- [ ] **Step 2: Atualizar `backend/app/main.py` para carregar o .env**

Substituir `backend/app/main.py`:

```python
from __future__ import annotations
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI


app = FastAPI(title="Terminal Hayato API")


@app.get("/health")
def health():
    return {"status": "ok"}
```

(O `load_dotenv()` deve vir antes de qualquer import que use variáveis de ambiente)

- [ ] **Step 3: Verificar que os testes do health ainda passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/test_health.py -v
```

Expected: `2 passed`.

- [ ] **Step 4: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/db.py backend/app/main.py
git commit -m "feat: add Supabase client singleton and load .env"
```

---

## Task 3: Módulo watchlist — backend (TDD)

**Files:**
- Create: `backend/app/watchlist/__init__.py`
- Create: `backend/app/watchlist/service.py`
- Create: `backend/app/watchlist/router.py`
- Create: `backend/tests/watchlist/__init__.py`
- Create: `backend/tests/watchlist/test_watchlist_router.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Criar pastas e `__init__.py`**

```bash
mkdir -p "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/app/watchlist"
mkdir -p "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/tests/watchlist"
touch "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/app/watchlist/__init__.py"
touch "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/tests/watchlist/__init__.py"
```

- [ ] **Step 2: Escrever os testes que vão falhar**

Criar `backend/tests/watchlist/test_watchlist_router.py`:

```python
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
```

- [ ] **Step 3: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/watchlist/ -v
```

Expected: `ERROR` — `Cannot import name 'router' from app.watchlist` ou similar.

- [ ] **Step 4: Criar `backend/app/watchlist/service.py`**

```python
from __future__ import annotations
from app.db import get_client


def get_tickers() -> list[str]:
    result = get_client().table("watchlist").select("ticker").execute()
    return [row["ticker"] for row in result.data]


def add_ticker(ticker: str) -> None:
    get_client().table("watchlist").insert({"ticker": ticker}).execute()


def remove_ticker(ticker: str) -> None:
    get_client().table("watchlist").delete().eq("ticker", ticker).execute()
```

- [ ] **Step 5: Criar `backend/app/watchlist/router.py`**

```python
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
```

- [ ] **Step 6: Registrar o router em `backend/app/main.py`**

Substituir `backend/app/main.py`:

```python
from __future__ import annotations
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from app.watchlist.router import router as watchlist_router

app = FastAPI(title="Terminal Hayato API")
app.include_router(watchlist_router)


@app.get("/health")
def health():
    return {"status": "ok"}
```

- [ ] **Step 7: Rodar todos os testes**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/ -v
```

Expected: `7 passed` (2 health + 5 watchlist).

- [ ] **Step 8: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/watchlist/ backend/tests/watchlist/ backend/app/main.py
git commit -m "feat: add watchlist CRUD endpoints"
```

---

## Task 4: Fonte brapi.dev para ações B3 (TDD)

**Files:**
- Create: `backend/app/market_data/__init__.py`
- Create: `backend/app/market_data/sources/__init__.py`
- Create: `backend/app/market_data/sources/brapi.py`
- Create: `backend/tests/market_data/__init__.py`
- Create: `backend/tests/market_data/test_brapi.py`

- [ ] **Step 1: Criar estrutura de pastas**

```bash
mkdir -p "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/app/market_data/sources"
mkdir -p "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/tests/market_data"
touch "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/app/market_data/__init__.py"
touch "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/app/market_data/sources/__init__.py"
touch "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/tests/market_data/__init__.py"
```

- [ ] **Step 2: Escrever os testes que vão falhar**

Criar `backend/tests/market_data/test_brapi.py`:

```python
from __future__ import annotations
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from app.market_data.sources.brapi import fetch_quote

MOCK_BRAPI_RESPONSE = {
    "results": [{
        "symbol": "PETR4",
        "shortName": "PETROBRAS PN N2",
        "regularMarketPrice": 37.42,
        "regularMarketChangePercent": 1.24,
        "regularMarketChange": 0.46,
        "regularMarketVolume": 12340000,
        "regularMarketDayLow": 36.80,
        "regularMarketDayHigh": 38.10,
    }]
}


def _mock_httpx_get(json_data: dict):
    mock_resp = MagicMock()
    mock_resp.json.return_value = json_data
    mock_resp.raise_for_status = MagicMock()
    mock_client = MagicMock()
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)
    mock_client.get = AsyncMock(return_value=mock_resp)
    return mock_client


@pytest.mark.asyncio
async def test_fetch_quote_returns_ticker_data():
    with patch("app.market_data.sources.brapi.httpx.AsyncClient", return_value=_mock_httpx_get(MOCK_BRAPI_RESPONSE)):
        result = await fetch_quote("PETR4")

    assert result is not None
    assert result["ticker"] == "PETR4"
    assert result["price"] == 37.42
    assert result["change_pct"] == 1.24
    assert result["change_abs"] == 0.46
    assert result["volume"] == 12340000
    assert result["low"] == 36.80
    assert result["high"] == 38.10
    assert result["market"] == "B3"


@pytest.mark.asyncio
async def test_fetch_quote_returns_none_on_empty_results():
    with patch("app.market_data.sources.brapi.httpx.AsyncClient", return_value=_mock_httpx_get({"results": []})):
        result = await fetch_quote("INVALID")
    assert result is None


@pytest.mark.asyncio
async def test_fetch_quote_returns_none_on_http_error():
    mock_client = MagicMock()
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)
    mock_client.get = AsyncMock(side_effect=Exception("connection error"))

    with patch("app.market_data.sources.brapi.httpx.AsyncClient", return_value=mock_client):
        result = await fetch_quote("PETR4")
    assert result is None
```

- [ ] **Step 3: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/market_data/test_brapi.py -v
```

Expected: `ERROR` — `Cannot import name 'fetch_quote' from app.market_data.sources.brapi`.

- [ ] **Step 4: Criar `backend/app/market_data/sources/brapi.py`**

```python
from __future__ import annotations
import os
import httpx

BRAPI_BASE = "https://brapi.dev/api/quote"


async def fetch_quote(ticker: str) -> dict | None:
    token = os.environ.get("BRAPI_TOKEN", "")
    params = {"token": token} if token else {}
    url = f"{BRAPI_BASE}/{ticker}"
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()
    except Exception:
        return None

    results = data.get("results", [])
    if not results:
        return None

    r = results[0]
    return {
        "ticker": ticker,
        "name": r.get("shortName", ticker),
        "price": r.get("regularMarketPrice", 0),
        "change_pct": r.get("regularMarketChangePercent", 0),
        "change_abs": r.get("regularMarketChange", 0),
        "volume": r.get("regularMarketVolume", 0),
        "low": r.get("regularMarketDayLow", 0),
        "high": r.get("regularMarketDayHigh", 0),
        "market": "B3",
    }
```

- [ ] **Step 5: Rodar testes para confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/market_data/test_brapi.py -v
```

Expected: `3 passed`.

- [ ] **Step 6: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/market_data/ backend/tests/market_data/
git commit -m "feat: add brapi.dev source for B3 quotes"
```

---

## Task 5: Fonte yfinance para ações internacionais (TDD)

**Files:**
- Create: `backend/app/market_data/sources/yfinance_source.py`
- Create: `backend/tests/market_data/test_yfinance_source.py`

- [ ] **Step 1: Escrever os testes que vão falhar**

Criar `backend/tests/market_data/test_yfinance_source.py`:

```python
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
```

- [ ] **Step 2: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/market_data/test_yfinance_source.py -v
```

Expected: `ERROR` — `Cannot import name 'fetch_quote'`.

- [ ] **Step 3: Criar `backend/app/market_data/sources/yfinance_source.py`**

```python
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
```

- [ ] **Step 4: Rodar testes para confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/market_data/test_yfinance_source.py -v
```

Expected: `4 passed`.

- [ ] **Step 5: Rodar todos os testes do backend**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/ -v
```

Expected: `14 passed` (2 health + 5 watchlist + 3 brapi + 4 yfinance).

- [ ] **Step 6: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/market_data/sources/yfinance_source.py backend/tests/market_data/test_yfinance_source.py
git commit -m "feat: add yfinance source for international quotes"
```

---

## Task 6: Market data service — cache + fetch_all_prices (TDD)

**Files:**
- Create: `backend/app/market_data/service.py`
- Create: `backend/tests/market_data/test_market_service.py`

- [ ] **Step 1: Escrever os testes que vão falhar**

Criar `backend/tests/market_data/test_market_service.py`:

```python
from __future__ import annotations
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime, timezone, timedelta
from app.market_data.service import fetch_all_prices, get_price

FRESH_CACHE_ROW = {
    "ticker": "PETR4",
    "name": "PETROBRAS PN",
    "price": 37.42,
    "change_pct": 1.24,
    "change_abs": 0.46,
    "volume": 12340000,
    "low": 36.80,
    "high": 38.10,
    "market": "B3",
    "cached_at": datetime.now(timezone.utc).isoformat(),
}

STALE_CACHE_ROW = {
    **FRESH_CACHE_ROW,
    "cached_at": (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat(),
}

BRAPI_DATA = {
    "ticker": "PETR4", "name": "PETROBRAS PN", "price": 38.00,
    "change_pct": 2.0, "change_abs": 0.74, "volume": 13000000,
    "low": 37.0, "high": 38.50, "market": "B3",
}


def _mock_sb_with_cache(cache_rows: list, watchlist_rows: list | None = None):
    mock_sb = MagicMock()

    def table_side_effect(name: str):
        t = MagicMock()
        if name == "price_cache":
            t.select.return_value.eq.return_value.execute.return_value = MagicMock(data=cache_rows)
            t.upsert.return_value.execute.return_value = MagicMock()
        elif name == "watchlist":
            t.select.return_value.execute.return_value = MagicMock(data=watchlist_rows or [])
        return t

    mock_sb.table.side_effect = table_side_effect
    return mock_sb


@pytest.mark.asyncio
async def test_get_price_uses_fresh_cache():
    with patch("app.market_data.service.get_client", return_value=_mock_sb_with_cache([FRESH_CACHE_ROW])):
        with patch("app.market_data.service.brapi_fetch", new_callable=AsyncMock) as mock_brapi:
            result = await get_price("PETR4")

    assert result["price"] == 37.42
    mock_brapi.assert_not_called()


@pytest.mark.asyncio
async def test_get_price_fetches_when_cache_stale():
    with patch("app.market_data.service.get_client", return_value=_mock_sb_with_cache([STALE_CACHE_ROW])):
        with patch("app.market_data.service.brapi_fetch", new_callable=AsyncMock, return_value=BRAPI_DATA):
            result = await get_price("PETR4")

    assert result["price"] == 38.00


@pytest.mark.asyncio
async def test_fetch_all_prices_returns_list():
    watchlist = [{"ticker": "PETR4"}]
    with patch("app.market_data.service.get_client", return_value=_mock_sb_with_cache([FRESH_CACHE_ROW], watchlist)):
        result = await fetch_all_prices()

    assert len(result) == 1
    assert result[0]["ticker"] == "PETR4"


@pytest.mark.asyncio
async def test_fetch_all_prices_returns_empty_for_empty_watchlist():
    with patch("app.market_data.service.get_client", return_value=_mock_sb_with_cache([], [])):
        result = await fetch_all_prices()
    assert result == []
```

- [ ] **Step 2: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/market_data/test_market_service.py -v
```

Expected: `ERROR` — `Cannot import name 'fetch_all_prices'`.

- [ ] **Step 3: Criar `backend/app/market_data/service.py`**

```python
from __future__ import annotations
import asyncio
import re
from datetime import datetime, timezone, timedelta
from app.db import get_client
from app.market_data.sources.brapi import fetch_quote as brapi_fetch
from app.market_data.sources.yfinance_source import fetch_quote as yf_fetch

CACHE_TTL = timedelta(seconds=60)


def _is_b3(ticker: str) -> bool:
    return bool(re.match(r'^[A-Z]{4}\d{1,2}$', ticker))


async def get_price(ticker: str) -> dict | None:
    client = get_client()

    result = client.table("price_cache").select("*").eq("ticker", ticker).execute()
    if result.data:
        row = result.data[0]
        cached_at = datetime.fromisoformat(row["cached_at"])
        if cached_at.tzinfo is None:
            cached_at = cached_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) - cached_at < CACHE_TTL:
            return row

    data: dict | None = None
    if _is_b3(ticker):
        data = await brapi_fetch(ticker)
    if data is None:
        loop = asyncio.get_event_loop()
        data = await loop.run_in_executor(None, yf_fetch, ticker)

    if data:
        client.table("price_cache").upsert({
            **data,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        }).execute()

    return data


async def fetch_all_prices() -> list[dict]:
    client = get_client()
    watchlist = client.table("watchlist").select("ticker").execute()
    tickers = [row["ticker"] for row in watchlist.data]

    results = []
    for ticker in tickers:
        data = await get_price(ticker)
        if data:
            results.append(data)
    return results
```

- [ ] **Step 4: Rodar testes para confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/market_data/test_market_service.py -v
```

Expected: `4 passed`.

- [ ] **Step 5: Rodar todos os testes**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/ -v
```

Expected: `18 passed`.

- [ ] **Step 6: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/market_data/service.py backend/tests/market_data/test_market_service.py
git commit -m "feat: add market data service with cache logic"
```

---

## Task 7: WebSocket router + lifespan no main.py (TDD)

**Files:**
- Create: `backend/app/market_data/router.py`
- Create: `backend/tests/market_data/test_websocket.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escrever o teste que vai falhar**

Criar `backend/tests/market_data/test_websocket.py`:

```python
from __future__ import annotations
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from app.main import app

MOCK_PRICES = [
    {"ticker": "PETR4", "name": "PETROBRAS", "price": 37.42, "change_pct": 1.24,
     "change_abs": 0.46, "volume": 12340000, "low": 36.80, "high": 38.10, "market": "B3"}
]


def test_websocket_sends_market_update_on_connect():
    with patch("app.market_data.router.fetch_all_prices", new_callable=AsyncMock, return_value=MOCK_PRICES):
        with TestClient(app) as client:
            with client.websocket_connect("/ws/market") as ws:
                data = ws.receive_json()

    assert "tickers" in data
    assert "updated_at" in data
    assert data["tickers"][0]["ticker"] == "PETR4"


def test_websocket_sends_empty_tickers_when_watchlist_empty():
    with patch("app.market_data.router.fetch_all_prices", new_callable=AsyncMock, return_value=[]):
        with TestClient(app) as client:
            with client.websocket_connect("/ws/market") as ws:
                data = ws.receive_json()

    assert data["tickers"] == []
```

- [ ] **Step 2: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/market_data/test_websocket.py -v
```

Expected: `ERROR` — route `/ws/market` not found.

- [ ] **Step 3: Criar `backend/app/market_data/router.py`**

```python
from __future__ import annotations
import asyncio
from datetime import datetime, timezone
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from .service import fetch_all_prices

router = APIRouter(tags=["market_data"])


class ConnectionManager:
    def __init__(self) -> None:
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket) -> None:
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, data: dict) -> None:
        dead: list[WebSocket] = []
        for ws in self.active:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.active.remove(ws)


manager = ConnectionManager()


@router.websocket("/ws/market")
async def websocket_endpoint(ws: WebSocket) -> None:
    await manager.connect(ws)
    tickers = await fetch_all_prices()
    await ws.send_json({
        "tickers": tickers,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    })
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ws)


async def market_broadcast_loop() -> None:
    while True:
        await asyncio.sleep(15)
        tickers = await fetch_all_prices()
        await manager.broadcast({
            "tickers": tickers,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })
```

- [ ] **Step 4: Atualizar `backend/app/main.py` com lifespan e novos routers**

Substituir `backend/app/main.py`:

```python
from __future__ import annotations
from dotenv import load_dotenv
load_dotenv()

import asyncio
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from app.watchlist.router import router as watchlist_router
from app.market_data.router import router as market_router, market_broadcast_loop


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    task = asyncio.create_task(market_broadcast_loop())
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


app = FastAPI(title="Terminal Hayato API", lifespan=lifespan)
app.include_router(watchlist_router)
app.include_router(market_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
```

- [ ] **Step 5: Rodar os testes do WebSocket**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/market_data/test_websocket.py -v
```

Expected: `2 passed`.

- [ ] **Step 6: Rodar todos os testes**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/ -v
```

Expected: `20 passed`.

- [ ] **Step 7: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/market_data/router.py backend/tests/market_data/test_websocket.py backend/app/main.py
git commit -m "feat: add WebSocket market broadcast with 15s loop"
```

---

## Task 8: Frontend — serviço watchlist.ts (TDD)

**Files:**
- Create: `frontend/src/services/watchlist.ts`
- Create: `frontend/src/services/watchlist.test.ts`

- [ ] **Step 1: Criar pasta services**

```bash
mkdir -p "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend/src/services"
```

- [ ] **Step 2: Escrever os testes que vão falhar**

Criar `frontend/src/services/watchlist.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { addTicker, removeTicker, getWatchlist } from './watchlist'

const BASE = 'http://localhost:8000'

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
  vi.stubEnv('VITE_API_URL', BASE)
})

describe('addTicker', () => {
  it('calls POST /watchlist with uppercase ticker', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{"ticker":"PETR4"}', { status: 201 }))
    await addTicker('petr4')
    expect(fetch).toHaveBeenCalledWith(
      `${BASE}/watchlist`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ ticker: 'PETR4' }) })
    )
  })

  it('throws when response is not ok', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response('{"detail":"Ticker não encontrado"}', { status: 404 })
    )
    await expect(addTicker('INVALID')).rejects.toThrow('Ticker não encontrado')
  })
})

describe('removeTicker', () => {
  it('calls DELETE /watchlist/{ticker}', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 200 }))
    await removeTicker('PETR4')
    expect(fetch).toHaveBeenCalledWith(`${BASE}/watchlist/PETR4`, { method: 'DELETE' })
  })
})

describe('getWatchlist', () => {
  it('returns array of tickers', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response('{"tickers":["PETR4","VALE3"]}', { status: 200 })
    )
    const result = await getWatchlist()
    expect(result).toEqual(['PETR4', 'VALE3'])
  })
})
```

- [ ] **Step 3: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `FAIL` — `Cannot find module './watchlist'`.

- [ ] **Step 4: Criar `frontend/src/services/watchlist.ts`**

```ts
const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'

export async function addTicker(ticker: string): Promise<void> {
  const res = await fetch(`${API_URL}/watchlist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticker: ticker.toUpperCase() }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { detail?: string }).detail ?? 'Erro ao adicionar ticker')
  }
}

export async function removeTicker(ticker: string): Promise<void> {
  await fetch(`${API_URL}/watchlist/${ticker}`, { method: 'DELETE' })
}

export async function getWatchlist(): Promise<string[]> {
  const res = await fetch(`${API_URL}/watchlist`)
  const body = await res.json() as { tickers: string[] }
  return body.tickers ?? []
}
```

- [ ] **Step 5: Rodar os testes**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `3 passed` (watchlist service) + `12 passed` (testes anteriores) = `15 passed`.

- [ ] **Step 6: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/services/
git commit -m "feat: add watchlist REST service"
```

---

## Task 9: Frontend — hook useMarketSocket (TDD)

**Files:**
- Create: `frontend/src/hooks/useMarketSocket.ts`
- Create: `frontend/src/hooks/useMarketSocket.test.ts`

- [ ] **Step 1: Criar pasta hooks**

```bash
mkdir -p "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend/src/hooks"
```

- [ ] **Step 2: Definir os tipos compartilhados**

Criar `frontend/src/types/market.ts`:

```ts
export interface TickerData {
  ticker: string
  name: string
  price: number
  change_pct: number
  change_abs: number
  volume: number
  low: number
  high: number
  market: string
}

export interface MarketUpdate {
  tickers: TickerData[]
  updated_at: string
}
```

- [ ] **Step 3: Escrever os testes que vão falhar**

Criar `frontend/src/hooks/useMarketSocket.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useMarketSocket } from './useMarketSocket'

const MOCK_UPDATE = {
  tickers: [{ ticker: 'PETR4', name: 'Petrobras', price: 37.42, change_pct: 1.24,
    change_abs: 0.46, volume: 12340000, low: 36.80, high: 38.10, market: 'B3' }],
  updated_at: '2026-06-10T14:32:01Z',
}

class MockWebSocket {
  static instances: MockWebSocket[] = []
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  readyState = 0
  url: string
  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
    setTimeout(() => { this.readyState = 1; this.onopen?.() }, 0)
  }
  send() {}
  close() { this.onclose?.() }
}

afterEach(() => { MockWebSocket.instances = [] })

describe('useMarketSocket', () => {
  it('starts disconnected', () => {
    vi.stubGlobal('WebSocket', MockWebSocket)
    const { result } = renderHook(() => useMarketSocket('ws://localhost:8000/ws/market'))
    expect(result.current.connected).toBe(false)
    expect(result.current.data).toBeNull()
  })

  it('sets connected=true when socket opens', async () => {
    vi.stubGlobal('WebSocket', MockWebSocket)
    const { result } = renderHook(() => useMarketSocket('ws://localhost:8000/ws/market'))
    await act(async () => { await new Promise(r => setTimeout(r, 10)) })
    expect(result.current.connected).toBe(true)
  })

  it('parses incoming JSON message', async () => {
    vi.stubGlobal('WebSocket', MockWebSocket)
    const { result } = renderHook(() => useMarketSocket('ws://localhost:8000/ws/market'))
    await act(async () => {
      await new Promise(r => setTimeout(r, 10))
      MockWebSocket.instances[0].onmessage?.({ data: JSON.stringify(MOCK_UPDATE) })
    })
    expect(result.current.data?.tickers[0].ticker).toBe('PETR4')
  })
})
```

- [ ] **Step 4: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `FAIL` — `Cannot find module './useMarketSocket'`.

- [ ] **Step 5: Criar `frontend/src/hooks/useMarketSocket.ts`**

```ts
import { useState, useEffect, useRef } from 'react'
import type { MarketUpdate } from '../types/market'

export function useMarketSocket(url: string) {
  const [data, setData] = useState<MarketUpdate | null>(null)
  const [connected, setConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    function connect() {
      const ws = new WebSocket(url)
      wsRef.current = ws

      ws.onopen = () => setConnected(true)

      ws.onmessage = (event: MessageEvent) => {
        try {
          setData(JSON.parse(event.data as string) as MarketUpdate)
        } catch { /* ignore malformed messages */ }
      }

      ws.onclose = () => {
        setConnected(false)
        reconnectRef.current = setTimeout(connect, 5000)
      }

      ws.onerror = () => ws.close()
    }

    connect()

    return () => {
      wsRef.current?.close()
      if (reconnectRef.current) clearTimeout(reconnectRef.current)
    }
  }, [url])

  return { data, connected }
}
```

- [ ] **Step 6: Rodar os testes**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `3 passed` (hook) + `15 passed` anteriores = `18 passed` total.

- [ ] **Step 7: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/hooks/ frontend/src/types/
git commit -m "feat: add useMarketSocket hook with auto-reconnect"
```

---

## Task 10: WatchlistPanel real + CSS da tabela (TDD)

**Files:**
- Modify: `frontend/src/styles/theme.css`
- Modify: `frontend/src/components/panels/WatchlistPanel.tsx`
- Modify: `frontend/src/components/panels/panels.test.tsx`

- [ ] **Step 1: Adicionar classes CSS ao tema**

Adicionar ao final de `frontend/src/styles/theme.css`:

```css
/* Watchlist Table */
.watchlist-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.watchlist-table th {
  color: var(--text-label);
  text-align: left;
  padding: 4px 6px;
  border-bottom: 1px solid var(--border-color);
  font-size: 10px;
  letter-spacing: 0.5px;
}

.watchlist-table td {
  padding: 3px 6px;
  border-bottom: 1px solid #1a1a1a;
}

.watchlist-table tr:hover td {
  background: var(--bg-header);
}

.ticker-symbol {
  color: var(--accent-orange);
  font-weight: bold;
}

.positive { color: var(--positive); }
.negative { color: var(--negative); }

.watchlist-add-form {
  padding: 4px 0 6px;
  border-bottom: 1px solid var(--border-color);
}

.watchlist-remove {
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: 14px;
  padding: 0 4px;
  font-family: var(--font-mono);
}

.watchlist-remove:hover { color: var(--negative); }

.watchlist-updated {
  font-size: 10px;
  color: var(--text-secondary);
  padding: 4px 6px;
  border-top: 1px solid var(--border-color);
  margin-top: 4px;
}

.watchlist-error {
  color: var(--negative);
  font-size: var(--font-size-sm);
  padding: 4px 6px;
}
```

- [ ] **Step 2: Atualizar os testes do WatchlistPanel**

Substituir `frontend/src/components/panels/panels.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { WatchlistPanel } from './WatchlistPanel'
import { ChartPanel } from './ChartPanel'
import { NewsPanel } from './NewsPanel'
import { MacroPanel } from './MacroPanel'
import type { MarketUpdate } from '../../types/market'

// Mock do hook de WebSocket
vi.mock('../../hooks/useMarketSocket', () => ({
  useMarketSocket: vi.fn(),
}))
// Mock do serviço de watchlist
vi.mock('../../services/watchlist', () => ({
  addTicker: vi.fn(),
  removeTicker: vi.fn(),
}))

import { useMarketSocket } from '../../hooks/useMarketSocket'
import { addTicker } from '../../services/watchlist'

const MOCK_UPDATE: MarketUpdate = {
  tickers: [{
    ticker: 'PETR4', name: 'Petrobras', price: 37.42,
    change_pct: 1.24, change_abs: 0.46, volume: 12340000,
    low: 36.80, high: 38.10, market: 'B3',
  }],
  updated_at: '2026-06-10T14:32:01Z',
}

describe('WatchlistPanel', () => {
  it('renders with WATCHLIST header', () => {
    vi.mocked(useMarketSocket).mockReturnValue({ data: null, connected: false })
    render(<WatchlistPanel />)
    expect(screen.getByText('WATCHLIST')).toBeInTheDocument()
  })

  it('shows empty state when no data', () => {
    vi.mocked(useMarketSocket).mockReturnValue({ data: null, connected: false })
    render(<WatchlistPanel />)
    expect(screen.getByText(/adicione um ticker/i)).toBeInTheDocument()
  })

  it('renders ticker row when data is available', () => {
    vi.mocked(useMarketSocket).mockReturnValue({ data: MOCK_UPDATE, connected: true })
    render(<WatchlistPanel />)
    expect(screen.getByText('PETR4')).toBeInTheDocument()
    expect(screen.getByText('37.42')).toBeInTheDocument()
  })

  it('calls addTicker when user submits input', async () => {
    vi.mocked(useMarketSocket).mockReturnValue({ data: null, connected: false })
    vi.mocked(addTicker).mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<WatchlistPanel />)
    await user.type(screen.getByRole('textbox'), 'VALE3{Enter}')
    expect(addTicker).toHaveBeenCalledWith('VALE3')
  })
})

describe('ChartPanel', () => {
  it('renders with GRÁFICO header', () => {
    render(<ChartPanel />)
    expect(screen.getByText('GRÁFICO')).toBeInTheDocument()
  })
})

describe('NewsPanel', () => {
  it('renders with NOTÍCIAS header', () => {
    render(<NewsPanel />)
    expect(screen.getByText('NOTÍCIAS')).toBeInTheDocument()
  })
})

describe('MacroPanel', () => {
  it('renders with MACRO header', () => {
    render(<MacroPanel />)
    expect(screen.getByText('MACRO')).toBeInTheDocument()
  })
})
```

- [ ] **Step 3: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `FAIL` — `useMarketSocket is not mocked` ou erros nos testes do WatchlistPanel (componente ainda é placeholder).

- [ ] **Step 4: Substituir `frontend/src/components/panels/WatchlistPanel.tsx`**

```tsx
import { useState } from 'react'
import { useMarketSocket } from '../../hooks/useMarketSocket'
import { addTicker, removeTicker } from '../../services/watchlist'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'
const WS_URL = API_URL.replace('http', 'ws') + '/ws/market'

function formatVolume(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

export function WatchlistPanel() {
  const { data, connected } = useMarketSocket(WS_URL)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const ticker = input.trim().toUpperCase()
    if (!ticker) return
    try {
      await addTicker(ticker)
      setInput('')
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar ticker')
    }
  }

  async function handleRemove(ticker: string) {
    try { await removeTicker(ticker) } catch { /* ignore */ }
  }

  const tickers = data?.tickers ?? []

  return (
    <div className="panel">
      <div className="panel-header">
        WATCHLIST{!connected && ' ⚠ reconectando...'}
      </div>
      <div className="panel-body">
        <form onSubmit={handleSubmit} className="watchlist-add-form">
          <input
            type="text"
            className="command-input"
            placeholder="Digite ticker e Enter (ex: PETR4)"
            value={input}
            onChange={e => setInput(e.target.value.toUpperCase())}
          />
        </form>
        {error && <div className="watchlist-error">{error}</div>}
        {tickers.length === 0 ? (
          <div className="panel-placeholder">adicione um ticker para começar</div>
        ) : (
          <table className="watchlist-table">
            <thead>
              <tr>
                <th>TICKER</th><th>PREÇO</th><th>DIA%</th>
                <th>VOLUME</th><th>MÍN/MÁX</th><th></th>
              </tr>
            </thead>
            <tbody>
              {tickers.map(t => (
                <tr key={t.ticker}>
                  <td className="ticker-symbol">{t.ticker}</td>
                  <td>{t.price.toFixed(2)}</td>
                  <td className={t.change_pct >= 0 ? 'positive' : 'negative'}>
                    {t.change_pct >= 0 ? '+' : ''}{t.change_pct.toFixed(2)}%
                  </td>
                  <td>{formatVolume(t.volume)}</td>
                  <td>{t.low.toFixed(2)} / {t.high.toFixed(2)}</td>
                  <td>
                    <button className="watchlist-remove" onClick={() => handleRemove(t.ticker)}>
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {data && (
          <div className="watchlist-updated">
            Atualizado: {new Date(data.updated_at).toLocaleTimeString('pt-BR')}
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Rodar todos os testes do frontend**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `21 passed` total (4 WatchlistPanel + 3 outros painéis + 3 CommandBar + 5 TerminalLayout + 3 hook + 3 watchlist service).

- [ ] **Step 6: Rodar build do frontend para verificar TypeScript**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run build
```

Expected: build sem erros.

- [ ] **Step 7: Rodar todos os testes do backend**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/ -v
```

Expected: `20 passed`.

- [ ] **Step 8: Commit final da fase**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/styles/theme.css frontend/src/components/panels/WatchlistPanel.tsx frontend/src/components/panels/panels.test.tsx
git commit -m "feat: WatchlistPanel with real-time data — Phase 2 complete"
```

---

## Checklist de conclusão da Fase 2

- [ ] 20 testes backend passando
- [ ] 21 testes frontend passando
- [ ] Frontend build sem erros TypeScript
- [ ] Backend inicia sem erros: `uvicorn app.main:app --reload`
- [ ] Frontend inicia sem erros: `npm run dev`
- [ ] `/watchlist` POST/GET/DELETE funcionando (verificar com curl ou browser)
- [ ] WebSocket em `ws://localhost:8000/ws/market` envia dados
- [ ] WatchlistPanel exibe tabela com cotações reais
- [ ] Adição de ticker via input persiste no Supabase
- [ ] Remoção de ticker via botão × funciona

**Próxima fase:** Fase 3 — Gráfico de candlestick para o ativo selecionado na watchlist.
