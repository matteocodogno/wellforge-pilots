import { config } from '@/config'

// URLSearchParams does all the encoding (AC-3.11). `base` defaults to the configured API
// base ("/" same-origin); trailing slashes are stripped so "/" yields "/api/...".
export const buildSearchUrl = (
  prefix: string,
  page: number,
  size: number,
  base: string = config.apiBaseUrl
): string => {
  const query = new URLSearchParams({ prefix, page: String(page), size: String(size) })
  return `${(base || '').replace(/\/+$/, '')}/api/products/search?${query.toString()}`
}
