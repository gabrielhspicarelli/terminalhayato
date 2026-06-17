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
import { fetchNews } from '../../services/news'
import type { OHLCVBar, Period } from '../../types/history'
import type { NewsItem } from '../../types/news'

const PERIODS: Period[] = ['1D', '1M', '3M', '1A']

interface Props {
  ticker: string | null
  price: number | null
  change: number | null
  name?: string | null
  onClose: () => void
}

function formatVolume(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

export function ChartModal({ ticker, price, change, name, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const [period, setPeriod] = useState<Period>('1M')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hoveredBar, setHoveredBar] = useState<OHLCVBar | null>(null)
  const [retryKey, setRetryKey] = useState(0)
  const [news, setNews] = useState<NewsItem[]>([])

  // Close on Esc
  useEffect(() => {
    if (!ticker) return
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [ticker, onClose])

  // Initialize chart when ticker changes
  useEffect(() => {
    if (!ticker || !containerRef.current) return
    const chart = createChart(containerRef.current, {
      layout: { background: { color: '#0d0d0d' }, textColor: '#999999' },
      grid: { vertLines: { color: '#1a1a1a' }, horzLines: { color: '#1a1a1a' } },
      width: containerRef.current.clientWidth,
      height: 320,
      timeScale: { borderColor: '#2a2a2a' },
      rightPriceScale: { borderColor: '#2a2a2a' },
    })
    // v5 API: chart.addSeries(CandlestickSeries, options)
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

  // Notícias do ativo quando o modal abre
  useEffect(() => {
    if (!ticker) return
    let cancelled = false
    fetchNews(name ?? undefined, ticker)
      .then(res => { if (!cancelled) setNews(res.items.slice(0, 5)) })
      .catch(() => { if (!cancelled) setNews([]) })
    return () => { cancelled = true }
  }, [ticker, name])

  if (!ticker) return null

  const positiveChange = (change ?? 0) >= 0

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget) onClose()
  }

  return (
    <div className="chart-modal-overlay" onClick={handleOverlayClick}>
      <div className="chart-modal">
        <div className="chart-modal-header">
          <span className="chart-modal-ticker">{ticker}</span>
          {price !== null && (
            <span className="chart-modal-price">{price.toFixed(2)}</span>
          )}
          {change !== null && (
            <span className={`chart-modal-change ${positiveChange ? 'positive' : 'negative'}`}>
              {positiveChange ? '+' : ''}{change.toFixed(2)}%
            </span>
          )}
          <button className="chart-modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="chart-modal-ohlcv">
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

        <div className="chart-modal-periods">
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

        <div className="chart-modal-body">
          {loading && <div className="chart-loading">Carregando...</div>}
          {error && !loading && (
            <div className="chart-error">
              <span>{error}</span>
              <button onClick={() => setRetryKey((k) => k + 1)}>Tentar novamente</button>
            </div>
          )}
          <div ref={containerRef} style={{ visibility: loading || !!error ? 'hidden' : 'visible' }} />
        </div>

        <div className="chart-modal-news">
          <div className="chart-modal-news-header">NOTÍCIAS</div>
          {news.length === 0 ? (
            <div className="chart-modal-news-empty">sem notícias para {name ?? ticker}</div>
          ) : (
            <ul className="news-list">
              {news.map((it, idx) => (
                <li key={`${it.link}-${idx}`} className="news-item">
                  <a href={it.link} target="_blank" rel="noopener noreferrer" className="news-title">
                    {it.title}
                  </a>
                  <div className="news-meta">
                    <span className="news-source">{it.source}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
