import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MacroPanel } from './MacroPanel'
import type { MacroIndex } from '../../types/macro'

vi.mock('../../services/macro', () => ({ fetchRates: vi.fn() }))
import { fetchRates } from '../../services/macro'

const INDICES: MacroIndex[] = [
  { ticker: '^BVSP', name: '^BVSP', price: 127430, change_pct: 0.31, change_abs: 394, volume: 0, low: 126800, high: 127900, market: 'INTL' },
  { ticker: 'BRL=X', name: 'BRL=X', price: 5.42, change_pct: -0.5, change_abs: -0.03, volume: 0, low: 5.40, high: 5.45, market: 'INTL' },
]

describe('MacroPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fetchRates).mockResolvedValue({
      selic: 10.5, cdi: 10.4, ipca_12m: 4.23, updated_at: '2026-06-16T00:00:00Z',
    })
  })

  it('renders real-time indices from props', () => {
    render(<MacroPanel indices={INDICES} />)
    expect(screen.getByText('IBOV')).toBeInTheDocument()
    expect(screen.getByText('DÓLAR')).toBeInTheDocument()
  })

  it('colors positive and negative variation', () => {
    render(<MacroPanel indices={INDICES} />)
    expect(screen.getByText('+0.31%')).toHaveClass('positive')
    expect(screen.getByText('-0.50%')).toHaveClass('negative')
  })

  it('calls onIndexSelect for an index but not for a rate', async () => {
    const onIndexSelect = vi.fn()
    render(<MacroPanel indices={INDICES} onIndexSelect={onIndexSelect} />)
    fireEvent.click(screen.getByText('IBOV'))
    expect(onIndexSelect).toHaveBeenCalledWith('^BVSP', 127430, 0.31, 'IBOV')
    await waitFor(() => expect(screen.getByText('SELIC')).toBeInTheDocument())
    fireEvent.click(screen.getByText('SELIC'))
    expect(onIndexSelect).toHaveBeenCalledTimes(1)
  })

  it('renders the tooltip description for an indicator', () => {
    render(<MacroPanel indices={INDICES} />)
    expect(screen.getByText(/Principal índice da bolsa brasileira/)).toBeInTheDocument()
  })
})
