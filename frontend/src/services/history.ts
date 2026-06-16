import type { HistoryResponse, Period } from '../types/history'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

export async function fetchHistory(ticker: string, period: Period): Promise<HistoryResponse> {
  const res = await fetch(`${API_URL}/history/${encodeURIComponent(ticker)}?period=${period}`)
  if (!res.ok) {
    throw new Error(`Erro ao buscar histórico: ${res.status}`)
  }
  return res.json() as Promise<HistoryResponse>
}
