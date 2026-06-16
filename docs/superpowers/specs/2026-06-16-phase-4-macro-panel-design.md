# Phase 4: Painel Macro — Design Spec

**Data:** 2026-06-16
**Status:** Aprovado
**Objetivo:** Preencher o painel MACRO com indicadores de mercado — índices de bolsa, câmbio/cripto (tempo real via WebSocket) e juros/inflação (diário via Banco Central) — com tooltips explicativos e clique abrindo o gráfico candlestick.

---

## 1. Contexto

O terminal já tem a WatchlistPanel (Phase 2, cotações em tempo real por WebSocket) e o ChartModal (Phase 3, candlestick ao clicar num ativo). O painel MACRO ainda mostra "— em breve —". Esta fase o transforma num painel estilo Bloomberg com os principais indicadores macroeconômicos.

O usuário é leigo em finanças e está estudando o mercado — por isso cada indicador tem um tooltip explicando o que é.

---

## 2. Indicadores

Lista fixa de 9 indicadores, em 3 grupos:

| Grupo | Rótulo | Símbolo | Fonte | Atualização |
|---|---|---|---|---|
| Bolsa | IBOV | `^BVSP` | yfinance | tempo real (15s) |
| Bolsa | S&P 500 | `^GSPC` | yfinance | tempo real (15s) |
| Bolsa | NASDAQ | `^IXIC` | yfinance | tempo real (15s) |
| Câmbio | DÓLAR | `BRL=X` | yfinance | tempo real (15s) |
| Câmbio | EURO | `EURBRL=X` | yfinance | tempo real (15s) |
| Cripto | BITCOIN | `BTC-USD` | yfinance | tempo real (15s) |
| Juros | SELIC | série SGS 432 | Banco Central | diário (cache 24h) |
| Juros | CDI | série SGS 12 | Banco Central | diário (cache 24h) |
| Inflação | IPCA (12m) | série SGS 13522 | Banco Central | diário (cache 24h) |

Os 6 primeiros (bolsa/câmbio/cripto) não casam com a regex `_is_b3` (`^[A-Z]{4}\d{1,2}$`), então caem automaticamente no yfinance — nenhuma mudança na lógica de fonte é necessária.

---

## 3. Backend

### 3.1 Tempo real (índices, câmbio, cripto)

Reusa toda a infraestrutura de `market_data`:

**`app/market_data/service.py` (modificar):**
- Adicionar constante `MACRO_TICKERS: list[str]` com os 6 símbolos de tempo real
- Nova função `fetch_macro_prices() -> list[dict]` que itera `MACRO_TICKERS` chamando o `get_price()` existente (mesmo cache em `price_cache`, mesma fonte yfinance)

**`app/market_data/router.py` (modificar):**
- O envio inicial (no `websocket_endpoint`) e o `market_broadcast_loop` passam a incluir o campo `macro`:

```json
{
  "tickers": [...],
  "macro": [
    { "ticker": "^BVSP", "name": "^BVSP", "price": 127430.0, "change_pct": 0.31, "change_abs": 394.2, "volume": 0, "low": 126800.0, "high": 127900.0, "market": "INTL" }
  ],
  "updated_at": "2026-06-16T20:00:00Z"
}
```

O formato de cada item de `macro` é idêntico ao de `tickers` (mesma função `get_price`, mesmo shape do yfinance source). O rótulo amigável (IBOV, DÓLAR...) é responsabilidade do frontend — o backend devolve o símbolo cru.

### 3.2 Diário (Selic, CDI, IPCA)

**`app/macro/__init__.py`** (vazio)

**`app/macro/service.py` (novo):**
- `async def get_rates() -> dict` — busca as 3 séries na API SGS do Banco Central
- URL por série: `https://api.bcb.gov.br/dados/serie/bcdata.sgs.{codigo}/dados/ultimos/1?formato=json` (último valor)
- Cache em memória (variável de módulo) com TTL de 24h — primeira chamada do dia busca, demais retornam o cache
- Em falha de rede de uma série, esse campo vem `null` (as outras continuam)
- Retorno: `{ "selic": 10.5, "cdi": 10.4, "ipca_12m": 4.23, "updated_at": "2026-06-16T..." }`

