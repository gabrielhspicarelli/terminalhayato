import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchNews } from './news'
import type { NewsResponse } from '../types/news'

const mockResponse: NewsResponse = {
  items: [{ title: 'X', link: 'http://x', source: 'InfoMoney', published: null }],
  query: null,
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('fetchNews', () => {
  it('fetches the general feed when no query', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    }))
    const result = await fetchNews()
    expect(result).toEqual(mockResponse)
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/news'))
    expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining('?q='))
  })

  it('encodes the query when filtering', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ items: [], query: 'Petrobras SA' }),
    }))
    await fetchNews('Petrobras SA')
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/news?q=Petrobras%20SA'))
  })

  it('throws on non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(fetchNews()).rejects.toThrow('500')
  })
})
