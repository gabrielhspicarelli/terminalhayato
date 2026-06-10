# Phase 2: Watchlist + Cotações em Tempo Real — Design Spec

**Data:** 2026-06-10
**Status:** Aprovado
**Depende de:** Phase 1 (base structure) — completa
**Objetivo:** WatchlistPanel funcional com cotações em tempo real via WebSocket, adição/remoção de tickers persistida no Supabase, dados de B3 e mercado internacional.

---

## 1. Contexto

Fase 1 entregou a estrutura base do terminal (layout, tema, componentes placeholder). A Fase 2 substitui o `WatchlistPanel` placeholder por dados reais: preços atualizados a cada 15 segundos via WebSocket, watchlist persistida no Supabase, e dados vindos de brapi.dev (B3) e yfinance (internacional).

**Pré-requisito de setup:** criar conta e projeto gratuito em supabase.com antes de iniciar a implementação. As credenciais (URL e anon key) serão configuradas via variáveis de ambiente.

---

## 2. Arquitetura e Fluxo de Dados

```
Frontend                    Backend                    Externo
──────────────────────────────────────────────────────────────
WatchlistPanel
  └─ useMarketSocket ─────── ws://.../ws/market ─┐
                                                  │ loop 15s
CommandBar-area do painel                         ▼
  └─ watchlist.ts ─────────── POST /watchlist ──► market_data/
                               DELETE /watchlist    service.py
                                    │                  │
                              watchlist/               ├─► brapi.dev (B3)
                              service.py               └─► yfinance (intl)
                                   │
                              Supabase ◄──────────────────────
                         ┌──────────────────┐
                         │ tabela watchlist  │  tickers salvos
                         │ tabela price_cache│  preços em cache
                         └──────────────────┘
```

**Fluxo:**
1. Usuário digita ticker no input do WatchlistPanel → frontend chama `POST /watchlist`
2. Backend valida e salva ticker no Supabase (`watchlist` table)
3. WebSocket loop (a cada 15s): backend lê tickers do Supabase → busca preços nas APIs externas → salva em `price_cache` → envia JSON atualizado a todos os clientes conectados
4. `WatchlistPanel` recebe o update via WebSocket e re-renderiza a tabela
5. Se o preço já estiver no cache com menos de 1 minuto, usa o cache e não chama a API externa

---

## 3. Módulos do Backend

```
backend/app/
├── market_data/
│   ├── __init__.py
│   ├── router.py        # WebSocket endpoint: /ws/market + ConnectionManager (rastreia clientes)
│   ├── service.py       # loop 15s: lê watchlist → busca preços → cache → broadcast
│   └── sources/
│       ├── __init__.py
│       ├── brapi.py         # fetch B3 via brapi.dev API
│       └── yfinance_source.py  # fetch internacional via yfinance lib (nome evita conflito)
├── watchlist/
│   ├── __init__.py
│   ├── router.py        # GET /watchlist, POST /watchlist, DELETE /watchlist/{ticker}
│   └── service.py       # CRUD no Supabase via supabase-py
└── main.py              # registra os novos routers
```

**Novas dependências Python:**
```
supabase==2.4.0
yfinance==0.2.38
httpx==0.27.0         # já existe, usado para brapi.dev
```

---

## 4. Componentes do Frontend

```
frontend/src/
├── services/
│   ├── supabase.ts          # cliente Supabase (URL + anon key via env)
│   └── watchlist.ts         # add(ticker), remove(ticker) via REST API
├── hooks/
│   └── useMarketSocket.ts   # WebSocket hook: conecta, recebe TickerData[], reconecta em 5s
└── components/panels/
    └── WatchlistPanel.tsx   # tabela real com preços, input para adicionar ticker
```

---

## 5. Contratos de Dados

**JSON enviado pelo WebSocket ao frontend:**
```json
{
  "tickers": [
    {
      "ticker": "PETR4",
      "name": "Petrobras PN",
      "price": 37.42,
      "change_pct": 1.24,
      "change_abs": 0.46,
      "volume": 12340000,
      "low": 36.80,
      "high": 38.10,
      "market": "B3"
    }
  ],
  "updated_at": "2026-06-10T14:32:01Z"
}
```

