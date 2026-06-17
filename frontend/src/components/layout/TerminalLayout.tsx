import { useState } from 'react'
import { useMarketSocket } from '../../hooks/useMarketSocket'
import { CommandBar } from './CommandBar'
import { WatchlistPanel } from '../panels/WatchlistPanel'
import { ChartPanel } from '../panels/ChartPanel'
import { NewsPanel } from '../panels/NewsPanel'
import { MacroPanel } from '../panels/MacroPanel'
import { ChartModal } from '../panels/ChartModal'

const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8000'
const WS_URL = API_URL.replace('http', 'ws') + '/ws/market'

interface SelectedAsset {
  ticker: string
  price: number
  change: number
  name: string
}

export function TerminalLayout() {
  const [selectedAsset, setSelectedAsset] = useState<SelectedAsset | null>(null)
  const { data, connected } = useMarketSocket(WS_URL)

  return (
    <div className="terminal-root">
      <header>
        <CommandBar />
      </header>
      <main className="terminal-grid">
        <WatchlistPanel
          tickers={data?.tickers ?? []}
          connected={connected}
          updatedAt={data?.updated_at}
          onTickerSelect={(ticker, price, change, name) =>
            setSelectedAsset({ ticker, price, change, name })
          }
        />
        <ChartPanel />
        <NewsPanel
          selectedName={selectedAsset?.name ?? null}
          selectedTicker={selectedAsset?.ticker ?? null}
          onClearFilter={() => setSelectedAsset(null)}
        />
        <MacroPanel
          indices={data?.macro ?? []}
          updatedAt={data?.updated_at}
          onIndexSelect={(ticker, price, change, name) =>
            setSelectedAsset({ ticker, price, change, name })
          }
        />
      </main>
      <ChartModal
        ticker={selectedAsset?.ticker ?? null}
        price={selectedAsset?.price ?? null}
        change={selectedAsset?.change ?? null}
        name={selectedAsset?.name ?? null}
        onClose={() => setSelectedAsset(null)}
      />
    </div>
  )
}
