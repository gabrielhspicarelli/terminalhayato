import { useEffect, useState } from 'react'
import { fetchRates } from '../../services/macro'
import { MACRO_CATALOG, type MacroCatalogEntry } from '../../constants/macro'
import type { MacroIndex, MacroRates } from '../../types/macro'

interface MacroPanelProps {
  indices?: MacroIndex[]
  updatedAt?: string
  onIndexSelect?: (ticker: string, price: number, change: number, name: string) => void
}

function formatValue(entry: MacroCatalogEntry, index: MacroIndex | undefined, rates: MacroRates | null): string {
  if (entry.kind === 'index') {
    if (!index) return '—'
    if (entry.format === 'currency') {
      return index.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }
    return index.price.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
  }
  // taxa
  const value = rates ? rates[entry.key as keyof MacroRates] : null
  if (value === null || value === undefined || typeof value !== 'number') return '—'
  return `${value.toFixed(2)}%`
}

export function MacroPanel({ indices = [], updatedAt, onIndexSelect }: MacroPanelProps) {
  const [rates, setRates] = useState<MacroRates | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchRates()
      .then(r => { if (!cancelled) setRates(r) })
      .catch(() => { /* taxas mostram "—" */ })
    return () => { cancelled = true }
  }, [])

  const indexByKey = new Map(indices.map(i => [i.ticker, i]))
  const loading = indices.length === 0 && rates === null

  return (
    <div className="panel">
      <div className="panel-header">MACRO</div>
      <div className="panel-body">
        {loading ? (
          <div className="panel-placeholder">carregando...</div>
        ) : (
          <div className="macro-list">
            {MACRO_CATALOG.map(entry => {
              const index = entry.kind === 'index' ? indexByKey.get(entry.key) : undefined
              const clickable = entry.kind === 'index' && !!index
              return (
                <div
                  key={entry.key}
                  className={`macro-row${clickable ? ' clickable' : ''}`}
                  onClick={clickable && index
                    ? () => onIndexSelect?.(entry.key, index.price, index.change_pct, entry.label)
                    : undefined}
                >
                  <span className="macro-label">
                    {entry.label}
                    <span className="macro-help">?
                      <span className="macro-tooltip">{entry.description}</span>
                    </span>
                  </span>
                  <span className="macro-value">{formatValue(entry, index, rates)}</span>
                  {entry.kind === 'index' && index ? (
                    <span className={`macro-change ${index.change_pct >= 0 ? 'positive' : 'negative'}`}>
                      {index.change_pct >= 0 ? '+' : ''}{index.change_pct.toFixed(2)}%
                    </span>
                  ) : (
                    <span className="macro-change" />
                  )}
                </div>
              )
            })}
          </div>
        )}
        {updatedAt && (
          <div className="macro-updated">
            Atualizado: {new Date(updatedAt).toLocaleTimeString('pt-BR')}
          </div>
        )}
      </div>
    </div>
  )
}
