import { useState, useEffect, useRef } from 'react'
import type { MarketUpdate } from '../types/market'

export function useMarketSocket(url: string) {
  const [data, setData] = useState<MarketUpdate | null>(null)
  const [connected, setConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    function connect() {
      const ws = new WebSocket(url)
      wsRef.current = ws

      ws.onopen = () => setConnected(true)

      ws.onmessage = (event: MessageEvent) => {
        try {
          setData(JSON.parse(event.data as string) as MarketUpdate)
        } catch { /* ignore malformed messages */ }
      }

      ws.onclose = () => {
        setConnected(false)
        reconnectRef.current = setTimeout(connect, 5000)
      }

      ws.onerror = () => ws.close()
    }

    connect()

    return () => {
      wsRef.current?.close()
      if (reconnectRef.current) clearTimeout(reconnectRef.current)
    }
  }, [url])

  return { data, connected }
}
