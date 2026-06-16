import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchHistory } from './history'
import type { HistoryResponse } from '../types/history'

const mockResponse: HistoryResponse = {
  ticker: 'PETR4',
  period: '1M',
  bars: [
    { time: '2026-05-12', open: 37.80, high: 39.10, low: 37.50, close: 38.72, volume: 48200000 }
  ]
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('fetchHistory', () => {
  it('returns parsed history on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse)
    }))

    const result = await fetchHistory('PETR4', '1M')
    expect(result).toEqual(mockResponse)
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/history/PETR4?period=1M'))
  })

  it('throws on non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 404
    }))

    await expect(fetchHistory('INVALID', '1M')).rejects.toThrow('404')
  })

  it('URL-encodes tickers with special characters', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ticker: '^BVSP', period: '1M', bars: [] }),
    }))
    await fetchHistory('^BVSP', '1M')
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/history/%5EBVSP?period=1M'))
  })
})
