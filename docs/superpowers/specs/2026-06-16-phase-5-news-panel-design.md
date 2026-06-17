# Phase 5: Painel de Notícias — Design Spec

**Data:** 2026-06-16
**Status:** Aprovado
**Objetivo:** Preencher o painel NOTÍCIAS com manchetes financeiras (Brasil + internacional) via RSS gratuito, geral por padrão e filtrável pelo ativo selecionado — tanto no painel quanto dentro do modal do gráfico.

---

## 1. Contexto

O terminal já tem Watchlist (Phase 2), gráfico candlestick (Phase 3) e painel Macro (Phase 4). O painel NOTÍCIAS ainda mostra "— em breve —". Esta fase o transforma num feed de manchetes financeiras estilo Bloomberg.

Comportamento híbrido: o painel mostra o feed geral do mercado por padrão; ao clicar num ativo da watchlist (que já abre o gráfico), as notícias passam a ser filtradas por aquele ativo — exibidas tanto no painel (com botão para voltar ao geral) quanto numa seção dentro do modal do gráfico.

---

## 2. Fontes

Feeds RSS gratuitos, sem chave de API:
- **InfoMoney** — `https://www.infomoney.com.br/feed/` (Brasil)
- **Yahoo Finance** — `https://finance.yahoo.com/news/rssindex` (internacional)

O backend agrega os dois, normaliza, ordena por data (mais recente primeiro) e limita a 30 manchetes.

> Se um feed específico estiver indisponível de forma persistente na implementação, pode ser substituído por outro feed RSS financeiro equivalente — a arquitetura não depende da fonte específica.

---

## 3. Backend

### 3.1 Estrutura (módulo novo `news`, seguindo o padrão de `history`/`macro`)

```
backend/app/news/
├── __init__.py
├── service.py   # busca/parseia/cacheia feeds; filtra por q
└── router.py    # GET /news?q=
```
`backend/app/main.py` — registra o router.
`backend/requirements.txt` — adiciona `feedparser`.
`backend/tests/news/` — `__init__.py` + `test_news_service.py`.

### 3.2 Endpoint

```
GET /news          → feed geral
GET /news?q=Petrobras → filtrado
```

**Resposta:**
```json
{
  "items": [
    { "title": "Petrobras anuncia...", "link": "https://...", "source": "InfoMoney", "published": "2026-06-16T13:40:00+00:00" }
  ],
  "query": "Petrobras"
}
```
`query` é `null` quando não há filtro.

### 3.3 Serviço (`service.py`)

- `FEEDS: list[tuple[str, str]]` — pares `(source_label, url)` para InfoMoney e Yahoo Finance.
- `async def get_news(q: str | None = None) -> dict`:
  - Se houver cache válido (< 5 min), usa os itens cacheados; senão busca todos os feeds.
  - Busca cada feed com `feedparser` (rodado em executor, pois `feedparser.parse(url)` é síncrono e faz I/O de rede — não pode bloquear o event loop).
  - Normaliza cada entry para `{title, link, source, published}`. `published` em ISO-8601 (a partir de `entry.published_parsed`); se ausente, `None`.
  - Agrega itens de todos os feeds, ordena por `published` desc (itens sem data ao fim), limita a 30.
  - Cacheia a lista agregada (não filtrada) por 5 min em variável de módulo.
  - Se `q` for informado, filtra os itens cujo `title` contém `q` (case-insensitive) e retorna no máximo 30; `query=q`.
  - Se todos os feeds falharem e não houver cache, retorna `{"items": [], "query": q}`.

Padrão de robustez: cada fetch de feed é isolado em `try/except` com log de warning — um feed quebrado não derruba os outros (igual aos módulos existentes). Só cacheia se ao menos um feed retornou itens (evita prender uma falha por 5 min).

### 3.4 Router (`router.py`)

```python
router = APIRouter(prefix="/news", tags=["news"])

@router.get("")
async def news(q: str | None = None) -> dict:
    return await get_news(q)
```

---

## 4. Frontend

### 4.1 Tipos novos — `types/news.ts`