**`app/macro/router.py` (novo):**
- `router = APIRouter(prefix="/macro", tags=["macro"])`
- `GET /macro/rates` → chama `get_rates()`, retorna o dict

**`app/main.py` (modificar):**
- `from app.macro.router import router as macro_router`
- `app.include_router(macro_router)`

---

## 4. Frontend

### 4.1 Tipos novos — `types/macro.ts`

```ts
import type { TickerData } from './market'

// Item de tempo real é o mesmo shape de TickerData
export type MacroIndex = TickerData

export interface MacroRates {
  selic: number | null
  cdi: number | null
  ipca_12m: number | null
  updated_at: string
}

// Metadados de exibição por símbolo (rótulo + tooltip)
export interface MacroMeta {
  label: string
  description: string
}
```

### 4.2 Catálogo de exibição — `MACRO_CATALOG`

Dicionário fixo no frontend mapeando cada símbolo/série ao rótulo amigável e ao texto do tooltip. Cobre os 9 indicadores. Exemplos:

- `^BVSP` → label "IBOV", desc "Principal índice da bolsa brasileira (B3). Mede o desempenho médio das ações mais negociadas."
- `BRL=X` → label "DÓLAR", desc "Cotação do dólar americano em reais."
- `selic` → label "SELIC", desc "Taxa básica de juros do Brasil, definida pelo Banco Central. Influencia todos os outros juros da economia."
- `cdi` → label "CDI", desc "Taxa média dos empréstimos entre bancos. Referência da maioria dos investimentos de renda fixa."
- `ipca_12m` → label "IPCA (12m)", desc "Índice oficial de inflação do Brasil, acumulado nos últimos 12 meses."

Define também a **ordem** de exibição (bolsa → câmbio/cripto → juros/inflação) e quais são clicáveis (os 6 de tempo real; as taxas não).

### 4.3 Serviço — `services/macro.ts`

```ts
export async function fetchRates(): Promise<MacroRates>
```
Chama `GET ${API_URL}/macro/rates`. Lança erro em resposta não-ok (mesmo padrão de `history.ts`).

### 4.4 Socket único, elevado ao layout

Hoje a `WatchlistPanel` abre o WebSocket internamente (`useMarketSocket`). Se a `MacroPanel` também abrisse o seu, a página teria **duas conexões** ao mesmo `/ws/market` — desperdício e dois timers de reconexão. Por isso o socket sobe um nível: o `TerminalLayout` chama `useMarketSocket` uma vez e distribui os dados aos dois painéis por props.

Atualizar `types/market.ts` para estender a mensagem:

```ts
export interface MarketUpdate {
  tickers: TickerData[]
  macro?: MacroIndex[]   // novo, opcional para compatibilidade
  updated_at: string
}
```

Nenhuma mudança de lógica no hook em si — apenas onde ele é chamado.

### 4.5 Componente — `components/panels/MacroPanel.tsx` (reescrever)

- Props: `indices: MacroIndex[]`, `updatedAt?: string`, `onIndexSelect?: (ticker: string, price: number, change: number) => void`
- Recebe os 6 indicadores de tempo real via prop `indices` (vindos do layout)
- Consome `fetchRates()` (uma vez, no mount) para Selic/CDI/IPCA
- Renderiza os indicadores na ordem do `MACRO_CATALOG`:
  - **Rótulo** amigável + ícone **`?`** com tooltip (hover) usando a `description`
  - **Valor** formatado por tipo: índices sem decimais (`127.430`), câmbio 2 casas (`5,42`), taxas com `% a.a.` / IPCA `%`
  - **Variação%** colorida (verde ≥ 0, vermelho < 0) — só para os de tempo real; taxas não têm variação
- Linhas de índice (tempo real) são clicáveis → `onIndexSelect(ticker, price, change)`; taxas não são clicáveis
- Estados: enquanto `indices` estiver vazio, mostra "carregando..."; se `fetchRates` falhar, as taxas mostram "—"

### 4.6 Componente — `components/panels/WatchlistPanel.tsx` (modificar)

