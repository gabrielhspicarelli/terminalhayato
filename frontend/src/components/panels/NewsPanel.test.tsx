import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NewsPanel } from './NewsPanel'

vi.mock('../../services/news', () => ({ fetchNews: vi.fn() }))
import { fetchNews } from '../../services/news'

const ITEMS = [
  { title: 'Petrobras anuncia dividendos', link: 'https://ex.com/1', source: 'InfoMoney', published: '2026-06-16T13:40:00Z' },
]

describe('NewsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fetchNews).mockResolvedValue({ items: ITEMS, query: null })
  })

  it('renders headlines from the service', async () => {
    render(<NewsPanel />)
    await waitFor(() => expect(screen.getByText('Petrobras anuncia dividendos')).toBeInTheDocument())
  })

  it('shows empty message when no items', async () => {
    vi.mocked(fetchNews).mockResolvedValue({ items: [], query: null })
    render(<NewsPanel />)
    await waitFor(() => expect(screen.getByText(/sem notícias disponíveis/i)).toBeInTheDocument())
  })

  it('shows clear-filter button and calls onClearFilter when filtered', async () => {
    const onClearFilter = vi.fn()
    vi.mocked(fetchNews).mockResolvedValue({ items: ITEMS, query: 'Petrobras' })
    render(<NewsPanel selectedName="Petrobras" onClearFilter={onClearFilter} />)
    const btn = await screen.findByText(/Mercado/)
    fireEvent.click(btn)
    expect(onClearFilter).toHaveBeenCalled()
  })

  it('opens each headline in a new tab', async () => {
    render(<NewsPanel />)
    const link = await screen.findByText('Petrobras anuncia dividendos')
    const anchor = link.closest('a')
    expect(anchor).toHaveAttribute('target', '_blank')
    expect(anchor?.getAttribute('rel')).toContain('noopener')
  })
})
