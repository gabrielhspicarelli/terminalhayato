export interface NewsItem {
  title: string
  link: string
  source: string
  published: string | null
}

export interface NewsResponse {
  items: NewsItem[]
  query: string | null
}
