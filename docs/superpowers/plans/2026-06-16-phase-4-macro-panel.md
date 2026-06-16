# Phase 4: Painel Macro — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preencher o painel MACRO com índices de bolsa, câmbio/cripto (tempo real via WebSocket) e juros/inflação (diário via Banco Central), com tooltips explicativos e clique abrindo o gráfico candlestick.

**Architecture:** Backend reusa o módulo `market_data` (mesmo WebSocket de 15s, mesmo cache) adicionando símbolos macro fixos no broadcast; um módulo novo `macro` busca Selic/CDI/IPCA no Banco Central com cache de 24h. No frontend, o WebSocket sobe para o `TerminalLayout` (uma conexão só) que distribui dados à WatchlistPanel e à MacroPanel; a MacroPanel reusa o ChartModal da Phase 3 ao clicar num índice.

**Tech Stack:** Python/FastAPI, httpx, yfinance, Supabase; React/TypeScript, Vitest, Lightweight Charts.

---

## Ambiente

- Worktree/raiz do projeto: `/Users/gabrielhayatosuzukipicarelli/Terminal Hayato`
- Backend venv: `/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/.venv/bin/python3` (pytest em `.venv/bin/pytest`)
- Rodar pytest a partir de `backend/`; rodar vitest a partir de `frontend/`
- Baseline atual: backend 24 testes, frontend 32 testes

---

## Estrutura de Arquivos

**Backend (novos):**
- `backend/app/macro/__init__.py` — pacote (vazio)
- `backend/app/macro/service.py` — busca Selic/CDI/IPCA no BCB, cache 24h
- `backend/app/macro/router.py` — `GET /macro/rates`
- `backend/tests/macro/__init__.py` — pacote de testes (vazio)
- `backend/tests/macro/test_macro_router.py` — testes das taxas

**Backend (modificados):**
- `backend/app/market_data/service.py` — `MACRO_TICKERS` + `fetch_macro_prices()`
- `backend/app/market_data/router.py` — incluir `macro` no broadcast
- `backend/app/main.py` — registrar `macro_router`
- `backend/tests/market_data/test_*.py` — teste do shape do broadcast

**Frontend (novos):**
- `frontend/src/types/macro.ts` — tipos `MacroIndex`, `MacroRates`, `MacroMeta`
- `frontend/src/constants/macro.ts` — `MACRO_CATALOG` (rótulo, tooltip, ordem, tipo)
- `frontend/src/services/macro.ts` — `fetchRates()`
- `frontend/src/services/macro.test.ts` — testes do serviço
- `frontend/src/components/panels/MacroPanel.test.tsx` — testes do painel

**Frontend (modificados):**
- `frontend/src/types/market.ts` — `MarketUpdate.macro?`
- `frontend/src/services/history.ts` — `encodeURIComponent` no ticker
- `frontend/src/services/history.test.ts` — teste de encoding
- `frontend/src/components/panels/WatchlistPanel.tsx` — recebe dados por props
- `frontend/src/components/panels/MacroPanel.tsx` — reescrito
- `frontend/src/components/layout/TerminalLayout.tsx` — dono do socket
- `frontend/src/components/panels/panels.test.tsx` — ajustar para props
- `frontend/src/styles/theme.css` — CSS do painel macro

---

## Task 1: Backend — serviço de taxas (Banco Central)

**Files:**
- Create: `backend/app/macro/__init__.py`
- Create: `backend/app/macro/service.py`
- Create: `backend/tests/macro/__init__.py`
- Create: `backend/tests/macro/test_macro_service.py`

- [ ] **Step 1: Criar os pacotes**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
mkdir -p app/macro tests/macro
touch app/macro/__init__.py tests/macro/__init__.py
```

- [ ] **Step 2: Escrever os testes (falhando) — `backend/tests/macro/test_macro_service.py`**

```python
from __future__ import annotations
from unittest.mock import AsyncMock, patch

import pytest

import app.macro.service as macro_service


def _reset_cache():
    macro_service._cache = None
    macro_service._cache_at = None


@pytest.mark.asyncio
async def test_get_rates_success():
    _reset_cache()
    with patch("app.macro.service._fetch_series", new=AsyncMock(side_effect=[10.5, 10.4, 4.23])):
        rates = await macro_service.get_rates()
    assert rates["selic"] == 10.5
    assert rates["cdi"] == 10.4
    assert rates["ipca_12m"] == 4.23
    assert "updated_at" in rates


@pytest.mark.asyncio
async def test_get_rates_uses_cache():
    _reset_cache()
    mock = AsyncMock(side_effect=[10.5, 10.4, 4.23])
    with patch("app.macro.service._fetch_series", new=mock):
        await macro_service.get_rates()
        await macro_service.get_rates()  # segunda chamada deve usar cache
    assert mock.call_count == 3  # 3 séries buscadas só na primeira chamada


