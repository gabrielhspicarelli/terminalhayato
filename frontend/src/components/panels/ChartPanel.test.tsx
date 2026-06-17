import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ChartPanel } from './ChartPanel'

// lightweight-charts usa canvas — mock no jsdom
vi.mock('lightweight-charts', () => ({
  createChart: vi.fn(() => ({
    addSeries: vi.fn(() => ({ setData: vi.fn() })),
    subscribeCrosshairMove: vi.fn(),
    timeScale: vi.fn(() => ({ fitContent: vi.fn() })),
    remove: vi.fn(),
  })),
  CandlestickSeries: {},
}))

vi.mock('../../services/history', () => ({ fetchHistory: vi.fn() }))
import { fetchHistory } from '../../services/history'

const MOCK_BARS = {
  ticker: 'PETR4',
  period: '1M',
  bars: [{ time: '2026-05-12', open: 37.8, high: 39.1, low: 37.5, close: 38.72, volume: 48200000 }],
}

describe('ChartPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fetchHistory).mockResolvedValue(MOCK_BARS)
  })

  it('shows the GRÁFICO header', () => {
    render(<ChartPanel ticker={null} price={null} change={null} />)
    expect(screen.getByText('GRÁFICO')).toBeInTheDocument()
  })

  it('shows the empty placeholder when no asset is selected', () => {
    render(<ChartPanel ticker={null} price={null} change={null} />)
    expect(screen.getByText(/selecione um ativo/i)).toBeInTheDocument()
  })

  it('renders ticker and price in the header when an asset is selected', () => {
    render(<ChartPanel ticker="PETR4" price={38.72} change={1.4} />)
    expect(screen.getByText('PETR4')).toBeInTheDocument()
    expect(screen.getByText('38.72')).toBeInTheDocument()
  })

  it('shows loading state while fetching', () => {
    vi.mocked(fetchHistory).mockReturnValue(new Promise(() => {})) // never resolves
    render(<ChartPanel ticker="PETR4" price={38.72} change={1.4} />)
    expect(screen.getByText('Carregando...')).toBeInTheDocument()
  })

  it('shows error state when the fetch fails', async () => {
    vi.mocked(fetchHistory).mockRejectedValue(new Error('network error'))
    render(<ChartPanel ticker="PETR4" price={38.72} change={1.4} />)
    await waitFor(() =>
      expect(screen.getByText('Erro ao carregar histórico.')).toBeInTheDocument()
    )
    expect(screen.getByText('Tentar novamente')).toBeInTheDocument()
  })

  it('calls onClose when the ✕ button is clicked', () => {
    const onClose = vi.fn()
    render(<ChartPanel ticker="PETR4" price={38.72} change={1.4} onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: '✕' }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})
