# Phase 3: Gráfico de Candlestick — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modal de gráfico candlestick que abre ao clicar num ativo da WatchlistPanel, exibindo dados históricos OHLCV via Lightweight Charts (TradingView).

**Architecture:** Novo endpoint REST `GET /history/{ticker}?period=1M` no FastAPI detecta se o ticker é B3 (brapi.dev) ou internacional (yfinance) e retorna array OHLCV. O frontend instala `lightweight-charts`, cria `ChartModal.tsx` com states de loading/error, e conecta ao WatchlistPanel passando `price` e `change_pct` já disponíveis no WebSocket.

**Tech Stack:** FastAPI + httpx + yfinance (backend); React 19 + TypeScript + lightweight-charts@4 + Vitest (frontend)

---

## Mapa de Arquivos

**Criar:**
- `backend/app/history/__init__.py`
- `backend/app/history/service.py` — detecção de fonte, fetch brapi/yfinance, retorno OHLCV
- `backend/app/history/router.py` — `GET /history/{ticker}`
- `backend/tests/history/__init__.py`
- `backend/tests/history/test_history_router.py`
- `frontend/src/types/history.ts` — tipos `Period`, `OHLCVBar`, `HistoryResponse`
- `frontend/src/services/history.ts` — `fetchHistory(ticker, period)`
- `frontend/src/components/panels/ChartModal.tsx` — modal completo
- `frontend/src/components/panels/ChartModal.test.tsx`

**Modificar:**
- `backend/app/main.py` — registrar `history_router`
- `frontend/src/styles/theme.css` — classes do modal
- `frontend/src/components/panels/WatchlistPanel.tsx` — prop `onTickerSelect` + `onClick` nas linhas
- `frontend/src/components/layout/TerminalLayout.tsx` — estado `selectedAsset` + render `<ChartModal>`

---

## Task 1: Backend — módulo history (scaffold + serviço)

**Files:**
- Create: `backend/app/history/__init__.py`
- Create: `backend/app/history/service.py`
- Create: `backend/tests/history/__init__.py`

- [ ] **Step 1: Criar os arquivos `__init__.py`**

```bash
mkdir -p backend/app/history backend/tests/history
touch backend/app/history/__init__.py backend/tests/history/__init__.py
```

- [ ] **Step 2: Criar `backend/app/history/service.py`**

```python
from __future__ import annotations
import asyncio
import os
import re
from datetime import datetime, timezone

import httpx
import yfinance as yf

_BRAPI_BASE = "https://brapi.dev/api/quote"

_BRAPI_PARAMS: dict[str, tuple[str, str]] = {
    "1M": ("1mo", "1d"),
    "3M": ("3mo", "1d"),
    "1A": ("1y", "1wk"),
}

_YF_PARAMS: dict[str, tuple[str, str]] = {
    "1D": ("1d", "5m"),
    "1M": ("1mo", "1d"),
    "3M": ("3mo", "1d"),
    "1A": ("1y", "1wk"),
}


def _is_b3(ticker: str) -> bool:
    return bool(re.match(r"^[A-Z]{4,6}\d{1,2}$", ticker))


async def _fetch_brapi(ticker: str, period: str) -> list[dict] | None:
    brapi_range, brapi_interval = _BRAPI_PARAMS[period]
    token = os.environ.get("BRAPI_TOKEN", "")
    params: dict[str, str] = {"range": brapi_range, "interval": brapi_interval}
    if token:
        params["token"] = token
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(f"{_BRAPI_BASE}/{ticker}", params=params)
            resp.raise_for_status()
            data = resp.json()
    except Exception:
        return None

    results = data.get("results", [])
    if not results:
        return None
    historical = results[0].get("historicalDataPrice", [])
    if not historical:
        return None

    bars = []
    for h in historical:
        date_str = datetime.fromtimestamp(h["date"], tz=timezone.utc).strftime("%Y-%m-%d")
        bars.append({
            "time": date_str,
            "open": round(float(h.get("open") or 0), 2),
            "high": round(float(h.get("high") or 0), 2),
            "low": round(float(h.get("low") or 0), 2),
            "close": round(float(h.get("close") or 0), 2),
            "volume": int(h.get("volume") or 0),
        })
    return bars or None


def _fetch_yfinance(ticker: str, period: str) -> list[dict] | None:
    yf_period, yf_interval = _YF_PARAMS[period]
    yf_ticker = (ticker + ".SA") if _is_b3(ticker) else ticker
    try:
        df = yf.Ticker(yf_ticker).history(period=yf_period, interval=yf_interval)
    except Exception:
        return None

    if df.empty:
        return None

    bars = []
    for ts, row in df.iterrows():
        time_val: str | int = (
            int(ts.timestamp()) if yf_interval == "5m" else ts.strftime("%Y-%m-%d")
        )
        bars.append({
            "time": time_val,
            "open": round(float(row["Open"]), 2),
            "high": round(float(row["High"]), 2),
            "low": round(float(row["Low"]), 2),
            "close": round(float(row["Close"]), 2),
            "volume": int(row["Volume"]),
        })
    return bars or None


async def get_history(ticker: str, period: str) -> dict | None:
    bars: list[dict] | None = None

    if _is_b3(ticker) and period != "1D":
        bars = await _fetch_brapi(ticker, period)

    if bars is None:
        loop = asyncio.get_running_loop()
        bars = await loop.run_in_executor(None, _fetch_yfinance, ticker, period)

    if not bars:
        return None

    return {"ticker": ticker, "period": period, "bars": bars}
```