@pytest.mark.asyncio
async def test_get_rates_source_down_returns_nulls():
    _reset_cache()
    with patch("app.macro.service._fetch_series", new=AsyncMock(return_value=None)):
        rates = await macro_service.get_rates()
    assert rates["selic"] is None
    assert rates["cdi"] is None
    assert rates["ipca_12m"] is None
```

- [ ] **Step 3: Rodar os testes — confirmar que falham**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/macro/test_macro_service.py -v
```

Expected: FAIL (módulo `app.macro.service` ou `_fetch_series`/`get_rates` não existem)

- [ ] **Step 4: Implementar `backend/app/macro/service.py`**

```python
from __future__ import annotations
import logging
from datetime import datetime, timezone, timedelta

import httpx

_logger = logging.getLogger(__name__)

_SGS_URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{code}/dados/ultimos/1?formato=json"

# Códigos das séries no SGS (Sistema Gerenciador de Séries Temporais) do BCB.
# CDI usa a série 4389 (anualizada base 252, % a.a.) — a série diária seria
# enganosa ao lado da Selic anual.
_SERIES: dict[str, int] = {
    "selic": 432,       # Meta Selic definida pelo Copom (% a.a.)
    "cdi": 4389,        # CDI anualizado (% a.a.)
    "ipca_12m": 13522,  # IPCA acumulado em 12 meses (%)
}

_CACHE_TTL = timedelta(hours=24)
_cache: dict | None = None
_cache_at: datetime | None = None


async def _fetch_series(code: int) -> float | None:
    url = _SGS_URL.format(code=code)
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            data = resp.json()
        return float(data[0]["valor"])
    except Exception:
        _logger.warning("BCB fetch falhou para série %s", code, exc_info=True)
        return None


async def get_rates() -> dict:
    global _cache, _cache_at
    now = datetime.now(timezone.utc)
    if _cache is not None and _cache_at is not None and now - _cache_at < _CACHE_TTL:
        return _cache

    rates: dict = {}
    for key, code in _SERIES.items():
        rates[key] = await _fetch_series(code)
    rates["updated_at"] = now.isoformat()

    # Só cacheia se ao menos uma série veio — evita "prender" uma falha por 24h.
    if any(rates[k] is not None for k in _SERIES):
        _cache = rates
        _cache_at = now
    return rates
```

- [ ] **Step 5: Rodar os testes — confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/macro/test_macro_service.py -v
```

Expected: 3 PASSED

- [ ] **Step 6: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/macro/__init__.py backend/app/macro/service.py backend/tests/macro/__init__.py backend/tests/macro/test_macro_service.py
git commit -m "feat: add macro rates service (BCB Selic/CDI/IPCA, 24h cache)"
```

---

## Task 2: Backend — router de taxas + registro

**Files:**
- Create: `backend/app/macro/router.py`
- Modify: `backend/app/main.py`
- Create: `backend/tests/macro/test_macro_router.py`

- [ ] **Step 1: Escrever os testes (falhando) — `backend/tests/macro/test_macro_router.py`**

```python
from __future__ import annotations
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_rates_endpoint_success():
    fake = {"selic": 10.5, "cdi": 10.4, "ipca_12m": 4.23, "updated_at": "2026-06-16T00:00:00+00:00"}
    with patch("app.macro.router.get_rates", new=AsyncMock(return_value=fake)):
        resp = client.get("/macro/rates")
    assert resp.status_code == 200
    body = resp.json()
    assert body["selic"] == 10.5
    assert body["cdi"] == 10.4
    assert body["ipca_12m"] == 4.23


def test_rates_endpoint_nulls_when_source_down():
    fake = {"selic": None, "cdi": None, "ipca_12m": None, "updated_at": "2026-06-16T00:00:00+00:00"}
    with patch("app.macro.router.get_rates", new=AsyncMock(return_value=fake)):
        resp = client.get("/macro/rates")
    assert resp.status_code == 200
    assert resp.json()["selic"] is None
```

- [ ] **Step 2: Rodar os testes — confirmar que falham**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/macro/test_macro_router.py -v
```

Expected: FAIL (rota `/macro/rates` não existe → 404)

- [ ] **Step 3: Criar `backend/app/macro/router.py`**

```python
from __future__ import annotations
from fastapi import APIRouter

from app.macro.service import get_rates

router = APIRouter(prefix="/macro", tags=["macro"])


@router.get("/rates")
async def rates() -> dict:
    return await get_rates()
