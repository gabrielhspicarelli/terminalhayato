import { useState } from 'react'
import { useMarketSocket } from '../../hooks/useMarketSocket'
import { addTicker, removeTicker } from '../../services/watchlist'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'
const WS_URL = API_URL.replace('http', 'ws') + '/ws/market'

function formatVolume(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

interface WatchlistPanelProps {
  onTickerSelect?: (ticker: string, price: number, change: number) => void
}

export function WatchlistPanel({ onTickerSelect }: WatchlistPanelProps) {
  const { data, connected } = useMarketSocket(WS_URL)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const ticker = input.trim().toUpperCase()
    if (!ticker) return
    try {
      await addTicker(ticker)
      setInput('')
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar ticker')
    }
  }

  async function handleRemove(ticker: string) {
    try { await removeTicker(ticker) } catch { /* ignore */ }
  }

  const tickers = data?.tickers ?? []

  return (
    <div className="panel">
      <div className="panel-header">
        <span>WATCHLIST</span>{!connected && <span> ⚠ reconectando...</span>}
      </div>
      <div className="panel-body">
        <form onSubmit={handleSubmit} className="watchlist-add-form">
          <input
            type="text"
            className="command-input"
            placeholder="Digite ticker e Enter (ex: PETR4)"
            value={input}
            onChange={e => setInput(e.target.value.toUpperCase())}
          />
        </form>
        {error && <div className="watchlist-error">{error}</div>}
        {tickers.length === 0 ? (
          <div className="panel-placeholder">adicione um ticker para começar</div>
        ) : (
          <table className="watchlist-table">
            <thead>
              <tr>
                <th>TICKER</th><th>PREÇO</th><th>DIA%</th>
                <th>VOLUME</th><th>MÍN/MÁX</th><th></th>
              </tr>
            </thead>
            <tbody>
              {tickers.map(t => (
                <tr key={t.ticker} onClick={() => onTickerSelect?.(t.ticker, t.price, t.change_pct)}>
                  <td className="ticker-symbol">{t.ticker}</td>
                  <td>{t.price.toFixed(2)}</td>
                  <td className={t.change_pct >= 0 ? 'positive' : 'negative'}>
                    {t.change_pct >= 0 ? '+' : ''}{t.change_pct.toFixed(2)}%
                  </td>
                  <td>{formatVolume(t.volume)}</td>
                  <td>{t.low.toFixed(2)} / {t.high.toFixed(2)}</td>
                  <td>
                    <button className="watchlist-remove" onClick={(e) => { e.stopPropagation(); handleRemove(t.ticker) }}>
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {data && (
          <div className="watchlist-updated">
            Atualizado: {new Date(data.updated_at).toLocaleTimeString('pt-BR')}
          </div>
        )}
      </div>
    </div>
  )
}