- [ ] **Step 3: Verificar sintaxe**

```bash
cd backend && .venv/bin/python3 -m py_compile app/history/service.py && echo "OK"
```

Expected: `OK`

- [ ] **Step 4: Commit**

```bash
git add backend/app/history/ backend/tests/history/__init__.py
git commit -m "feat: add history service (brapi + yfinance OHLCV)"
```

---

## Task 2: Backend — router + registro + testes

**Files:**
- Create: `backend/app/history/router.py`
- Create: `backend/tests/history/test_history_router.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escrever os testes (failing)**

Crie `backend/tests/history/test_history_router.py`:

```python
from __future__ import annotations
from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

_MOCK_B3 = {
    "ticker": "PETR4",
    "period": "1M",
    "bars": [
        {"time": "2026-05-12", "open": 37.80, "high": 39.10,
         "low": 37.50, "close": 38.72, "volume": 48200000},
    ],
}

_MOCK_INTL = {
    "ticker": "AAPL",
    "period": "1M",
    "bars": [
        {"time": "2026-05-12", "open": 195.0, "high": 198.5,
         "low": 194.0, "close": 197.3, "volume": 50000000},
    ],
}


def test_history_b3_ticker_returns_bars():
    with patch("app.history.service.get_history",
               new_callable=AsyncMock, return_value=_MOCK_B3):
        resp = client.get("/history/PETR4?period=1M")
    assert resp.status_code == 200
    body = resp.json()
    assert body["ticker"] == "PETR4"
    assert len(body["bars"]) > 0
    assert "open" in body["bars"][0]


def test_history_international_ticker_returns_bars():
    with patch("app.history.service.get_history",
               new_callable=AsyncMock, return_value=_MOCK_INTL):
        resp = client.get("/history/AAPL?period=1M")
    assert resp.status_code == 200
    body = resp.json()
    assert body["ticker"] == "AAPL"
    assert len(body["bars"]) > 0


def test_history_invalid_ticker_returns_404():
    with patch("app.history.service.get_history",
               new_callable=AsyncMock, return_value=None):
        resp = client.get("/history/XXXX9?period=1M")
    assert resp.status_code == 404
```

- [ ] **Step 2: Rodar os testes — confirmar que falham**

```bash
cd backend && .venv/bin/pytest tests/history/test_history_router.py -v
```

Expected: FAIL (router não existe ainda)

- [ ] **Step 3: Criar `backend/app/history/router.py`**

```python
from __future__ import annotations
from fastapi import APIRouter, HTTPException
from . import service

router = APIRouter(prefix="/history", tags=["history"])

_VALID_PERIODS = {"1D", "1M", "3M", "1A"}


@router.get("/{ticker}")
async def get_history(ticker: str, period: str = "1M"):
    ticker = ticker.upper().strip()
    if period not in _VALID_PERIODS:
        raise HTTPException(status_code=422, detail="period must be one of: 1D, 1M, 3M, 1A")
    result = await service.get_history(ticker, period)
    if result is None:
        raise HTTPException(status_code=404, detail=f"No data found for {ticker}")
    return result
```

- [ ] **Step 4: Registrar o router em `backend/app/main.py`**

Adicione após a linha `from app.market_data.router import router as market_router, market_broadcast_loop`:

```python
from app.history.router import router as history_router
```

E após `app.include_router(market_router)`:

```python
app.include_router(history_router)
```

O arquivo completo fica:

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
from app.history.router import router as history_router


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
app.include_router(history_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
```

