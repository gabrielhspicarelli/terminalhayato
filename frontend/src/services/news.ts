import type { NewsResponse } from '../types/news'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'

export async function fetchNews(q?: string, ticker?: string): Promise<NewsResponse> {
  const parts: string[] = []
  if (q) parts.push(`q=${encodeURIComponent(q)}`)
  if (ticker) parts.push(`ticker=${encodeURIComponent(ticker)}`)
  const url = parts.length ? `${API_URL}/news?${parts.join('&')}` : `${API_URL}/news`
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Erro ao buscar notícias: ${res.status}`)
  }
  return res.json() as Promise<NewsResponse>
}