```

- [ ] **Step 4: Registrar o router em `backend/app/main.py`**

Adicione o import após a linha `from app.history.router import router as history_router`:

```python
from app.macro.router import router as macro_router
```

E o include após `app.include_router(history_router)`:

```python
app.include_router(macro_router)
```

- [ ] **Step 5: Rodar os testes — confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/macro/ -v
```

Expected: 5 PASSED (3 do serviço + 2 do router)

- [ ] **Step 6: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/macro/router.py backend/app/main.py backend/tests/macro/test_macro_router.py
git commit -m "feat: add GET /macro/rates endpoint"
```

---

## Task 3: Backend — símbolos macro no broadcast

**Files:**
- Modify: `backend/app/market_data/service.py`
- Modify: `backend/app/market_data/router.py`
- Create: `backend/tests/market_data/test_macro_broadcast.py`

- [ ] **Step 1: Escrever o teste (falhando) — `backend/tests/market_data/test_macro_broadcast.py`**

```python
from __future__ import annotations
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

_SAMPLE_MACRO = [{
    "ticker": "^BVSP", "name": "^BVSP", "price": 127430.0,
    "change_pct": 0.31, "change_abs": 394.2, "volume": 0,
    "low": 126800.0, "high": 127900.0, "market": "INTL",
}]


def test_ws_initial_message_includes_macro():
    with patch("app.market_data.router.fetch_all_prices", new=AsyncMock(return_value=[])), \
         patch("app.market_data.router.fetch_macro_prices", new=AsyncMock(return_value=_SAMPLE_MACRO)):
        with client.websocket_connect("/ws/market") as ws:
            msg = ws.receive_json()
    assert "tickers" in msg
    assert "macro" in msg
    assert msg["macro"][0]["ticker"] == "^BVSP"
    assert msg["macro"][0]["price"] == 127430.0
```

- [ ] **Step 2: Rodar o teste — confirmar que falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/market_data/test_macro_broadcast.py -v
```

Expected: FAIL (`fetch_macro_prices` não existe em `app.market_data.router`; mensagem sem campo `macro`)

- [ ] **Step 3: Adicionar `MACRO_TICKERS` e `fetch_macro_prices` em `backend/app/market_data/service.py`**

Após a constante `CACHE_TTL = timedelta(seconds=60)` (linha 9), adicione:

```python
# Símbolos macro de tempo real (índices, câmbio, cripto). Nenhum casa com
# _is_b3, então todos caem no yfinance via get_price().
MACRO_TICKERS: list[str] = [
    "^BVSP",     # Ibovespa
    "^GSPC",     # S&P 500
    "^IXIC",     # Nasdaq
    "BRL=X",     # Dólar/BRL
    "EURBRL=X",  # Euro/BRL
    "BTC-USD",   # Bitcoin
]
```

No final do arquivo, após a função `fetch_all_prices`, adicione:

```python
async def fetch_macro_prices() -> list[dict]:
    results = []
    for ticker in MACRO_TICKERS:
        data = await get_price(ticker)
        if data:
            results.append(data)
    return results
```

- [ ] **Step 4: Incluir `macro` no broadcast — `backend/app/market_data/router.py`**

Troque o import da linha 5:

```python
from .service import fetch_all_prices
```

por:

```python
from .service import fetch_all_prices, fetch_macro_prices
```

Substitua o corpo do `websocket_endpoint` (linhas 38-43) — o envio inicial passa a incluir `macro`:

```python
    await manager.connect(ws)
    tickers = await fetch_all_prices()
    macro = await fetch_macro_prices()
    await ws.send_json({
        "tickers": tickers,
        "macro": macro,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    })
```

Substitua o corpo do `market_broadcast_loop` (linhas 52-58):

```python
    while True:
        await asyncio.sleep(15)
        tickers = await fetch_all_prices()
        macro = await fetch_macro_prices()
        await manager.broadcast({
            "tickers": tickers,
            "macro": macro,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })
```

- [ ] **Step 5: Rodar o teste — confirmar que passa**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest tests/market_data/test_macro_broadcast.py -v
```

Expected: PASSED

- [ ] **Step 6: Rodar a suíte completa do backend**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend" && .venv/bin/pytest -q
```

Expected: 30 passed (24 baseline + 3 macro service + 2 macro router + 1 broadcast)

- [ ] **Step 7: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/app/market_data/service.py backend/app/market_data/router.py backend/tests/market_data/test_macro_broadcast.py
git commit -m "feat: broadcast macro indices over market WebSocket"
```

---

## Task 4: Frontend — tipos macro

**Files:**
- Create: `frontend/src/types/macro.ts`
- Modify: `frontend/src/types/market.ts`

- [ ] **Step 1: Criar `frontend/src/types/macro.ts`**

```typescript
import type { TickerData } from './market'