- [ ] **Step 5: Rodar os testes — confirmar que passam**

```bash
cd backend && .venv/bin/pytest tests/history/test_history_router.py -v
```

Expected:
```
PASSED tests/history/test_history_router.py::test_history_b3_ticker_returns_bars
PASSED tests/history/test_history_router.py::test_history_international_ticker_returns_bars
PASSED tests/history/test_history_router.py::test_history_invalid_ticker_returns_404
```

- [ ] **Step 6: Rodar a suite completa para garantir que não quebrou nada**

```bash
cd backend && .venv/bin/pytest tests/ -q
```

Expected: todos os testes existentes continuam passando.

- [ ] **Step 7: Commit**

```bash
git add backend/app/history/router.py backend/app/main.py backend/tests/history/test_history_router.py
git commit -m "feat: add GET /history/{ticker} endpoint"
```

---

## Task 3: Frontend — instalar lightweight-charts e criar tipos

**Files:**
- Modify: `frontend/package.json` (via npm install)
- Create: `frontend/src/types/history.ts`

- [ ] **Step 1: Instalar lightweight-charts**

```bash
cd frontend && npm install lightweight-charts@4
```

Expected: `added 1 package` (sem erros)

- [ ] **Step 2: Criar `frontend/src/types/history.ts`**

```typescript
export type Period = '1D' | '1M' | '3M' | '1A'

export interface OHLCVBar {
  time: string | number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface HistoryResponse {
  ticker: string
  period: Period
  bars: OHLCVBar[]
}
```

- [ ] **Step 3: Verificar que TypeScript compila**

```bash
cd frontend && npx tsc --noEmit
```

Expected: sem erros

- [ ] **Step 4: Commit**

```bash
git add frontend/package.json frontend/package-lock.json frontend/src/types/history.ts
git commit -m "feat: add history types and install lightweight-charts"
```

---

## Task 4: Frontend — serviço `fetchHistory`

**Files:**
- Create: `frontend/src/services/history.ts`

- [ ] **Step 1: Escrever o teste (failing)**

Crie `frontend/src/services/history.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchHistory } from './history'

describe('fetchHistory', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('returns HistoryResponse on success', async () => {
    const mockResponse = {
      ticker: 'PETR4',
      period: '1M',
      bars: [{ time: '2026-05-12', open: 37.8, high: 39.1, low: 37.5, close: 38.72, volume: 48200000 }],
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    }))

    const result = await fetchHistory('PETR4', '1M')
    expect(result.ticker).toBe('PETR4')
    expect(result.bars).toHaveLength(1)
    expect(result.bars[0].open).toBe(37.8)
  })

  it('throws on non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
    }))

    await expect(fetchHistory('XXXX9', '1M')).rejects.toThrow('404')
  })
})
```

- [ ] **Step 2: Rodar o teste — confirmar que falha**

```bash
cd frontend && npm run test -- run src/services/history.test.ts
```

Expected: FAIL (módulo não existe ainda)

- [ ] **Step 3: Criar `frontend/src/services/history.ts`**

```typescript
import type { HistoryResponse, Period } from '../types/history'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'

export async function fetchHistory(ticker: string, period: Period): Promise<HistoryResponse> {
  const res = await fetch(`${API_URL}/history/${ticker}?period=${period}`)
  if (!res.ok) {
    throw new Error(`Erro ao buscar histórico: ${res.status}`)
  }
  return res.json() as Promise<HistoryResponse>
}
```

- [ ] **Step 4: Rodar o teste — confirmar que passa**

```bash
cd frontend && npm run test -- run src/services/history.test.ts
```

Expected:
```
✓ returns HistoryResponse on success
✓ throws on non-ok response
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/services/history.ts frontend/src/services/history.test.ts
git commit -m "feat: add fetchHistory service"
```

---

## Task 5: Frontend — CSS do modal

**Files:**
- Modify: `frontend/src/styles/theme.css`

- [ ] **Step 1: Adicionar classes do modal ao final de `theme.css`**

Adicione ao final do arquivo:

