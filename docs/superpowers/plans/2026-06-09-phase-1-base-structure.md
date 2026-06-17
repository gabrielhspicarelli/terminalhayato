# Phase 1: Base Structure + Bloomberg Theme — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Monorepo funcional com frontend React (tema Bloomberg escuro, layout 4 painéis) e backend FastAPI (health endpoint), ambos rodando localmente.

**Architecture:** Monorepo com duas pastas raiz — `frontend/` (Vite + React + TypeScript) e `backend/` (Python + FastAPI). O frontend é uma SPA com layout em grid CSS de 4 painéis, tema escuro inspirado no Bloomberg. O backend expõe uma API REST; nesta fase, apenas um endpoint de health check. Comunicação futura via HTTP + WebSocket.

**Tech Stack:** Vite 5, React 18, TypeScript 5, Vitest, React Testing Library, Python 3.11+, FastAPI 0.111, uvicorn, pytest, httpx

---

## Mapa de Arquivos

```
terminal-hayato/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   │   ├── TerminalLayout.tsx       # Grid principal de 4 painéis
│   │   │   │   ├── TerminalLayout.test.tsx  # Testes do layout
│   │   │   │   ├── CommandBar.tsx           # Barra de busca/comando superior
│   │   │   │   └── CommandBar.test.tsx      # Testes da barra
│   │   │   └── panels/
│   │   │       ├── WatchlistPanel.tsx       # Painel esquerdo-superior (placeholder)
│   │   │       ├── ChartPanel.tsx           # Painel direito-superior (placeholder)
│   │   │       ├── NewsPanel.tsx            # Painel esquerdo-inferior (placeholder)
│   │   │       ├── MacroPanel.tsx           # Painel direito-inferior (placeholder)
│   │   │       └── panels.test.tsx          # Testes dos 4 painéis
│   │   ├── styles/
│   │   │   └── theme.css                    # Variáveis CSS do tema Bloomberg
│   │   ├── test-setup.ts                    # Configuração do jest-dom
│   │   ├── App.tsx                          # Raiz da aplicação
│   │   └── main.tsx                         # Entry point do Vite
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts                       # Config do Vite + Vitest
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   └── main.py                          # FastAPI app + health endpoint
│   ├── tests/
│   │   ├── __init__.py
│   │   └── test_health.py                   # Testes do health endpoint
│   └── requirements.txt
└── docs/
    └── superpowers/
        ├── specs/
        └── plans/
```

---

## Task 1: Inicializar o repositório git e estrutura de pastas

**Files:**
- Create: `terminal-hayato/` (raiz do projeto)

- [ ] **Step 1: Criar pasta raiz e inicializar git**

```bash
mkdir -p "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git init
```

Expected: `Initialized empty Git repository in .../Terminal Hayato/.git/`

- [ ] **Step 2: Criar .gitignore**

Criar o arquivo `/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/.gitignore` com:

```
# Python
__pycache__/
*.pyc
*.pyo
.env
venv/
.venv/
*.egg-info/

# Node
node_modules/
dist/
.DS_Store

# Editors
.vscode/
.idea/
*.swp

# Test coverage
coverage/
.coverage
htmlcov/
```

- [ ] **Step 3: Primeiro commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add .gitignore
git commit -m "chore: initialize repository"
```

Expected: `[main (root-commit) ...] chore: initialize repository`

---

## Task 2: Inicializar o frontend (Vite + React + TypeScript)

**Files:**
- Create: `frontend/` (scaffolded pelo Vite)

- [ ] **Step 1: Criar o projeto Vite**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
npm create vite@latest frontend -- --template react-ts
```

Expected: mensagem de sucesso do Vite, pasta `frontend/` criada.

- [ ] **Step 2: Instalar dependências do frontend**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm install
```

Expected: `added N packages` sem erros.

- [ ] **Step 3: Instalar dependências de teste**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm install -D vitest @vitest/ui jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

Expected: sem erros.

- [ ] **Step 4: Configurar Vitest no vite.config.ts**

Substituir o conteúdo de `frontend/vite.config.ts` por:

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    globals: true,
  },
})
```

- [ ] **Step 5: Criar arquivo de setup de testes**

Criar `frontend/src/test-setup.ts`:

