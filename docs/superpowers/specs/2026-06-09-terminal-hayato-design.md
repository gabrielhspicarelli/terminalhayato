# Terminal Hayato — Design Spec

**Data:** 2026-06-09
**Status:** Aprovado
**Objetivo:** Terminal Bloomberg-like para acompanhamento de mercado financeiro (Brasil + internacional), com base para automação de carteira futura.

---

## 1. Contexto e Objetivo

Terminal web inspirado no Bloomberg, inicialmente para uso pessoal/estudo, com roadmap para produto. Servirá de base para uma carteira automatizada desenvolvida em iterações futuras.

---

## 2. Stack Tecnológica

| Camada | Tecnologia | Motivo |
|---|---|---|
| Frontend | React + TypeScript | Ecossistema rico em libs financeiras |
| Backend | Python + FastAPI | Padrão quant/finança, base para automação |
| Banco de dados | Supabase (PostgreSQL) | Gerenciado, tempo real, auth grátis |
| Deploy frontend | Vercel | Simples, grátis, integra com GitHub |
| Deploy backend | Railway | Suporta Python, plano gratuito |

Em fase de desenvolvimento local, toda a stack roda na máquina do desenvolvedor sem custo.

---

## 3. Arquitetura

```
┌─────────────────────────────────────────────┐
│           FRONTEND (React + TS)             │
│   Painel de mercado | Notícias | Portfólio  │
└─────────────────┬───────────────────────────┘
                  │ HTTP / WebSocket
┌─────────────────▼───────────────────────────┐
│           BACKEND (Python + FastAPI)        │
│   market_data | news | portfolio | macro    │
└────────────┬──────────────┬─────────────────┘
             │              │
┌────────────▼──┐    ┌──────▼──────────────────┐
│   Supabase    │    │     APIs Externas        │
│  (PostgreSQL) │    │  brapi | yfinance        │
│  watchlists   │    │  Alpha Vantage | NewsAPI │
│  cache        │    │  Mais Retorno | RSS      │
└───────────────┘    └─────────────────────────┘
```

**Fluxo de dados:**
1. Frontend solicita dados ao backend via HTTP ou WebSocket
2. Backend verifica cache no Supabase (TTL por tipo de dado)
3. Se cache expirado, busca na API externa e atualiza o cache
4. Cotações em tempo real chegam via WebSocket (conexão persistente)
5. Watchlists e portfólio são lidos/escritos diretamente no Supabase

---

## 4. Módulos

### 4.1 Market Data
- Tabela de cotações em tempo real (B3 + NYSE/NASDAQ)
- Gráfico de candlestick do ativo selecionado
- Variação do dia, volume, mínima e máxima

### 4.2 Watchlist & Portfólio
- Lista de ativos acompanhados pelo usuário
- Posições da carteira: quantidade, preço médio, P&L (lucro/prejuízo)
- Persistido no Supabase — disponível entre sessões

### 4.3 News Feed
- Feed de notícias financeiras filtrado por ativo ou mercado
- Fontes: NewsAPI (internacional) + RSS Valor Econômico / InfoMoney (Brasil)

### 4.4 Macro & Indicadores
- Índices em tempo real: Ibovespa, S&P 500, Nasdaq, Dólar/BRL, Juros
- Indicadores econômicos: IPCA, Selic, PIB

### 4.5 Terminal de Comandos
- Barra de busca superior para navegação por ticker
- Base arquitetural para comandos de automação de carteira no futuro

---

## 5. Layout

```
┌─────────────────────────────────────────────┐
│  [PETR4]  Buscar ativo...          14:32:01 │  ← Barra de comando
├──────────────────┬──────────────────────────┤
│   WATCHLIST      │   GRÁFICO DO ATIVO       │
│   PETR4  +1.2%   │                          │
│   VALE3  -0.5%   │   ▲ candlestick chart    │
│   AAPL   +0.8%   │                          │
├──────────────────┼──────────────────────────┤
│   NOTÍCIAS       │   MACRO / ÍNDICES        │
│   > Petro...     │   IBOV  127.430  +0.3%   │
│   > Fed mantém...│   S&P   5.241    +0.1%   │
└──────────────────┴──────────────────────────┘
```

- Tema escuro (preto Bloomberg)
- Fonte monoespaçada
- Painéis redimensionáveis no futuro

---

## 6. Fontes de Dados

### Brasil
| API | Dados | Custo |
|---|---|---|
| brapi.dev | Cotações B3 em tempo real | Gratuito (15 req/min) |
| Mais Retorno | Fundos, renda fixa, índices | Gratuito (limitado) |
| yfinance (Python) | Histórico B3 | Gratuito |

### Internacional
| API | Dados | Custo |
|---|---|---|
| Alpha Vantage | Cotações, forex, cripto, macro | Gratuito (25 req/dia) |
| yfinance (Python) | Histórico global | Gratuito |
| Polygon.io | Tempo real (delay 15min no free) | Gratuito |

### Notícias
| API | Dados | Custo |
|---|---|---|
| NewsAPI | Notícias financeiras internacionais | Gratuito (100 req/dia) |
| RSS Valor / InfoMoney | Notícias brasileiras | Gratuito |

**Estratégia de cache:** os dados são armazenados em tabelas no Supabase com uma coluna `cached_at`. O backend verifica se `cached_at` está dentro do TTL antes de chamar a API externa. TTLs: cotações = 1 minuto; histórico = 24h; notícias = 15 minutos.

---

## 7. Estrutura de Pastas

```
terminal-hayato/
├── frontend/
│   ├── src/
│   │   ├── components/     # Painéis visuais
│   │   ├── hooks/          # Lógica de busca de dados
│   │   ├── services/       # Comunicação com backend
│   │   └── store/          # Estado global
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── market_data/    # Módulo de cotações
│   │   ├── news/           # Módulo de notícias
│   │   ├── portfolio/      # Módulo de carteira
│   │   ├── macro/          # Módulo de indicadores
│   │   └── main.py
│   └── requirements.txt
│
└── docs/
    └── superpowers/specs/
```

---

## 8. Fases de Desenvolvimento

| Fase | Entrega | Dependências |
|---|---|---|
| 1 | Estrutura base + tema Bloomberg | — |
| 2 | Watchlist + cotações (brapi + yfinance) | Fase 1 |
| 3 | Gráfico de candlestick | Fase 2 |
| 4 | News Feed | Fase 1 |
| 5 | Macro & índices | Fase 1 |
| 6 | Autenticação via Supabase Auth (email/senha) + persistência de watchlist e portfólio | Fases 2–5 |
| 7 | Base da automação de carteira | Fase 6 |

Cada fase segue o ciclo: `discuss → plan → execute → verify`.

---

## 9. Decisões de Arquitetura

- **Monólito modular:** backend organizado em módulos claros desde o início, sem a complexidade de microserviços, mas com fronteiras que permitem extração futura.
- **Python no backend:** escolhido pela compatibilidade futura com bibliotecas quant (Pandas, NumPy, backtrader).
- **Cache no Supabase:** protege os limites das APIs gratuitas e melhora a performance.
- **WebSocket para tempo real:** evita polling (ficar "perguntando" a cada segundo), que esgotaria as cotas das APIs gratuitas.