```css
/* ── Chart Modal ─────────────────────────────────────────── */
.chart-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.chart-modal {
  background: var(--bg-panel);
  border: 1px solid var(--accent-orange);
  border-radius: 3px;
  width: 82%;
  max-width: 920px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.chart-modal-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 14px;
  background: var(--bg-header);
  border-bottom: 1px solid var(--border-color);
}

.chart-modal-ticker {
  color: var(--accent-orange);
  font-weight: bold;
  font-size: var(--font-size-lg);
  letter-spacing: 1px;
}

.chart-modal-price {
  color: var(--text-primary);
  font-size: var(--font-size-base);
}

.chart-modal-change {
  font-size: var(--font-size-sm);
}

.chart-modal-close {
  margin-left: auto;
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: var(--font-size-lg);
  padding: 0 4px;
  font-family: var(--font-mono);
}

.chart-modal-close:hover { color: var(--negative); }

.chart-modal-ohlcv {
  display: flex;
  gap: 18px;
  padding: 4px 14px;
  font-size: var(--font-size-sm);
  background: var(--bg-header);
  border-bottom: 1px solid var(--border-color);
  color: var(--text-primary);
  min-height: 22px;
  align-items: center;
}

.ohlcv-label { color: var(--text-secondary); margin-right: 2px; }

.ohlcv-hint { color: var(--text-secondary); font-style: italic; }

.chart-modal-periods {
  display: flex;
  gap: 6px;
  padding: 6px 14px;
  background: var(--bg-header);
  border-bottom: 1px solid var(--border-color);
}

.period-btn {
  background: none;
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  padding: 2px 10px;
  border-radius: 2px;
  cursor: pointer;
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
}

.period-btn:hover {
  color: var(--text-primary);
  border-color: var(--text-secondary);
}

.period-btn.active {
  background: var(--accent-orange);
  border-color: var(--accent-orange);
  color: #000;
  font-weight: bold;
}

.chart-modal-body {
  position: relative;
  min-height: 320px;
}

.chart-loading,
.chart-error {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  gap: 10px;
  font-size: var(--font-size-sm);
}

.chart-error button {
  background: none;
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  padding: 4px 14px;
  border-radius: 2px;
  cursor: pointer;
  font-family: var(--font-mono);
}

.chart-error button:hover { color: var(--text-primary); }

/* Linhas da WatchlistPanel ficam clicáveis */
.watchlist-table tbody tr { cursor: pointer; }
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/styles/theme.css
git commit -m "feat: add chart modal CSS classes"
```

---

## Task 6: Frontend — componente ChartModal

**Files:**
- Create: `frontend/src/components/panels/ChartModal.tsx`

- [ ] **Step 1: Criar `frontend/src/components/panels/ChartModal.tsx`**

