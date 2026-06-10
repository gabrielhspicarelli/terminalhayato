import { useState, useEffect } from 'react'

export function CommandBar() {
  const [query, setQuery] = useState('')
  const [time, setTime] = useState(() => new Date().toLocaleTimeString('pt-BR'))

  useEffect(() => {
    const interval = setInterval(() => {
      setTime(new Date().toLocaleTimeString('pt-BR'))
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="command-bar">
      <span className="command-ticker" data-testid="command-ticker">
        {query || 'TERMINAL'}
      </span>
      <input
        type="text"
        className="command-input"
        placeholder="Digite um ticker ou comando..."
        value={query}
        onChange={e => setQuery(e.target.value.toUpperCase())}
      />
      <span className="command-time" data-testid="command-time">
        {time}
      </span>
    </div>
  )
}
