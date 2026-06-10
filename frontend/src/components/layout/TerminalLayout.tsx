import { CommandBar } from './CommandBar'
import { WatchlistPanel } from '../panels/WatchlistPanel'
import { ChartPanel } from '../panels/ChartPanel'
import { NewsPanel } from '../panels/NewsPanel'
import { MacroPanel } from '../panels/MacroPanel'

export function TerminalLayout() {
  return (
    <div className="terminal-root">
      <header>
        <CommandBar />
      </header>
      <main className="terminal-grid">
        <WatchlistPanel />
        <ChartPanel />
        <NewsPanel />
        <MacroPanel />
      </main>
    </div>
  )
}