**TypeScript type no frontend:**
```ts
interface TickerData {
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

interface MarketUpdate {
  tickers: TickerData[]
  updated_at: string
}
```

---

## 6. Tabelas Supabase

```sql
-- Tickers da watchlist (sem user_id por enquanto — Phase 6 adiciona auth)
CREATE TABLE watchlist (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  ticker text NOT NULL UNIQUE,
  name text,
  created_at timestamptz DEFAULT now()
);

-- Cache de preços (TTL: 1 minuto)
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

---

## 7. Layout do WatchlistPanel

```
┌─ WATCHLIST ───────────────────────────────────────────────────┐
│ Digite ticker e Enter: [________]                             │
├──────────┬──────────┬─────────┬──────────┬────────────────────┤
│ TICKER   │  PREÇO   │  DIA%   │  VOLUME  │   MÍN / MÁX       │
├──────────┼──────────┼─────────┼──────────┼────────────────────┤
│ PETR4    │  37.42   │ +1.24%  │  12.3M   │  36.80 / 38.10    │
│ VALE3    │  68.10   │ -0.52%  │   8.1M   │  67.50 / 69.20    │
│ AAPL     │ 213.50   │ +0.83%  │  45.2M   │ 211.10 / 214.80   │
└──────────┴──────────┴─────────┴──────────┴────────────────────┘
  Atualizado: 14:32:01
```

- Variação positiva: cor `--positive` (verde)
- Variação negativa: cor `--negative` (vermelho)
- Variação zero: cor `--neutral` (cinza)
- Ticker pode ser removido com clique no ícone `×` ao lado
- Linha de rodapé exibe `updated_at` do último WebSocket update

---

## 8. Tratamento de Erros

| Cenário | Comportamento |
|---|---|
| API externa fora do ar | Usa cache do Supabase se disponível; exibe aviso "dados atrasados" no painel |
| Ticker inválido (não encontrado) | Backend retorna 404; frontend exibe toast "ticker não encontrado" |
| WebSocket desconectado | Frontend tenta reconectar automaticamente a cada 5s |
| Supabase indisponível | Backend retorna 503; frontend exibe "serviço indisponível" no painel |
| Watchlist vazia | WatchlistPanel exibe mensagem "adicione um ticker para começar" |

---

## 9. Variáveis de Ambiente

**Backend** (`backend/.env`):
```
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_KEY=eyJ...  # service role key (apenas no backend)
BRAPI_TOKEN=                  # opcional, aumenta limite do brapi.dev
```

**Frontend** (`frontend/.env.local`):
```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...  # anon/public key (segura no frontend)
VITE_API_URL=http://localhost:8000
```

---

## 10. Estratégia de Testes

**Backend:**
- `test_brapi.py` — mock HTTP, verifica parse correto da resposta da brapi.dev
- `test_yfinance_source.py` — mock yfinance lib, verifica parse correto
- `test_market_service.py` — lógica de cache (usa cache se < 1min, chama API se expirado)
- `test_watchlist_router.py` — GET/POST/DELETE com Supabase mockado
- `test_websocket.py` — conexão WebSocket recebe mensagem com formato correto

**Frontend:**
- `useMarketSocket.test.ts` — mock WebSocket server, verifica parsing de mensagens e reconexão
- `WatchlistPanel.test.tsx` — renderiza tickers, exibe cores corretas, input adiciona ticker
- `watchlist.test.ts` — serviço de add/remove chama endpoints corretos

---

## 11. Fases de Implementação (ordem)

1. Configurar Supabase: criar projeto, criar tabelas, configurar `.env`
2. Backend: instalar dependências, criar módulo `watchlist` com CRUD
3. Backend: criar módulo `market_data` com fontes brapi + yfinance
4. Backend: WebSocket endpoint + loop de broadcast
5. Frontend: cliente Supabase + serviço watchlist
6. Frontend: hook `useMarketSocket`
7. Frontend: `WatchlistPanel` com dados reais
8. Testes end-to-end: verificar fluxo completo
