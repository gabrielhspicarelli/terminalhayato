import type { MacroMeta } from '../types/macro'

export type MacroKind = 'index' | 'rate'
export type MacroFormat = 'index' | 'currency' | 'rate'

export interface MacroCatalogEntry extends MacroMeta {
  key: string // símbolo yfinance (índices) ou chave da taxa (selic/cdi/ipca_12m)
  kind: MacroKind
  format: MacroFormat
}

export const MACRO_CATALOG: MacroCatalogEntry[] = [
  {
    key: '^BVSP', label: 'IBOV', kind: 'index', format: 'index',
    description: 'Principal índice da bolsa brasileira (B3). Mede o desempenho médio das ações mais negociadas.',
  },
  {
    key: '^GSPC', label: 'S&P 500', kind: 'index', format: 'index',
    description: 'Índice das 500 maiores empresas dos EUA. Principal termômetro do mercado americano.',
  },
  {
    key: '^IXIC', label: 'NASDAQ', kind: 'index', format: 'index',
    description: 'Índice da bolsa americana com forte peso em empresas de tecnologia.',
  },
  {
    key: 'BRL=X', label: 'DÓLAR', kind: 'index', format: 'currency',
    description: 'Cotação do dólar americano em reais.',
  },
  {
    key: 'EURBRL=X', label: 'EURO', kind: 'index', format: 'currency',
    description: 'Cotação do euro em reais.',
  },
  {
    key: 'BTC-USD', label: 'BITCOIN', kind: 'index', format: 'currency',
    description: 'Cotação do Bitcoin em dólares americanos.',
  },
  {
    key: 'selic', label: 'SELIC', kind: 'rate', format: 'rate',
    description: 'Taxa básica de juros do Brasil, definida pelo Banco Central. Influencia todos os outros juros da economia.',
  },
  {
    key: 'cdi', label: 'CDI', kind: 'rate', format: 'rate',
    description: 'Taxa de referência da maioria dos investimentos de renda fixa, sempre muito próxima da Selic.',
  },
  {
    key: 'ipca_12m', label: 'IPCA (12m)', kind: 'rate', format: 'rate',
    description: 'Índice oficial de inflação do Brasil, acumulado nos últimos 12 meses.',
  },
]
