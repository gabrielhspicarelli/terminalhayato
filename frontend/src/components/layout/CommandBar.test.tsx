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
