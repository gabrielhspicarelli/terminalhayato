import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useMarketSocket } from './useMarketSocket'

const MOCK_UPDATE = {
  tickers: [{ ticker: 'PETR4', name: 'Petrobras', price: 37.42, change_pct: 1.24,
    change_abs: 0.46, volume: 12340000, low: 36.80, high: 38.10, market: 'B3' }],
  updated_at: '2026-06-10T14:32:01Z',
}

class MockWebSocket {
  static instances: MockWebSocket[] = []
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  readyState = 0
  url: string
  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
    setTimeout(() => { this.readyState = 1; this.onopen?.() }, 0)
  }
  send() {}
  close() { this.onclose?.() }
}

afterEach(() => { MockWebSocket.instances = [] })

describe('useMarketSocket', () => {
  it('starts disconnected', () => {
    vi.stubGlobal('WebSocket', MockWebSocket)
    const { result } = renderHook(() => useMarketSocket('ws://localhost:8000/ws/market'))
    expect(result.current.connected).toBe(false)
    expect(result.current.data).toBeNull()
  })

  it('sets connected=true when socket opens', async () => {
    vi.stubGlobal('WebSocket', MockWebSocket)
    const { result } = renderHook(() => useMarketSocket('ws://localhost:8000/ws/market'))
    await act(async () => { await new Promise(r => setTimeout(r, 10)) })
    expect(result.current.connected).toBe(true)
  })

  it('parses incoming JSON message', async () => {
    vi.stubGlobal('WebSocket', MockWebSocket)
    const { result } = renderHook(() => useMarketSocket('ws://localhost:8000/ws/market'))
    await act(async () => {
      await new Promise(r => setTimeout(r, 10))
      MockWebSocket.instances[0].onmessage?.({ data: JSON.stringify(MOCK_UPDATE) })
    })
    expect(result.current.data?.tickers[0].ticker).toBe('PETR4')
  })
})
