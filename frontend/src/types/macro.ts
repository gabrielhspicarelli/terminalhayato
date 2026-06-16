import type { TickerData } from './market'

// Indicador de tempo real tem o mesmo shape de um ticker da watchlist.
export type MacroIndex = TickerData

export interface MacroRates {
  selic: number | null
  cdi: number | null
  ipca_12m: number | null
  updated_at: string
}

export interface MacroMeta {
  label: string
  description: string
}