```ts
import '@testing-library/jest-dom'
```

- [ ] **Step 6: Atualizar tsconfig.app.json para reconhecer os tipos do jest-dom**

O Vite 5 gera um `tsconfig.app.json`. Abrir esse arquivo e adicionar `"types"` dentro de `"compilerOptions"`:

```json
{
  "compilerOptions": {
    "types": ["@testing-library/jest-dom"]
  }
}
```

Manter todas as outras entradas que já existem em `compilerOptions` — apenas adicionar a linha `"types"`.

- [ ] **Step 7: Adicionar script de teste ao package.json**

Editar `frontend/package.json` para adicionar `"test": "vitest"` e `"test:run": "vitest run"` na seção `scripts`:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "test": "vitest",
    "test:run": "vitest run"
  }
}
```

- [ ] **Step 8: Verificar que o ambiente de teste funciona**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `No test files found` ou `0 tests passed` — sem erros de configuração.

- [ ] **Step 9: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/
git commit -m "chore: initialize frontend with Vite + React + TypeScript + Vitest"
```

---

## Task 3: Inicializar o backend (Python + FastAPI)

**Files:**
- Create: `backend/requirements.txt`
- Create: `backend/app/__init__.py`
- Create: `backend/app/main.py`
- Create: `backend/tests/__init__.py`

- [ ] **Step 1: Criar estrutura de pastas do backend**

```bash
mkdir -p "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/app"
mkdir -p "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/tests"
touch "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/app/__init__.py"
touch "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend/tests/__init__.py"
```

- [ ] **Step 2: Criar ambiente virtual Python**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
python3 -m venv .venv
```

Expected: pasta `.venv/` criada.

- [ ] **Step 3: Criar requirements.txt**

Criar `backend/requirements.txt`:

```
fastapi==0.111.0
uvicorn[standard]==0.29.0
httpx==0.27.0
pytest==8.2.0
pytest-asyncio==0.23.6
```

- [ ] **Step 4: Instalar dependências**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pip install -r requirements.txt
```

Expected: todas instaladas sem erros.

- [ ] **Step 5: Criar app/main.py mínimo (só para os testes não falharem na importação)**

Criar `backend/app/main.py`:

```python
from fastapi import FastAPI

app = FastAPI(title="Terminal Hayato API")
```

- [ ] **Step 6: Verificar que o pytest encontra os testes**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/ -v
```

Expected: `no tests ran` — sem erros de importação.

- [ ] **Step 7: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/
git commit -m "chore: initialize backend with FastAPI + pytest"
```

---

## Task 4: Health endpoint no backend (TDD)

**Files:**
- Create: `backend/tests/test_health.py`
- Modify: `backend/app/main.py`

- [ ] **Step 1: Escrever o teste que vai falhar**

Criar `backend/tests/test_health.py`:

```python
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_returns_200():
    response = client.get("/health")
    assert response.status_code == 200


def test_health_returns_ok_status():
    response = client.get("/health")
    assert response.json() == {"status": "ok"}
```

- [ ] **Step 2: Rodar o teste para confirmar que falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/test_health.py -v
```

Expected: `FAILED tests/test_health.py::test_health_returns_200 - assert 404 == 200`

- [ ] **Step 3: Implementar o endpoint**

Substituir `backend/app/main.py`:

```python
from fastapi import FastAPI

app = FastAPI(title="Terminal Hayato API")


@app.get("/health")
def health():
    return {"status": "ok"}
```

- [ ] **Step 4: Rodar os testes para confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/test_health.py -v
```

Expected:
```
PASSED tests/test_health.py::test_health_returns_200
PASSED tests/test_health.py::test_health_returns_ok_status
2 passed in 0.XXs
```