// Indicador de tempo real tem o mesmo shape de um ticker da watchlist.
export type MacroIndex = TickerData

export interface MacroRates {
  selic: number | null
  cdi: number | null
  ipca_12m: number | null
  updated_at: string
}

export interface MacroMeta {
  label: string
  description: string
}
```

- [ ] **Step 2: Estender `frontend/src/types/market.ts`**

Substitua a interface `MarketUpdate` (linhas 13-16):

```typescript
export interface MarketUpdate {
  tickers: TickerData[]
  macro?: MacroIndex[]
  updated_at: string
}
```

E adicione o import no topo do arquivo (linha 1):

```typescript
import type { MacroIndex } from './macro'
```

> Nota: `macro.ts` importa de `market.ts` e vice-versa. Isso é uma referência circular só de tipos (`import type`), que o TypeScript resolve sem problema.

- [ ] **Step 3: Verificar compilação**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx tsc --noEmit
```

Expected: sem erros

- [ ] **Step 4: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/types/macro.ts frontend/src/types/market.ts
git commit -m "feat: add macro types and extend MarketUpdate"
```

---

## Task 5: Frontend — catálogo de indicadores

**Files:**
- Create: `frontend/src/constants/macro.ts`

- [ ] **Step 1: Criar `frontend/src/constants/macro.ts`**

```typescript
import type { MacroMeta } from '../types/macro'

export type MacroKind = 'index' | 'rate'
export type MacroFormat = 'index' | 'currency' | 'rate'

export interface MacroCatalogEntry extends MacroMeta {
  key: string // símbolo yfinance (índices) ou chave da taxa (selic/cdi/ipca_12m)
  kind: MacroKind
  format: MacroFormat
}

export const MACRO_CATALOG: MacroCatalogEntry[] = [
  {
    key: '^BVSP', label: 'IBOV', kind: 'index', format: 'index',
    description: 'Principal índice da bolsa brasileira (B3). Mede o desempenho médio das ações mais negociadas.',
  },
  {
    key: '^GSPC', label: 'S&P 500', kind: 'index', format: 'index',
    description: 'Índice das 500 maiores empresas dos EUA. Principal termômetro do mercado americano.',
  },
  {
    key: '^IXIC', label: 'NASDAQ', kind: 'index', format: 'index',
    description: 'Índice da bolsa americana com forte peso em empresas de tecnologia.',
  },
  {
    key: 'BRL=X', label: 'DÓLAR', kind: 'index', format: 'currency',
    description: 'Cotação do dólar americano em reais.',
  },
  {
    key: 'EURBRL=X', label: 'EURO', kind: 'index', format: 'currency',
    description: 'Cotação do euro em reais.',
  },
  {
    key: 'BTC-USD', label: 'BITCOIN', kind: 'index', format: 'currency',
    description: 'Cotação do Bitcoin em dólares americanos.',
  },
  {
    key: 'selic', label: 'SELIC', kind: 'rate', format: 'rate',
    description: 'Taxa básica de juros do Brasil, definida pelo Banco Central. Influencia todos os outros juros da economia.',
  },
  {
    key: 'cdi', label: 'CDI', kind: 'rate', format: 'rate',
    description: 'Taxa de referência da maioria dos investimentos de renda fixa, sempre muito próxima da Selic.',
  },
  {
    key: 'ipca_12m', label: 'IPCA (12m)', kind: 'rate', format: 'rate',
    description: 'Índice oficial de inflação do Brasil, acumulado nos últimos 12 meses.',
  },
]
```

- [ ] **Step 2: Verificar compilação**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx tsc --noEmit
```

Expected: sem erros

- [ ] **Step 3: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/constants/macro.ts
git commit -m "feat: add macro indicators catalog (labels + tooltips)"
```

---

## Task 6: Frontend — serviço fetchRates (TDD)

**Files:**
- Create: `frontend/src/services/macro.ts`
- Create: `frontend/src/services/macro.test.ts`

- [ ] **Step 1: Escrever os testes (falhando) — `frontend/src/services/macro.test.ts`**

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchRates } from './macro'
import type { MacroRates } from '../types/macro'

const mockRates: MacroRates = {
  selic: 10.5, cdi: 10.4, ipca_12m: 4.23,
  updated_at: '2026-06-16T00:00:00Z',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('fetchRates', () => {
  it('returns parsed rates on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockRates),
    }))
    const result = await fetchRates()
    expect(result).toEqual(mockRates)
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/macro/rates'))
  })

  it('throws on non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(fetchRates()).rejects.toThrow('500')
  })
})
```