```tsx
import { useEffect, useRef, useState } from 'react'
import {
  createChart,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type MouseEventParams,
} from 'lightweight-charts'
import { fetchHistory } from '../../services/history'
import type { OHLCVBar, Period } from '../../types/history'

const PERIODS: Period[] = ['1D', '1M', '3M', '1A']

interface Props {
  ticker: string | null
  price: number | null
  change: number | null
  onClose: () => void
}

function formatVolume(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

export function ChartModal({ ticker, price, change, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const [period, setPeriod] = useState<Period>('1M')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hoveredBar, setHoveredBar] = useState<OHLCVBar | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  // Fechar com Esc
  useEffect(() => {
    if (!ticker) return
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [ticker, onClose])

  // Inicializar o gráfico quando o ticker mudar
  useEffect(() => {
    if (!ticker || !containerRef.current) return
    const chart = createChart(containerRef.current, {
      layout: { background: { color: '#0d0d0d' }, textColor: '#999999' },
      grid: { vertLines: { color: '#1a1a1a' }, horzLines: { color: '#1a1a1a' } },
      width: containerRef.current.clientWidth,
      height: 320,
      timeScale: { borderColor: '#2a2a2a' },
      rightPriceScale: { borderColor: '#2a2a2a' },
    })
    const series = chart.addCandlestickSeries({
      upColor: '#00b300',
      downColor: '#cc0000',
      borderUpColor: '#00b300',
      borderDownColor: '#cc0000',
      wickUpColor: '#00b300',
      wickDownColor: '#cc0000',
    })
    chart.subscribeCrosshairMove((param: MouseEventParams) => {
      if (!param.time) { setHoveredBar(null); return }
      const bar = param.seriesData.get(series)
      if (bar && 'open' in bar) setHoveredBar(bar as unknown as OHLCVBar)
    })
    chartRef.current = chart
    seriesRef.current = series
    return () => {
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
    }
  }, [ticker])

  // Carregar dados quando ticker, period ou retryKey mudar
  useEffect(() => {
    if (!ticker || !seriesRef.current) return
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchHistory(ticker, period)
      .then((res) => {
        if (cancelled) return
        seriesRef.current?.setData(res.bars as CandlestickData[])
        chartRef.current?.timeScale().fitContent()
      })
      .catch(() => {
        if (!cancelled) setError('Erro ao carregar histórico.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [ticker, period, retryKey])

  if (!ticker) return null

  const positiveChange = (change ?? 0) >= 0

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose()
  }

  return (
    <div className="chart-modal-overlay" onClick={handleOverlayClick}>
      <div className="chart-modal">
        <div className="chart-modal-header">
          <span className="chart-modal-ticker">{ticker}</span>
          {price !== null && (
            <span className="chart-modal-price">{price.toFixed(2)}</span>
          )}
          {change !== null && (
            <span className={`chart-modal-change ${positiveChange ? 'positive' : 'negative'}`}>
              {positiveChange ? '+' : ''}{change.toFixed(2)}%
            </span>
          )}
          <button className="chart-modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="chart-modal-ohlcv">
          {hoveredBar ? (
            <>
              <span><span className="ohlcv-label">A </span>{hoveredBar.open.toFixed(2)}</span>
              <span><span className="ohlcv-label">MÁX </span>{hoveredBar.high.toFixed(2)}</span>
              <span><span className="ohlcv-label">MÍN </span>{hoveredBar.low.toFixed(2)}</span>
              <span><span className="ohlcv-label">FCH </span>{hoveredBar.close.toFixed(2)}</span>
              <span><span className="ohlcv-label">VOL </span>{formatVolume(hoveredBar.volume)}</span>
            </>
          ) : (
            <span className="ohlcv-hint">Passe o mouse sobre o gráfico</span>
          )}
        </div>

        <div className="chart-modal-periods">
          {PERIODS.map((p) => (
            <button
              key={p}
              className={`period-btn${p === period ? ' active' : ''}`}
              onClick={() => { setPeriod(p); setHoveredBar(null) }}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="chart-modal-body">
          {loading && <div className="chart-loading">Carregando...</div>}
          {error && !loading && (
            <div className="chart-error">
              <span>{error}</span>
              <button onClick={() => setRetryKey((k) => k + 1)}>Tentar novamente</button>
            </div>
          )}
          <div ref={containerRef} style={{ visibility: loading || !!error ? 'hidden' : 'visible' }} />
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verificar que TypeScript compila sem erros**

```bash
cd frontend && npx tsc --noEmit
```

Expected: sem erros

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/panels/ChartModal.tsx
git commit -m "feat: add ChartModal component with candlestick chart"
```

---

## Task 7: Frontend — conectar WatchlistPanel e TerminalLayout

**Files:**
- Modify: `frontend/src/components/panels/WatchlistPanel.tsx`
- Modify: `frontend/src/components/layout/TerminalLayout.tsx`

- [ ] **Step 1: Atualizar `WatchlistPanel.tsx`**

Adicionar a prop `onTickerSelect` e `onClick` nas linhas da tabela.

Substitua a assinatura da função:

```tsx
// DE:
export function WatchlistPanel() {

// PARA:
interface WatchlistPanelProps {
  onTickerSelect?: (ticker: string, price: number, change: number) => void
}

export function WatchlistPanel({ onTickerSelect }: WatchlistPanelProps) {
```

Substitua o `<tr>` do mapa:

```tsx
// DE:
              {tickers.map(t => (
                <tr key={t.ticker}>

// PARA:
              {tickers.map(t => (
                <tr
                  key={t.ticker}
                  onClick={() => onTickerSelect?.(t.ticker, t.price, t.change_pct)}
                >
```

- [ ] **Step 2: Atualizar `TerminalLayout.tsx`**

```tsx
import { useState } from 'react'
import { CommandBar } from './CommandBar'
import { WatchlistPanel } from '../panels/WatchlistPanel'
import { ChartPanel } from '../panels/ChartPanel'
import { NewsPanel } from '../panels/NewsPanel'
import { MacroPanel } from '../panels/MacroPanel'
import { ChartModal } from '../panels/ChartModal'

interface SelectedAsset {
  ticker: string
  price: number
  change: number
}

export function TerminalLayout() {
  const [selectedAsset, setSelectedAsset] = useState<SelectedAsset | null>(null)

  return (
    <div className="terminal-root">
      <header>
        <CommandBar />
      </header>
      <main className="terminal-grid">
        <WatchlistPanel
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

- [ ] **Step 3: Verificar que TypeScript compila**

```bash
cd frontend && npx tsc --noEmit
```

Expected: sem erros

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/panels/WatchlistPanel.tsx \
        frontend/src/components/layout/TerminalLayout.tsx
git commit -m "feat: wire ChartModal to WatchlistPanel click"
```

