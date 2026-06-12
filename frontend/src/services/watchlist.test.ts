import { describe, it, expect, vi, beforeEach } from 'vitest'
import { addTicker, removeTicker, getWatchlist } from './watchlist'

const BASE = 'http://localhost:8000'

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
  vi.stubEnv('VITE_API_URL', BASE)
})

describe('addTicker', () => {
  it('calls POST /watchlist with uppercase ticker', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{"ticker":"PETR4"}', { status: 201 }))
    await addTicker('petr4')
    expect(fetch).toHaveBeenCalledWith(
      `${BASE}/watchlist`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ ticker: 'PETR4' }) })
    )
  })

  it('throws when response is not ok', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response('{"detail":"Ticker não encontrado"}', { status: 404 })
    )
    await expect(addTicker('INVALID')).rejects.toThrow('Ticker não encontrado')
  })
})

describe('removeTicker', () => {
  it('calls DELETE /watchlist/{ticker}', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 200 }))
    await removeTicker('PETR4')
    expect(fetch).toHaveBeenCalledWith(`${BASE}/watchlist/PETR4`, { method: 'DELETE' })
  })

  it('throws when response is not ok', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 404 }))
    await expect(removeTicker('INVALID')).rejects.toThrow()
  })
})

describe('getWatchlist', () => {
  it('returns array of tickers', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response('{"tickers":["PETR4","VALE3"]}', { status: 200 })
    )
    const result = await getWatchlist()
    expect(result).toEqual(['PETR4', 'VALE3'])
  })

  it('throws when response is not ok', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 500 }))
    await expect(getWatchlist()).rejects.toThrow()
  })
})
