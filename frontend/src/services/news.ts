import type { NewsResponse } from '../types/news'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'

export async function fetchNews(q?: string): Promise<NewsResponse> {
  const url = q ? `${API_URL}/news?q=${encodeURIComponent(q)}` : `${API_URL}/news`
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Erro ao buscar notícias: ${res.status}`)
  }
  return res.json() as Promise<NewsResponse>
}
