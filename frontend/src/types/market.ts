import type { MacroIndex } from './macro'

export interface TickerData {
  ticker: string
  name: string
  price: number
  change_pct: number
  change_abs: number
  volume: number
  low: number
  high: number
  market: string
}

export interface MarketUpdate {
  tickers: TickerData[]
  macro?: MacroIndex[]
  updated_at: string
}