---

## Task 8: Frontend — testes do ChartModal

**Files:**
- Create: `frontend/src/components/panels/ChartModal.test.tsx`

- [ ] **Step 1: Criar `frontend/src/components/panels/ChartModal.test.tsx`**

```tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ChartModal } from './ChartModal'

// lightweight-charts usa canvas — mock no jsdom
vi.mock('lightweight-charts', () => ({
  createChart: vi.fn(() => ({
    addCandlestickSeries: vi.fn(() => ({
      setData: vi.fn(),
    })),
    subscribeCrosshairMove: vi.fn(),
    timeScale: vi.fn(() => ({ fitContent: vi.fn() })),
    remove: vi.fn(),
  })),
}))

vi.mock('../../services/history', () => ({
  fetchHistory: vi.fn(),
}))

import { fetchHistory } from '../../services/history'

const MOCK_BARS = {
  ticker: 'PETR4',
  period: '1M',
  bars: [
    { time: '2026-05-12', open: 37.8, high: 39.1, low: 37.5, close: 38.72, volume: 48200000 },
  ],
}

describe('ChartModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders null when ticker is null', () => {
    const { container } = render(
      <ChartModal ticker={null} price={null} change={null} onClose={vi.fn()} />
    )
    expect(container.firstChild).toBeNull()
  })

  it('shows loading state while fetching', async () => {
    vi.mocked(fetchHistory).mockReturnValue(new Promise(() => {})) // never resolves
    render(<ChartModal ticker="PETR4" price={38.72} change={1.4} onClose={vi.fn()} />)
    expect(screen.getByText('Carregando...')).toBeInTheDocument()
  })

  it('renders ticker and price in header', async () => {
    vi.mocked(fetchHistory).mockResolvedValue(MOCK_BARS)
    render(<ChartModal ticker="PETR4" price={38.72} change={1.4} onClose={vi.fn()} />)
    expect(screen.getByText('PETR4')).toBeInTheDocument()
    expect(screen.getByText('38.72')).toBeInTheDocument()
  })

  it('shows error state when fetch fails', async () => {
    vi.mocked(fetchHistory).mockRejectedValue(new Error('network error'))
    render(<ChartModal ticker="PETR4" price={38.72} change={1.4} onClose={vi.fn()} />)
    await waitFor(() =>
      expect(screen.getByText('Erro ao carregar histórico.')).toBeInTheDocument()
    )
    expect(screen.getByText('Tentar novamente')).toBeInTheDocument()
  })

  it('calls onClose when Esc is pressed', () => {
    vi.mocked(fetchHistory).mockResolvedValue(MOCK_BARS)
    const onClose = vi.fn()
    render(<ChartModal ticker="PETR4" price={38.72} change={1.4} onClose={onClose} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('calls onClose when overlay is clicked', () => {
    vi.mocked(fetchHistory).mockResolvedValue(MOCK_BARS)
    const onClose = vi.fn()
    render(<ChartModal ticker="PETR4" price={38.72} change={1.4} onClose={onClose} />)
    const overlay = document.querySelector('.chart-modal-overlay') as HTMLElement
    fireEvent.click(overlay)
    expect(onClose).toHaveBeenCalledOnce()
  })
})
```

- [ ] **Step 2: Rodar os testes**

```bash
cd frontend && npm run test -- run src/components/panels/ChartModal.test.tsx
```

Expected:
```
✓ renders null when ticker is null
✓ shows loading state while fetching
✓ renders ticker and price in header
✓ shows error state when fetch fails
✓ calls onClose when Esc is pressed
✓ calls onClose when overlay is clicked
```

- [ ] **Step 3: Rodar todos os testes frontend**

```bash
cd frontend && npm run test:run
```

Expected: todos passando

- [ ] **Step 4: Commit final**

```bash
git add frontend/src/components/panels/ChartModal.test.tsx
git commit -m "feat: WatchlistPanel candlestick modal — Phase 3 complete"
```
