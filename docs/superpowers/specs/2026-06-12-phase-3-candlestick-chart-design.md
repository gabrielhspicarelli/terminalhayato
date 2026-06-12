# Phase 3: Gráfico de Candlestick — Design Spec

**Data:** 2026-06-12
**Status:** Aprovado
**Objetivo:** Modal de gráfico candlestick com dados históricos OHLCV, ativado ao clicar em qualquer ativo da WatchlistPanel.

---

## 1. Contexto

Com a WatchlistPanel exibindo cotações em tempo real (Phase 2), o próximo passo natural é permitir que o usuário veja o histórico de preços de um ativo. O gráfico de candlestick é o formato padrão para análise técnica e é central no estilo Bloomberg que o terminal busca replicar.

---

## 2. Fluxo de Dados

1. Usuário clica numa linha da WatchlistPanel
2. `WatchlistPanel` dispara `onTickerSelect(ticker)` para o componente pai
3. Layout principal armazena `selectedTicker` em estado local
4. `ChartModal` renderiza quando `selectedTicker !== null`
5. `ChartModal` chama `fetchHistory(ticker, period)` → `GET /history/{ticker}?period=1M`
6. Backend detecta fonte (B3 ou internacional), busca histórico, retorna array OHLCV
7. Lightweight Charts recebe os dados e renderiza o candlestick
8. Fechar o modal (✕, Esc, ou clique no overlay) zera `selectedTicker`

---

## 3. Backend

### 3.1 Estrutura

```
backend/app/history/
├── __init__.py
├── router.py       # GET /history/{ticker}?period=1D|1M|3M|1A
└── service.py      # lógica de detecção de fonte + fetch
```

`backend/app/main.py` — registrar o novo router.

`backend/tests/history/`
```
├── __init__.py
└── test_history_router.py
```

### 3.2 Endpoint

```
GET /history/{ticker}?period=1M
```

**Parâmetros:**
- `ticker` — string, ex: `PETR4`, `AAPL`
- `period` — `1D` | `1M` | `3M` | `1A` (default: `1M`)

**Resposta:**
```json
{
  "ticker": "PETR4",
  "period": "1M",
  "bars": [
    { "time": "2026-05-12", "open": 37.80, "high": 39.10, "low": 37.50, "close": 38.72, "volume": 48200000 }
  ]
}
```

Para período `1D`, `time` é timestamp Unix (segundos) em vez de string de data — formato que Lightweight Charts exige para séries intraday.

### 3.3 Detecção de Fonte

| Padrão do ticker | Fonte | Exemplo |
|---|---|---|
| `^[A-Z]{4,6}\d{1,2}$` | brapi.dev | PETR4, VALE3, BOVA11 |
| Qualquer outro | yfinance | AAPL, MSFT, BTC-USD |

### 3.4 Mapeamento de Períodos e Intervalos

| Período | Intervalo de candle | Fonte B3 | Fonte Internacional |
|---|---|---|---|
| 1D | 5 minutos | yfinance (brapi não tem intraday grátis) | yfinance |
| 1M | Diário | brapi.dev | yfinance |
| 3M | Diário | brapi.dev | yfinance |
| 1A | Semanal | brapi.dev | yfinance |

Para período `1D` de ativos B3, usa yfinance com sufixo `.SA` (ex: `PETR4.SA`).

---

## 4. Frontend

### 4.1 Arquivos Novos

**`frontend/src/types/history.ts`**
```ts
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

**`frontend/src/services/history.ts`**
- `fetchHistory(ticker: string, period: Period): Promise<HistoryResponse>`
- Chama `GET /history/{ticker}?period={period}`
- Lança erro em resposta não-ok

**`frontend/src/components/panels/ChartModal.tsx`**
- Props: `ticker: string | null`, `price: number | null`, `change: number | null`, `onClose: () => void`
- Renderiza `null` quando `ticker` é `null`
- `price` e `change` vêm dos dados do WebSocket já disponíveis no WatchlistPanel (evita chamada extra)
- Estrutura:
  - Overlay escuro com `onClick` no overlay → `onClose()`
  - Modal centralizado com borda amarela Bloomberg (`#f0c040`)
  - **Header:** ticker (amarelo), preço atual (de `price`), variação do dia em % (de `change`, verde/vermelho)
  - **Linha OHLCV:** Abertura / Máx / Mín / Fechamento / Volume do candle sob o cursor (via `subscribeCrosshairMove` do Lightweight Charts)
  - **Seletor de período:** 1D / 1M / 3M / 1A — botão ativo com fundo `#f0c040`
  - **Área do gráfico:** Lightweight Charts `CandlestickSeries`, tema escuro, responsivo
  - Listener de teclado para fechar com Esc

### 4.2 Arquivos Modificados

**`frontend/src/components/panels/WatchlistPanel.tsx`**
- Adicionar prop `onTickerSelect?: (ticker: string, price: number | null, change: number | null) => void`
- Adicionar `onClick={() => onTickerSelect?.(ticker, price, change)}` em cada linha da tabela
- Cursor pointer nas linhas

**`frontend/src/App.tsx`** (ou componente de layout principal)
- Estado `selectedAsset: { ticker: string; price: number | null; change: number | null } | null`
- Passar `onTickerSelect={(ticker, price, change) => setSelectedAsset({ ticker, price, change })}` para `WatchlistPanel`
- Renderizar `<ChartModal ticker={selectedAsset?.ticker ?? null} price={selectedAsset?.price ?? null} change={selectedAsset?.change ?? null} onClose={() => setSelectedAsset(null)} />`

### 4.3 Dependência

```bash
npm install lightweight-charts
```

---

## 5. Error Handling

| Situação | Comportamento |
|---|---|
| Carregando | Spinner/skeleton na área do gráfico |
| Ticker sem dados | Mensagem inline: "Dados indisponíveis para [TICKER]" |
| Erro de rede / 500 | Mensagem: "Erro ao carregar histórico." + botão Tentar novamente |
| Modal aberto | Fecha com ✕, Esc, ou clique no overlay |

---

## 6. Testes

**Backend — `tests/history/test_history_router.py`:**
- `test_history_b3_ticker` — PETR4, período 1M → resposta com array de bars
- `test_history_international_ticker` — AAPL, período 1M → resposta com array de bars
- `test_history_invalid_ticker` — ticker inválido → 404

**Frontend — `ChartModal.test.tsx`:**
- Renderiza estado de loading corretamente
- Renderiza gráfico quando dados chegam (mock do serviço)
- Renderiza estado de erro quando serviço falha
- Fecha ao pressionar Esc

---

## 7. Fora do Escopo

- Volume como sub-gráfico separado (pode entrar numa fase futura)
- Indicadores técnicos (médias móveis, RSI, etc.)
- Comparação entre ativos
- Dados intraday para B3 via brapi.dev (não disponível no plano gratuito)
