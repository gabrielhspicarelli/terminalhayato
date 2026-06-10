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