- [ ] **Step 2: Rodar os testes — confirmar que falham**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/services/macro.test.ts
```

Expected: FAIL (`./macro` não existe)

- [ ] **Step 3: Criar `frontend/src/services/macro.ts`**

```typescript
import type { MacroRates } from '../types/macro'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'

export async function fetchRates(): Promise<MacroRates> {
  const res = await fetch(`${API_URL}/macro/rates`)
  if (!res.ok) {
    throw new Error(`Erro ao buscar taxas: ${res.status}`)
  }
  return res.json() as Promise<MacroRates>
}
```

- [ ] **Step 4: Rodar os testes — confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/services/macro.test.ts
```

Expected: 2 PASSED

- [ ] **Step 5: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/services/macro.ts frontend/src/services/macro.test.ts
git commit -m "feat: add fetchRates service (TDD)"
```

---

## Task 7: Frontend — encoding de símbolos no fetchHistory

**Files:**
- Modify: `frontend/src/services/history.ts`
- Modify: `frontend/src/services/history.test.ts`

- [ ] **Step 1: Adicionar o teste de encoding em `frontend/src/services/history.test.ts`**

Adicione este teste dentro do `describe('fetchHistory', ...)` existente (antes do `})` que fecha o describe):

```typescript
  it('URL-encodes tickers with special characters', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ticker: '^BVSP', period: '1M', bars: [] }),
    }))
    await fetchHistory('^BVSP', '1M')
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/history/%5EBVSP?period=1M'))
  })
```

- [ ] **Step 2: Rodar — confirmar que o novo teste falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/services/history.test.ts
```

Expected: o novo teste FALHA (a URL atual contém `/history/^BVSP`, não `%5EBVSP`)

- [ ] **Step 3: Aplicar `encodeURIComponent` em `frontend/src/services/history.ts`**

Substitua a linha 6:

```typescript
  const res = await fetch(`${API_URL}/history/${ticker}?period=${period}`)
```

por:

```typescript
  const res = await fetch(`${API_URL}/history/${encodeURIComponent(ticker)}?period=${period}`)
```

- [ ] **Step 4: Rodar — confirmar que todos os testes de history passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/services/history.test.ts
```

Expected: 3 PASSED (2 antigos + 1 novo)

- [ ] **Step 5: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/services/history.ts frontend/src/services/history.test.ts
git commit -m "fix: URL-encode ticker in fetchHistory (macro symbols ^,=)"
```

---

## Task 8: Frontend — CSS do painel macro

**Files:**
- Modify: `frontend/src/styles/theme.css`

- [ ] **Step 1: Anexar ao final de `frontend/src/styles/theme.css`**

```css
/* ── Macro Panel ──────────────────────────────────── */
.macro-list {
  display: flex;
  flex-direction: column;
}

.macro-row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: 12px;
  padding: 3px 4px;
  border-bottom: 1px solid var(--border-color);
}

.macro-row.clickable {
  cursor: pointer;
}

.macro-row.clickable:hover {
  background: var(--bg-header);
}

.macro-label {
  color: var(--accent-orange);
  font-weight: bold;
  display: flex;
  align-items: center;
  gap: 6px;
}

.macro-value {
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.macro-change {
  font-variant-numeric: tabular-nums;
  min-width: 64px;
  text-align: right;
}

/* Ícone "?" com tooltip */
.macro-help {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 13px;
  height: 13px;
  border: 1px solid var(--text-secondary);
  border-radius: 50%;
  color: var(--text-secondary);
  font-size: 9px;
  cursor: help;
}

.macro-tooltip {
  position: absolute;
  bottom: 130%;
  left: 0;
  width: 220px;
  background: #000;
  border: 1px solid var(--accent-orange);
  color: var(--text-primary);
  padding: 6px 8px;
  font-size: var(--font-size-sm);
  font-weight: normal;
  border-radius: 3px;
  z-index: 20;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.1s;
}

.macro-help:hover .macro-tooltip {
  opacity: 1;
  visibility: visible;
}

.macro-updated {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  margin-top: 6px;
}
```

- [ ] **Step 2: Rodar a suíte para garantir que nada quebrou**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run
```

Expected: 35 passed (32 baseline + 2 macro service + 1 history novo)

- [ ] **Step 3: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/styles/theme.css
git commit -m "feat: add macro panel CSS (rows, tooltip, help icon)"
```

---

## Task 9: Frontend — elevar o WebSocket ao layout

**Files:**
- Modify: `frontend/src/components/panels/WatchlistPanel.tsx`
- Modify: `frontend/src/components/layout/TerminalLayout.tsx`
- Modify: `frontend/src/components/panels/panels.test.tsx`

