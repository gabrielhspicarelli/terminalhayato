import { useEffect, useRef, useState } from 'react'
import {
  createChart,
  CandlestickSeries,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type MouseEventParams,
} from 'lightweight-charts'
import { fetchHistory } from '../../services/history'
import type { OHLCVBar, Period } from '../../types/history'

const PERIODS: Period[] = ['1D', '1M', '3M', '1A']

interface ChartPanelProps {
  ticker?: string | null
  price?: number | null
  change?: number | null
  onClose?: () => void
}

function formatVolume(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

export function ChartPanel({ ticker, price, change, onClose }: ChartPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const [period, setPeriod] = useState<Period>('1M')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hoveredBar, setHoveredBar] = useState<OHLCVBar | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  // Initialize chart when ticker changes
  useEffect(() => {
    if (!ticker || !containerRef.current) return
    const chart = createChart(containerRef.current, {
      layout: { background: { color: '#0d0d0d' }, textColor: '#999999' },
      grid: { vertLines: { color: '#1a1a1a' }, horzLines: { color: '#1a1a1a' } },
      autoSize: true,
      timeScale: { borderColor: '#2a2a2a' },
      rightPriceScale: { borderColor: '#2a2a2a' },
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#00b300',
      downColor: '#cc0000',
      borderUpColor: '#00b300',
      borderDownColor: '#cc0000',
      wickUpColor: '#00b300',
      wickDownColor: '#cc0000',
    })
    chart.subscribeCrosshairMove((param: MouseEventParams) => {
      if (!param.time) { setHoveredBar(null); return }
      const bar = param.seriesData.get(series)
      if (bar && 'open' in bar) setHoveredBar(bar as unknown as OHLCVBar)
    })
    chartRef.current = chart
    seriesRef.current = series
    return () => {
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
    }
  }, [ticker])

  // Load data when ticker, period, or retryKey changes
  useEffect(() => {
    if (!ticker || !seriesRef.current) return
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchHistory(ticker, period)
      .then((res) => {
        if (cancelled) return
        seriesRef.current?.setData(res.bars as CandlestickData[])
        chartRef.current?.timeScale().fitContent()
      })
      .catch(() => {
        if (!cancelled) setError('Erro ao carregar histórico.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [ticker, period, retryKey])

  const positiveChange = (change ?? 0) >= 0

  return (
    <div className="panel chart-panel">
      <div className="panel-header">
        <span>GRÁFICO</span>
        {ticker && (
          <>
            <span className="chart-panel-ticker">{ticker}</span>
            {price != null && <span className="chart-panel-price">{price.toFixed(2)}</span>}
            {change != null && (
              <span className={`chart-panel-change ${positiveChange ? 'positive' : 'negative'}`}>
                {positiveChange ? '+' : ''}{change.toFixed(2)}%
              </span>
            )}
            <button className="chart-panel-close" onClick={onClose}>✕</button>
          </>
        )}
      </div>
      <div className="panel-body">
        {!ticker ? (
          <div className="panel-placeholder">Selecione um ativo na watchlist</div>
        ) : (
          <div className="chart-panel-content">
            <div className="chart-panel-ohlcv">
              {hoveredBar ? (
                <>
                  <span><span className="ohlcv-label">A </span>{hoveredBar.open.toFixed(2)}</span>
                  <span><span className="ohlcv-label">MÁX </span>{hoveredBar.high.toFixed(2)}</span>
                  <span><span className="ohlcv-label">MÍN </span>{hoveredBar.low.toFixed(2)}</span>
                  <span><span className="ohlcv-label">FCH </span>{hoveredBar.close.toFixed(2)}</span>
                  <span><span className="ohlcv-label">VOL </span>{formatVolume(hoveredBar.volume)}</span>
                </>
              ) : (
                <span className="ohlcv-hint">Passe o mouse sobre o gráfico</span>
              )}
            </div>
            <div className="chart-panel-periods">
              {PERIODS.map((p) => (
                <button
                  key={p}
                  className={`period-btn${p === period ? ' active' : ''}`}
                  onClick={() => { setPeriod(p); setHoveredBar(null) }}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="chart-panel-chart">
              {loading && <div className="chart-loading">Carregando...</div>}
              {error && !loading && (
                <div className="chart-error">
                  <span>{error}</span>
                  <button onClick={() => setRetryKey((k) => k + 1)}>Tentar novamente</button>
                </div>
              )}
              <div
                ref={containerRef}
                className="chart-panel-canvas"
                style={{ visibility: loading || !!error ? 'hidden' : 'visible' }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