- [ ] **Step 5: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add backend/
git commit -m "feat: add health check endpoint"
```

---

## Task 5: Tema Bloomberg (CSS)

**Files:**
- Create: `frontend/src/styles/theme.css`
- Modify: `frontend/src/main.tsx`
- Delete: `frontend/src/index.css` (substituído por theme.css)
- Delete: `frontend/src/App.css` (não será usado)

- [ ] **Step 1: Criar o arquivo de tema**

Criar `frontend/src/styles/theme.css`:

```css
/* Bloomberg Terminal Color System */
:root {
  --bg-root: #000000;
  --bg-panel: #0d0d0d;
  --bg-header: #1a1a1a;
  --bg-command: #111111;

  --border-color: #2a2a2a;

  --text-primary: #e8e8e8;
  --text-secondary: #666666;
  --text-label: #999999;

  --accent-orange: #ff6600;
  --positive: #00b300;
  --negative: #cc0000;
  --neutral: #888888;

  --font-mono: 'Courier New', 'Lucida Console', monospace;
  --font-size-base: 13px;
  --font-size-sm: 11px;
  --font-size-lg: 15px;
}

*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html,
body,
#root {
  height: 100%;
  width: 100%;
  overflow: hidden;
  background: var(--bg-root);
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-size: var(--font-size-base);
}

/* Panel base */
.panel {
  display: flex;
  flex-direction: column;
  background: var(--bg-panel);
  overflow: hidden;
}

.panel-header {
  background: var(--bg-header);
  color: var(--accent-orange);
  font-size: var(--font-size-sm);
  font-weight: bold;
  padding: 4px 8px;
  border-bottom: 1px solid var(--border-color);
  letter-spacing: 1px;
}

.panel-body {
  flex: 1;
  padding: 8px;
  overflow-y: auto;
}

.panel-placeholder {
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-size: var(--font-size-sm);
}

/* Command bar */
.command-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--bg-command);
  border-bottom: 1px solid var(--accent-orange);
  padding: 0 12px;
  height: 40px;
}

.command-ticker {
  color: var(--accent-orange);
  font-weight: bold;
  font-size: var(--font-size-lg);
  min-width: 80px;
}

.command-input {
  flex: 1;
  background: transparent;
  border: none;
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-size: var(--font-size-base);
  outline: none;
}

.command-input::placeholder {
  color: var(--text-secondary);
}

.command-time {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}

