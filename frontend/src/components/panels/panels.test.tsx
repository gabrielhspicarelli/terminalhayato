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