Deixa de chamar `useMarketSocket` internamente. Passa a receber os dados por props:
- Novas props: `tickers: TickerData[]`, `connected: boolean`, `updatedAt?: string` (além do `onTickerSelect` já existente)
- Remove a linha `const { data, connected } = useMarketSocket(WS_URL)` e o cálculo local de `WS_URL`
- O resto do componente (form de adicionar, tabela, indicador de "reconectando") permanece igual, lendo das props

### 4.7 Layout — `components/layout/TerminalLayout.tsx` (modificar)

- Chama `useMarketSocket(WS_URL)` uma única vez (move o cálculo de `WS_URL` para cá)
- Passa `tickers={data?.tickers ?? []}`, `connected`, `updatedAt={data?.updated_at}` para `WatchlistPanel`
- Passa `indices={data?.macro ?? []}`, `updatedAt={data?.updated_at}`, `onIndexSelect` para `MacroPanel`
- `onIndexSelect` aponta para o mesmo `setSelectedAsset` já usado pela watchlist — reusa o ChartModal sem nenhuma mudança nele

### 4.8 Encoding de símbolos no ChartModal

Os símbolos macro contêm caracteres especiais (`^`, `=`). O `fetchHistory` (Phase 3) monta a URL por interpolação direta. **Modificar `services/history.ts`** para envolver o ticker em `encodeURIComponent`, garantindo que `^BVSP` e `BRL=X` cheguem corretos ao backend. O histórico desses símbolos vem do yfinance (não casam `_is_b3`), então funciona sem mudança no backend de history.

O cabeçalho do ChartModal mostra o símbolo cru (ex: `^BVSP`). Aceitável nesta fase — melhorar o rótulo no modal fica fora de escopo.

### 4.9 CSS — `styles/theme.css` (append)

Classes para o painel macro: lista de indicadores, ícone `?`, tooltip (caixa escura posicionada no hover), variação colorida. Reusa variáveis de tema existentes (`--accent-orange`, `--positive`, `--negative`, `--text-secondary`).

---

## 5. Tratamento de Erros

| Situação | Comportamento |
|---|---|
| Banco Central fora do ar (uma série) | Aquele campo vem `null`; painel mostra "—". As outras séries continuam |
| Banco Central fora do ar (tudo) | `fetchRates` retorna campos `null`; bloco de taxas mostra "—" |
| yfinance falha num índice | Índice não vem naquele ciclo; painel mantém o último valor (mesmo comportamento da watchlist) |
| WebSocket cai | Reconexão automática já existente (Phase 2) cobre o painel macro |

---

## 6. Testes

**Backend — `tests/macro/test_macro_router.py` (4):**
- `test_rates_success` — mock do BCB → retorna selic/cdi/ipca_12m
- `test_rates_cache` — segunda chamada dentro de 24h não rebusca (mock chamado 1x)
- `test_rates_source_down` — BCB falha → campos `null`, status 200
- `test_macro_broadcast_shape` — mensagem do WS inclui o campo `macro` com o shape esperado

**Frontend — `MacroPanel.test.tsx` (4):**
- Renderiza os indicadores de tempo real a partir da prop `indices`
- Variação positiva/negativa com a cor certa
- Clique num índice chama `onIndexSelect`; clique numa taxa não dispara nada
- Tooltip (`?`) renderiza a descrição correspondente

**Frontend — `panels.test.tsx` (atualizar):** com o socket elevado ao layout, a `WatchlistPanel` e a `MacroPanel` deixam de chamar `useMarketSocket` e passam a receber dados por props. Os testes existentes (que mockam o hook e renderizam `<WatchlistPanel />` / `<MacroPanel />` sem props) precisam ser ajustados para passar `tickers`/`connected`/`indices` diretamente. O serviço `fetchRates` deve ser mockado nos testes da MacroPanel.

---

## 7. Fora do Escopo

- Rótulo amigável dentro do cabeçalho do ChartModal (mostra símbolo cru)
- Sparkline/mini-gráfico inline no painel
- Configurar quais indicadores aparecem (lista é fixa)
- Histórico das taxas Selic/CDI/IPCA (só valor atual)
- Painel de Notícias (fase futura)