/* Terminal grid */
.terminal-root {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.terminal-grid {
  display: grid;
  grid-template-columns: 30% 70%;
  grid-template-rows: 60% 40%;
  flex: 1;
  gap: 1px;
  background: var(--border-color);
  overflow: hidden;
}
```

- [ ] **Step 2: Atualizar main.tsx para importar o tema**

Substituir `frontend/src/main.tsx`:

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/theme.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

- [ ] **Step 3: Apagar arquivos de estilo padrão do Vite**

```bash
rm "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend/src/index.css"
rm "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend/src/App.css"
```

- [ ] **Step 4: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/styles/ frontend/src/main.tsx
git rm frontend/src/index.css frontend/src/App.css
git commit -m "feat: add Bloomberg dark theme CSS"
```

---

## Task 6: Componentes de painel placeholder (TDD)

**Files:**
- Create: `frontend/src/components/panels/WatchlistPanel.tsx`
- Create: `frontend/src/components/panels/ChartPanel.tsx`
- Create: `frontend/src/components/panels/NewsPanel.tsx`
- Create: `frontend/src/components/panels/MacroPanel.tsx`
- Create: `frontend/src/components/panels/panels.test.tsx`

- [ ] **Step 1: Escrever testes que vão falhar**

Criar `frontend/src/components/panels/panels.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { WatchlistPanel } from './WatchlistPanel'
import { ChartPanel } from './ChartPanel'
import { NewsPanel } from './NewsPanel'
import { MacroPanel } from './MacroPanel'

describe('WatchlistPanel', () => {
  it('renders with WATCHLIST header', () => {
    render(<WatchlistPanel />)
    expect(screen.getByText('WATCHLIST')).toBeInTheDocument()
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

- [ ] **Step 2: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `FAIL` — `Cannot find module './WatchlistPanel'`

- [ ] **Step 3: Criar WatchlistPanel.tsx**

Criar `frontend/src/components/panels/WatchlistPanel.tsx`:

```tsx
export function WatchlistPanel() {
  return (
    <div className="panel">
      <div className="panel-header">WATCHLIST</div>
      <div className="panel-body panel-placeholder">— em breve —</div>
    </div>
  )
}
```

- [ ] **Step 4: Criar ChartPanel.tsx**

Criar `frontend/src/components/panels/ChartPanel.tsx`:

```tsx
export function ChartPanel() {
  return (
    <div className="panel">
      <div className="panel-header">GRÁFICO</div>
      <div className="panel-body panel-placeholder">— em breve —</div>
    </div>
  )
}
```

- [ ] **Step 5: Criar NewsPanel.tsx**

Criar `frontend/src/components/panels/NewsPanel.tsx`:

```tsx
export function NewsPanel() {
  return (
    <div className="panel">
      <div className="panel-header">NOTÍCIAS</div>
      <div className="panel-body panel-placeholder">— em breve —</div>
    </div>
  )
}
```

- [ ] **Step 6: Criar MacroPanel.tsx**

Criar `frontend/src/components/panels/MacroPanel.tsx`:

```tsx
export function MacroPanel() {
  return (
    <div className="panel">
      <div className="panel-header">MACRO</div>
      <div className="panel-body panel-placeholder">— em breve —</div>
    </div>
  )
}
```

- [ ] **Step 7: Rodar testes para confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected:
```
PASS src/components/panels/panels.test.tsx
4 passed in 0.XXs
```

- [ ] **Step 8: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/components/panels/
git commit -m "feat: add placeholder panel components"
```

---

## Task 7: CommandBar (TDD)

**Files:**
- Create: `frontend/src/components/layout/CommandBar.tsx`
- Create: `frontend/src/components/layout/CommandBar.test.tsx`

- [ ] **Step 1: Escrever o teste que vai falhar**

Criar `frontend/src/components/layout/CommandBar.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect } from 'vitest'
import { CommandBar } from './CommandBar'

describe('CommandBar', () => {
  it('renders search input', () => {
    render(<CommandBar />)
    expect(screen.getByPlaceholderText('Digite um ticker ou comando...')).toBeInTheDocument()
  })

  it('shows typed ticker in the ticker display', async () => {
    const user = userEvent.setup()
    render(<CommandBar />)
    const input = screen.getByPlaceholderText('Digite um ticker ou comando...')
    await user.type(input, 'PETR4')
    expect(screen.getByTestId('command-ticker')).toHaveTextContent('PETR4')
  })

  it('shows TERMINAL when input is empty', () => {
    render(<CommandBar />)
    expect(screen.getByTestId('command-ticker')).toHaveTextContent('TERMINAL')
  })
})
```

- [ ] **Step 2: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `FAIL` — `Cannot find module './CommandBar'`

- [ ] **Step 3: Implementar CommandBar.tsx**

Criar `frontend/src/components/layout/CommandBar.tsx`:

```tsx
import { useState, useEffect } from 'react'

export function CommandBar() {
  const [query, setQuery] = useState('')
  const [time, setTime] = useState(() => new Date().toLocaleTimeString('pt-BR'))

  useEffect(() => {
    const interval = setInterval(() => {
      setTime(new Date().toLocaleTimeString('pt-BR'))
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="command-bar">
      <span className="command-ticker" data-testid="command-ticker">
        {query || 'TERMINAL'}
      </span>
      <input
        type="text"
        className="command-input"
        placeholder="Digite um ticker ou comando..."
        value={query}
        onChange={e => setQuery(e.target.value.toUpperCase())}
      />
      <span className="command-time" data-testid="command-time">
        {time}
      </span>
    </div>
  )
}
```

- [ ] **Step 4: Rodar testes para confirmar que passam**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected:
```
PASS src/components/layout/CommandBar.test.tsx
3 passed
PASS src/components/panels/panels.test.tsx
4 passed
7 passed in total
```

- [ ] **Step 5: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/components/layout/
git commit -m "feat: add CommandBar with ticker display and clock"
```

---

## Task 8: TerminalLayout (TDD)

**Files:**
- Create: `frontend/src/components/layout/TerminalLayout.tsx`
- Create: `frontend/src/components/layout/TerminalLayout.test.tsx`

- [ ] **Step 1: Escrever o teste que vai falhar**

Criar `frontend/src/components/layout/TerminalLayout.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { TerminalLayout } from './TerminalLayout'

describe('TerminalLayout', () => {
  it('renders command bar', () => {
    render(<TerminalLayout />)
    expect(screen.getByPlaceholderText('Digite um ticker ou comando...')).toBeInTheDocument()
  })

  it('renders watchlist panel', () => {
    render(<TerminalLayout />)
    expect(screen.getByText('WATCHLIST')).toBeInTheDocument()
  })

  it('renders chart panel', () => {
    render(<TerminalLayout />)
    expect(screen.getByText('GRÁFICO')).toBeInTheDocument()
  })

  it('renders news panel', () => {
    render(<TerminalLayout />)
    expect(screen.getByText('NOTÍCIAS')).toBeInTheDocument()
  })

  it('renders macro panel', () => {
    render(<TerminalLayout />)
    expect(screen.getByText('MACRO')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Rodar para confirmar falha**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `FAIL` — `Cannot find module './TerminalLayout'`

- [ ] **Step 3: Implementar TerminalLayout.tsx**

Criar `frontend/src/components/layout/TerminalLayout.tsx`:

```tsx
import { CommandBar } from './CommandBar'
import { WatchlistPanel } from '../panels/WatchlistPanel'
import { ChartPanel } from '../panels/ChartPanel'
import { NewsPanel } from '../panels/NewsPanel'
import { MacroPanel } from '../panels/MacroPanel'

export function TerminalLayout() {
  return (
    <div className="terminal-root">
      <header>
        <CommandBar />
      </header>
      <main className="terminal-grid">
        <WatchlistPanel />
        <ChartPanel />
        <NewsPanel />
        <MacroPanel />
      </main>
    </div>
  )
}
```

- [ ] **Step 4: Rodar todos os testes**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected:
```
PASS src/components/layout/TerminalLayout.test.tsx  5 passed
PASS src/components/layout/CommandBar.test.tsx      3 passed
PASS src/components/panels/panels.test.tsx          4 passed
12 passed in total
```

- [ ] **Step 5: Commit**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/components/layout/TerminalLayout.tsx frontend/src/components/layout/TerminalLayout.test.tsx
git commit -m "feat: add TerminalLayout with 4-panel grid"
```

---

## Task 9: Conectar App.tsx e verificar o resultado final

**Files:**
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Substituir App.tsx**

Substituir `frontend/src/App.tsx`:

```tsx
import { TerminalLayout } from './components/layout/TerminalLayout'

export default function App() {
  return <TerminalLayout />
}
```

- [ ] **Step 2: Rodar todos os testes do frontend**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run test:run
```

Expected: `12 passed` — todos os testes passando.

- [ ] **Step 3: Rodar todos os testes do backend**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/pytest tests/ -v
```

Expected:
```
PASSED tests/test_health.py::test_health_returns_200
PASSED tests/test_health.py::test_health_returns_ok_status
2 passed
```

- [ ] **Step 4: Subir o frontend e verificar visualmente**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/frontend"
npm run dev
```

Abrir `http://localhost:5173` no browser. Verificar:
- [ ] Fundo totalmente preto
- [ ] Barra de comando laranja no topo com input e relógio
- [ ] 4 painéis em grid (Watchlist, Gráfico, Notícias, Macro)
- [ ] Headers dos painéis em laranja
- [ ] Fonte monoespaçada em toda a tela

- [ ] **Step 5: Subir o backend e verificar health**

Em outro terminal:

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato/backend"
.venv/bin/uvicorn app.main:app --reload
```

Abrir `http://localhost:8000/health` no browser.
Expected: `{"status":"ok"}`

- [ ] **Step 6: Commit final da fase**

```bash
cd "/Users/gabrielhayatosuzukipicarelli/Terminal Hayato"
git add frontend/src/App.tsx
git commit -m "feat: wire App.tsx — Phase 1 complete"
```

---

## Checklist de conclusão da Fase 1

- [ ] Todos os 12 testes do frontend passando
- [ ] Todos os 2 testes do backend passando
- [ ] Frontend exibe tema Bloomberg (fundo preto, laranja, fonte mono)
- [ ] Layout de 4 painéis renderiza corretamente
- [ ] CommandBar mostra relógio e ticker em tempo real
- [ ] Backend responde `{"status":"ok"}` em `/health`
- [ ] Todos os commits realizados

**Próxima fase:** Fase 2 — Watchlist + cotações em tempo real (brapi.dev + yfinance)
