import type { MacroRates } from '../types/macro'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'

export async function fetchRates(): Promise<MacroRates> {
  const res = await fetch(`${API_URL}/macro/rates`)
  if (!res.ok) {
    throw new Error(`Erro ao buscar taxas: ${res.status}`)
  }
  return res.json() as Promise<MacroRates>
}