Objetivo: a `WatchlistPanel` deixa de abrir o WebSocket e passa a receber dados por props; o `TerminalLayout` abre a conexão única. A `MacroPanel` continua placeholder nesta task (será reescrita na Task 10).

- [ ] **Step 1: Reescrever `frontend/src/components/panels/WatchlistPanel.tsx`**

```tsx
import { useState } from 'react'
import { addTicker, removeTicker } from '../../services/watchlist'
import type { TickerData } from '../../types/market'

function formatVolume(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

interface WatchlistPanelProps {
  tickers: TickerData[]
  connected: boolean
  updatedAt?: string
  onTickerSelect?: (ticker: string, price: number, change: number) => void
}

export function WatchlistPanel({ tickers, connected, updatedAt, onTickerSelect }: WatchlistPanelProps) {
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

  return (
    <div className="panel">
      <div className="panel-header">
        <span>WATCHLIST</span>{!connected && <span> ⚠ reconectando...</span>}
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
                <tr key={t.ticker} onClick={() => onTickerSelect?.(t.ticker, t.price, t.change_pct)}>
                  <td className="ticker-symbol">{t.ticker}</td>
                  <td>{t.price.toFixed(2)}</td>
                  <td className={t.change_pct >= 0 ? 'positive' : 'negative'}>
                    {t.change_pct >= 0 ? '+' : ''}{t.change_pct.toFixed(2)}%
                  </td>
                  <td>{formatVolume(t.volume)}</td>
                  <td>{t.low.toFixed(2)} / {t.high.toFixed(2)}</td>
                  <td>
                    <button className="watchlist-remove" onClick={(e) => { e.stopPropagation(); handleRemove(t.ticker) }}>
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {updatedAt && (
          <div className="watchlist-updated">
            Atualizado: {new Date(updatedAt).toLocaleTimeString('pt-BR')}
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Reescrever `frontend/src/components/layout/TerminalLayout.tsx`**

```tsx
import { useState } from 'react'
import { useMarketSocket } from '../../hooks/useMarketSocket'
import { CommandBar } from './CommandBar'
import { WatchlistPanel } from '../panels/WatchlistPanel'
import { ChartPanel } from '../panels/ChartPanel'
import { NewsPanel } from '../panels/NewsPanel'
import { MacroPanel } from '../panels/MacroPanel'
import { ChartModal } from '../panels/ChartModal'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'
const WS_URL = API_URL.replace('http', 'ws') + '/ws/market'

interface SelectedAsset {
  ticker: string
  price: number
  change: number
}

export function TerminalLayout() {
  const [selectedAsset, setSelectedAsset] = useState<SelectedAsset | null>(null)
  const { data, connected } = useMarketSocket(WS_URL)

  return (
    <div className="terminal-root">
      <header>
        <CommandBar />
      </header>
      <main className="terminal-grid">
        <WatchlistPanel
          tickers={data?.tickers ?? []}
          connected={connected}
          updatedAt={data?.updated_at}
          onTickerSelect={(ticker, price, change) =>
            setSelectedAsset({ ticker, price, change })
          }
        />
        <ChartPanel />
        <NewsPanel />
        <MacroPanel />
      </main>
      <ChartModal
        ticker={selectedAsset?.ticker ?? null}
        price={selectedAsset?.price ?? null}
        change={selectedAsset?.change ?? null}
        onClose={() => setSelectedAsset(null)}
      />
    </div>
  )
}
```

- [ ] **Step 3: Atualizar a parte da WatchlistPanel em `frontend/src/components/panels/panels.test.tsx`**

Substitua o início do arquivo (do topo até o fim do `describe('WatchlistPanel', ...)`) por:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { WatchlistPanel } from './WatchlistPanel'
import { ChartPanel } from './ChartPanel'
import { NewsPanel } from './NewsPanel'
import { MacroPanel } from './MacroPanel'
import type { TickerData } from '../../types/market'

vi.mock('../../services/watchlist', () => ({
  addTicker: vi.fn(),
  removeTicker: vi.fn(),
}))

import { addTicker } from '../../services/watchlist'

const MOCK_TICKERS: TickerData[] = [{
  ticker: 'PETR4', name: 'Petrobras', price: 37.42,
  change_pct: 1.24, change_abs: 0.46, volume: 12340000,
  low: 36.80, high: 38.10, market: 'B3',
}]

describe('WatchlistPanel', () => {
  it('renders with WATCHLIST header', () => {
    render(<WatchlistPanel tickers={[]} connected={false} />)
    expect(screen.getByText('WATCHLIST')).toBeInTheDocument()
  })

  it('shows empty state when no data', () => {
    render(<WatchlistPanel tickers={[]} connected={false} />)
    expect(screen.getByText(/adicione um ticker/i)).toBeInTheDocument()
  })

  it('renders ticker row when data is available', () => {
    render(<WatchlistPanel tickers={MOCK_TICKERS} connected={true} updatedAt="2026-06-10T14:32:01Z" />)
    expect(screen.getByText('PETR4')).toBeInTheDocument()
    expect(screen.getByText('37.42')).toBeInTheDocument()
  })

  it('calls addTicker when user submits input', async () => {
    vi.mocked(addTicker).mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<WatchlistPanel tickers={[]} connected={false} />)
    await user.type(screen.getByRole('textbox'), 'VALE3{Enter}')
    expect(addTicker).toHaveBeenCalledWith('VALE3')
  })
})
```

