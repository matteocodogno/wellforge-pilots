import { Schema } from 'effect'

export const SEARCH_DEBOUNCE_MS = 300
export const SEARCH_PAGE_SIZE = 20
export const PREFIX_MAX_LENGTH = 100

export const ProductSummarySchema = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
})

export const ProductSearchPageSchema = Schema.Struct({
  items: Schema.Array(ProductSummarySchema),
  page: Schema.Number,
  size: Schema.Number,
  totalElements: Schema.Number,
  totalPages: Schema.Number,
})

export type ProductSummary = typeof ProductSummarySchema.Type
export type ProductSearchPage = typeof ProductSearchPageSchema.Type

export type SearchParams = {
  readonly prefix: string
  readonly page: number
  readonly size: number
}

export type PaginationView = {
  readonly pageIndex: number
  readonly totalPages: number
  readonly canPrevious: boolean
  readonly canNext: boolean
}

export type SearchView =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading'; readonly pagination: PaginationView | null }
  | { readonly kind: 'error' }
  | { readonly kind: 'empty'; readonly prefix: string }
  | {
      readonly kind: 'results'
      readonly items: readonly ProductSummary[]
      readonly totalElements: number
      readonly pagination: PaginationView | null
    }
