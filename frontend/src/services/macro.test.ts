import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchRates } from './macro'
import type { MacroRates } from '../types/macro'

const mockRates: MacroRates = {
  selic: 10.5, cdi: 10.4, ipca_12m: 4.23,
  updated_at: '2026-06-16T00:00:00Z',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('fetchRates', () => {
  it('returns parsed rates on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockRates),
    }))
    const result = await fetchRates()
    expect(result).toEqual(mockRates)
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/macro/rates'))
  })

  it('throws on non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(fetchRates()).rejects.toThrow('500')
  })
})