Deixe os blocos `describe('ChartPanel', ...)`, `describe('NewsPanel', ...)` e `describe('MacroPanel', ...)` como estão (a MacroPanel placeholder ainda renderiza sem props nesta task).

- [ ] **Step 4: Verificar compilação e rodar a suíte**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx tsc --noEmit && npx vitest run
```

Expected: sem erros de tipo; 35 passed

- [ ] **Step 5: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/components/panels/WatchlistPanel.tsx frontend/src/components/layout/TerminalLayout.tsx frontend/src/components/panels/panels.test.tsx
git commit -m "refactor: lift market socket to TerminalLayout, WatchlistPanel via props"
```

---

## Task 10: Frontend — reescrever MacroPanel e ligar ao layout

**Files:**
- Modify: `frontend/src/components/panels/MacroPanel.tsx`
- Create: `frontend/src/components/panels/MacroPanel.test.tsx`
- Modify: `frontend/src/components/layout/TerminalLayout.tsx`
- Modify: `frontend/src/components/panels/panels.test.tsx`

- [ ] **Step 1: Escrever os testes (falhando) — `frontend/src/components/panels/MacroPanel.test.tsx`**

```tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MacroPanel } from './MacroPanel'
import type { MacroIndex } from '../../types/macro'

vi.mock('../../services/macro', () => ({ fetchRates: vi.fn() }))
import { fetchRates } from '../../services/macro'

const INDICES: MacroIndex[] = [
  { ticker: '^BVSP', name: '^BVSP', price: 127430, change_pct: 0.31, change_abs: 394, volume: 0, low: 126800, high: 127900, market: 'INTL' },
  { ticker: 'BRL=X', name: 'BRL=X', price: 5.42, change_pct: -0.5, change_abs: -0.03, volume: 0, low: 5.40, high: 5.45, market: 'INTL' },
]

describe('MacroPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fetchRates).mockResolvedValue({
      selic: 10.5, cdi: 10.4, ipca_12m: 4.23, updated_at: '2026-06-16T00:00:00Z',
    })
  })

  it('renders real-time indices from props', () => {
    render(<MacroPanel indices={INDICES} />)
    expect(screen.getByText('IBOV')).toBeInTheDocument()
    expect(screen.getByText('DÓLAR')).toBeInTheDocument()
  })

  it('colors positive and negative variation', () => {
    render(<MacroPanel indices={INDICES} />)
    expect(screen.getByText('+0.31%')).toHaveClass('positive')
    expect(screen.getByText('-0.50%')).toHaveClass('negative')
  })

  it('calls onIndexSelect for an index but not for a rate', async () => {
    const onIndexSelect = vi.fn()
    render(<MacroPanel indices={INDICES} onIndexSelect={onIndexSelect} />)
    fireEvent.click(screen.getByText('IBOV'))
    expect(onIndexSelect).toHaveBeenCalledWith('^BVSP', 127430, 0.31)
    await waitFor(() => expect(screen.getByText('SELIC')).toBeInTheDocument())
    fireEvent.click(screen.getByText('SELIC'))
    expect(onIndexSelect).toHaveBeenCalledTimes(1)
  })

  it('renders the tooltip description for an indicator', () => {
    render(<MacroPanel indices={INDICES} />)
    expect(screen.getByText(/Principal índice da bolsa brasileira/)).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Rodar — confirmar que falham**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/components/panels/MacroPanel.test.tsx
```

Expected: FAIL (MacroPanel ainda é o placeholder, não aceita props nem renderiza indicadores)

