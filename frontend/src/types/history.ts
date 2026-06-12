export type Period = '1D' | '1M' | '3M' | '1A'

export interface OHLCVBar {
  time: string | number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface HistoryResponse {
  ticker: string
  period: Period
  bars: OHLCVBar[]
}