```ts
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

### 4.2 Serviço — `services/news.ts`

- `fetchNews(q?: string): Promise<NewsResponse>` — chama `GET ${API_URL}/news`, adicionando `?q=${encodeURIComponent(q)}` quando `q` é informado. Lança erro em resposta não-ok (mesmo padrão de `history.ts`/`macro.ts`).

### 4.3 Componente — `components/panels/NewsPanel.tsx` (reescrever)

- Props: `selectedName?: string | null`, `onClearFilter?: () => void`
- Estado interno: `items`, `loading`, `error`.
- `useEffect` dependente de `selectedName`: chama `fetchNews(selectedName ?? undefined)`; cancel-guard como no ChartModal. Quando `selectedName` muda (inclusive para `null`), recarrega.
- Cabeçalho: "NOTÍCIAS"; quando `selectedName` está setado, mostra também um botão **"✕ Mercado"** que chama `onClearFilter()`.
- Corpo:
  - `loading` → "carregando..."
  - `error` → "Erro ao carregar notícias." + botão "Tentar novamente" (re-trigger via retryKey)
  - lista vazia → quando filtrado: "sem notícias para [selectedName]"; quando geral: "sem notícias disponíveis"
  - lista → cada item é um link (`<a href={link} target="_blank" rel="noopener noreferrer">`) com título, e uma linha secundária com `source` + horário (`published` formatado em `pt-BR`, ou vazio se `null`).

### 4.4 Modal do gráfico — `components/panels/ChartModal.tsx` (modificar)

- Nova prop opcional: `name?: string | null`.
- Abaixo da área do gráfico, uma seção "NOTÍCIAS" que, quando o modal está aberto, chama `fetchNews(name ?? ticker ?? undefined)` e lista até ~5 manchetes (mesmo formato de link em nova aba). Estados loading/erro/vazio análogos ao NewsPanel, escopados à seção.
- A busca usa o mesmo `cancelled`-guard dos demais effects do modal e dispara quando `ticker` muda.

### 4.5 Layout — `components/layout/TerminalLayout.tsx` (modificar)

- `SelectedAsset` ganha o campo `name: string`.
- `onTickerSelect` (watchlist) e `onIndexSelect` (macro) passam a propagar `name`. A `WatchlistPanel` já tem `t.name`; a `MacroPanel` usa o `label` do catálogo como nome para filtro (ex: "IBOV", "BITCOIN").
- `NewsPanel` recebe `selectedName={selectedAsset?.name ?? null}` e `onClearFilter={() => setSelectedAsset(null)}`.
- `ChartModal` recebe `name={selectedAsset?.name ?? null}`.

> Nota de interação: limpar o filtro de notícias ("✕ Mercado") usa o mesmo `setSelectedAsset(null)` que fecha o modal. Como o modal já estará fechado quando o usuário vê o painel filtrado, isso apenas volta o painel ao feed geral — comportamento desejado.

### 4.6 Assinaturas de props a ajustar

- `WatchlistPanel.onTickerSelect`: passa a `(ticker, price, change, name)`.
- `MacroPanel.onIndexSelect`: passa a `(ticker, price, change, name)`.
Ambos os call-sites no `TerminalLayout` são atualizados para montar `SelectedAsset` com `name`. (As chamadas internas nos componentes incluem o nome: watchlist usa `t.name`; macro usa `entry.label`.)

### 4.7 CSS — `styles/theme.css` (append)

Classes para a lista de notícias: item, título (link), linha de meta (fonte + horário), botão "✕ Mercado", e a seção de notícias do modal. Reusa variáveis de tema existentes.

---

## 5. Tratamento de Erros

| Situação | Comportamento |
|---|---|
| Um feed RSS fora do ar | Usa o(s) outro(s); log de warning |
| Todos os feeds fora do ar, sem cache | `items: []`, status 200 |
| Fetch falha mas há cache válido | Serve o cache |
| Filtro sem resultados | `items: []` → "sem notícias para [nome]" |
| Erro de rede no frontend | "Erro ao carregar notícias" + botão tentar novamente |

---

## 6. Testes

**Backend — `tests/news/test_news_service.py` (4):**
- `test_parse_returns_normalized_items` — `feedparser.parse` mockado → itens com `{title, link, source, published}`
- `test_filter_by_query` — `get_news("Petrobras")` retorna só itens cujo título contém o termo (case-insensitive)
- `test_cache_not_refetched` — segunda chamada dentro de 5 min não rebusca (mock chamado uma vez por feed)
- `test_all_feeds_down_returns_empty` — todos os feeds falham → `{"items": [], "query": None}`

**Frontend — `NewsPanel.test.tsx` (4):**
- Renderiza a lista de manchetes a partir do serviço (mockado)
- Estado vazio mostra a mensagem apropriada
- Com `selectedName`, o botão "✕ Mercado" aparece e chama `onClearFilter`
- Cada manchete é um link com `target="_blank"` e `rel` contendo `noopener`

**Testes existentes a atualizar (efeito das mudanças de assinatura):**
- `panels.test.tsx`: o teste de clique da WatchlistPanel hoje espera `onTickerSelect` chamado com `('PETR4', 37.42, 1.24)`. Com a nova assinatura passa a ser `('PETR4', 37.42, 1.24, 'Petrobras')` — atualizar a asserção (o `MOCK_TICKERS` já tem `name: 'Petrobras'`).
- `MacroPanel.test.tsx`: o teste de clique hoje espera `onIndexSelect` com `('^BVSP', 127430, 0.31)`. Com a nova assinatura passa a ser `('^BVSP', 127430, 0.31, 'IBOV')` — atualizar a asserção (IBOV é o `label` do catálogo).
- `ChartModal.test.tsx`: o modal passa a chamar `fetchNews` ao abrir. O arquivo de teste precisa mockar `../../services/news` (retornando `{items: [], query: null}` por padrão) para não disparar fetch real; os 6 testes existentes continuam válidos.

---

## 7. Fora do Escopo

- Busca livre de notícias por texto digitado
- Notícias por categoria (cripto, macro, etc.)
- Renderizar a matéria dentro do terminal (sempre abre em nova aba)
- Imagens/thumbnails das manchetes
- Filtro por watchlist inteira (filtro é só do ativo clicado)