- [ ] **Step 3: Reescrever `frontend/src/components/panels/MacroPanel.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { fetchRates } from '../../services/macro'
import { MACRO_CATALOG, type MacroCatalogEntry } from '../../constants/macro'
import type { MacroIndex, MacroRates } from '../../types/macro'

interface MacroPanelProps {
  indices?: MacroIndex[]
  updatedAt?: string
  onIndexSelect?: (ticker: string, price: number, change: number) => void
}

function formatValue(entry: MacroCatalogEntry, index: MacroIndex | undefined, rates: MacroRates | null): string {
  if (entry.kind === 'index') {
    if (!index) return '—'
    if (entry.format === 'currency') {
      return index.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }
    return index.price.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
  }
  // taxa
  const value = rates ? rates[entry.key as keyof MacroRates] : null
  if (value === null || value === undefined || typeof value !== 'number') return '—'
  return `${value.toFixed(2)}%`
}

export function MacroPanel({ indices = [], updatedAt, onIndexSelect }: MacroPanelProps) {
  const [rates, setRates] = useState<MacroRates | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchRates()
      .then(r => { if (!cancelled) setRates(r) })
      .catch(() => { /* taxas mostram "—" */ })
    return () => { cancelled = true }
  }, [])

  const indexByKey = new Map(indices.map(i => [i.ticker, i]))
  const loading = indices.length === 0 && rates === null

  return (
    <div className="panel">
      <div className="panel-header">MACRO</div>
      <div className="panel-body">
        {loading ? (
          <div className="panel-placeholder">carregando...</div>
        ) : (
          <div className="macro-list">
            {MACRO_CATALOG.map(entry => {
              const index = entry.kind === 'index' ? indexByKey.get(entry.key) : undefined
              const clickable = entry.kind === 'index' && !!index
              return (
                <div
                  key={entry.key}
                  className={`macro-row${clickable ? ' clickable' : ''}`}
                  onClick={clickable && index
                    ? () => onIndexSelect?.(entry.key, index.price, index.change_pct)
                    : undefined}
                >
                  <span className="macro-label">
                    {entry.label}
                    <span className="macro-help">?
                      <span className="macro-tooltip">{entry.description}</span>
                    </span>
                  </span>
                  <span className="macro-value">{formatValue(entry, index, rates)}</span>
                  {entry.kind === 'index' && index ? (
                    <span className={`macro-change ${index.change_pct >= 0 ? 'positive' : 'negative'}`}>
                      {index.change_pct >= 0 ? '+' : ''}{index.change_pct.toFixed(2)}%
                    </span>
                  ) : (
                    <span className="macro-change" />
                  )}
                </div>
              )
            })}
          </div>
        )}
        {updatedAt && (
          <div className="macro-updated">
            Atualizado: {new Date(updatedAt).toLocaleTimeString('pt-BR')}
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Rodar — confirmar que os testes da MacroPanel passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx vitest run src/components/panels/MacroPanel.test.tsx
```

Expected: 4 PASSED

- [ ] **Step 5: Ligar a MacroPanel no `frontend/src/components/layout/TerminalLayout.tsx`**

Substitua a linha `<MacroPanel />` por:

```tsx
        <MacroPanel
          indices={data?.macro ?? []}
          updatedAt={data?.updated_at}
          onIndexSelect={(ticker, price, change) =>
            setSelectedAsset({ ticker, price, change })
          }
        />
```

- [ ] **Step 6: Remover o bloco da MacroPanel de `frontend/src/components/panels/panels.test.tsx`**

A MacroPanel agora tem seu próprio arquivo de teste e exige props + mock de `fetchRates`. Remova do `panels.test.tsx`:

1. O bloco inteiro:

```tsx
describe('MacroPanel', () => {
  it('renders with MACRO header', () => {
    render(<MacroPanel />)
    expect(screen.getByText('MACRO')).toBeInTheDocument()
  })
})
```

2. O import que ficou sem uso (linha `import { MacroPanel } from './MacroPanel'`).

- [ ] **Step 7: Verificar compilação e rodar a suíte completa do frontend**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend" && npx tsc --noEmit && npx vitest run
```

Expected: sem erros de tipo; 38 passed (35 da Task 8 − 1 macro placeholder removido + 4 MacroPanel novos)

- [ ] **Step 8: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/components/panels/MacroPanel.tsx frontend/src/components/panels/MacroPanel.test.tsx frontend/src/components/layout/TerminalLayout.tsx frontend/src/components/panels/panels.test.tsx
git commit -m "feat: macro panel with indices, rates, tooltips and chart click"
```

---

## Verificação Final

- [ ] **Backend:** `cd backend && .venv/bin/pytest -q` → 30 passed
- [ ] **Frontend:** `cd frontend && npx vitest run` → 38 passed
- [ ] **Tipos:** `cd frontend && npx tsc --noEmit` → sem erros
- [ ] **Teste manual:** subir backend (`uvicorn app.main:app --port 8000`) e frontend (`npm run dev`); confirmar que o painel MACRO mostra os 9 indicadores, que o `?` abre tooltip, que clicar no IBOV/DÓLAR abre o gráfico, e que Selic/CDI/IPCA aparecem com `%`.
