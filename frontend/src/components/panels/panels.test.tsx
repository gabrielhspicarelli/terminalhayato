import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { WatchlistPanel } from './WatchlistPanel'
import { ChartPanel } from './ChartPanel'
import { NewsPanel } from './NewsPanel'
import { MacroPanel } from './MacroPanel'
import type { MarketUpdate } from '../../types/market'

vi.mock('../../hooks/useMarketSocket', () => ({
  useMarketSocket: vi.fn(),
}))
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
