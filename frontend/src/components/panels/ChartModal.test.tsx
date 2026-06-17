import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ChartModal } from './ChartModal'

// lightweight-charts uses canvas — mock in jsdom
vi.mock('lightweight-charts', () => ({
  createChart: vi.fn(() => ({
    addSeries: vi.fn(() => ({
      setData: vi.fn(),
    })),
    subscribeCrosshairMove: vi.fn(),
    timeScale: vi.fn(() => ({ fitContent: vi.fn() })),
    remove: vi.fn(),
  })),
  CandlestickSeries: {},
}))

vi.mock('../../services/history', () => ({
  fetchHistory: vi.fn(),
}))

vi.mock('../../services/news', () => ({ fetchNews: vi.fn() }))

import { fetchHistory } from '../../services/history'
import { fetchNews } from '../../services/news'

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
    vi.mocked(fetchNews).mockResolvedValue({ items: [], query: null })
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

  it('calls onClose when the close button is clicked', () => {
    vi.mocked(fetchHistory).mockResolvedValue(MOCK_BARS)
    const onClose = vi.fn()
    render(<ChartModal ticker="PETR4" price={38.72} change={1.4} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: '✕' }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})
