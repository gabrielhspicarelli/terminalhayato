import { useState } from 'react'
import { CommandBar } from './CommandBar'
import { WatchlistPanel } from '../panels/WatchlistPanel'
import { ChartPanel } from '../panels/ChartPanel'
import { NewsPanel } from '../panels/NewsPanel'
import { MacroPanel } from '../panels/MacroPanel'
import { ChartModal } from '../panels/ChartModal'

interface SelectedAsset {
  ticker: string
  price: number
  change: number
}

export function TerminalLayout() {
  const [selectedAsset, setSelectedAsset] = useState<SelectedAsset | null>(null)

  return (
    <div className="terminal-root">
      <header>
        <CommandBar />
      </header>
      <main className="terminal-grid">
        <WatchlistPanel
          onTickerSelect={(ticker, price, change) =>
            setSelectedAsset({ ticker, price, change })
          }
        />
        <ChartPanel />
        <NewsPanel />
        <MacroPanel />
      </main>
      <ChartModal
        ticker={selectedAsset?.ticker ?? null}
        price={selectedAsset?.price ?? null}
        change={selectedAsset?.change ?? null}
        onClose={() => setSelectedAsset(null)}
      />
    </div>
  )
}
