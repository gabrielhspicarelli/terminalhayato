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
