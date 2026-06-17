import { useEffect, useState } from 'react'
import { fetchNews } from '../../services/news'
import type { NewsItem } from '../../types/news'

interface NewsPanelProps {
  selectedName?: string | null
  selectedTicker?: string | null
  onClearFilter?: () => void
}

function formatTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function NewsPanel({ selectedName, selectedTicker, onClearFilter }: NewsPanelProps) {
  const [items, setItems] = useState<NewsItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)
    fetchNews(selectedName ?? undefined, selectedTicker ?? undefined)
      .then(res => { if (!cancelled) setItems(res.items) })
      .catch(() => { if (!cancelled) setError(true) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [selectedName, selectedTicker, retryKey])

  return (
    <div className="panel">
      <div className="panel-header">
        <span>NOTÍCIAS</span>
        {selectedName && (
          <button className="news-clear" onClick={onClearFilter}>✕ Mercado</button>
        )}
      </div>
      <div className="panel-body">
        {loading && <div className="panel-placeholder">carregando...</div>}
        {error && !loading && (
          <div className="news-error">
            <span>Erro ao carregar notícias.</span>
            <button onClick={() => setRetryKey(k => k + 1)}>Tentar novamente</button>
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className="panel-placeholder">
            {selectedName ? `sem notícias para ${selectedName}` : 'sem notícias disponíveis'}
          </div>
        )}
        {!loading && !error && items.length > 0 && (
          <ul className="news-list">
            {items.map((it, idx) => (
              <li key={`${it.link}-${idx}`} className="news-item">
                <a href={it.link} target="_blank" rel="noopener noreferrer" className="news-title">
                  {it.title}
                </a>
                <div className="news-meta">
                  <span className="news-source">{it.source}</span>
                  {formatTime(it.published) && <span className="news-time">{formatTime(it.published)}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
