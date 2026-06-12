const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'

export async function addTicker(ticker: string): Promise<void> {
  const res = await fetch(`${API_URL}/watchlist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticker: ticker.toUpperCase() }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { detail?: string }).detail ?? 'Erro ao adicionar ticker')
  }
}

export async function removeTicker(ticker: string): Promise<void> {
  const res = await fetch(`${API_URL}/watchlist/${ticker}`, { method: 'DELETE' })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { detail?: string }).detail ?? 'Erro ao remover ticker')
  }
}

export async function getWatchlist(): Promise<string[]> {
  const res = await fetch(`${API_URL}/watchlist`)
  if (!res.ok) {
    throw new Error('Erro ao obter watchlist')
  }
  const body = await res.json() as { tickers: string[] }
  return body.tickers ?? []
}
