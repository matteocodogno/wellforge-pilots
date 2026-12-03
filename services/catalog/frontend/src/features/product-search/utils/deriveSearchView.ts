import type { PaginationView, ProductSearchPage, SearchView } from '../types'

export type DeriveSearchViewInput = {
  readonly trimmedInput: string
  /** The debounced term the query is keyed on. */
  readonly term: string
  /** The effective (already reset-aware) page index being requested. */
  readonly page: number
  readonly query: {
    readonly isFetching: boolean
    readonly isError: boolean
    readonly isPlaceholderData: boolean
    readonly data: ProductSearchPage | undefined
  }
}

const loading = (pagination: PaginationView | null): SearchView => ({
  kind: 'loading',
  pagination,
})

// Pagination is only offered above one page (AC-4.1).
const paginationOf = (data: ProductSearchPage, enabled: boolean): PaginationView | null =>
  data.totalPages > 1
    ? {
        pageIndex: data.page,
        totalPages: data.totalPages,
        canPrevious: enabled && data.page > 0,
        canNext: enabled && data.page < data.totalPages - 1,
      }
    : null

// Pure, ordered derivation of what the search box shows. Rules in plan order.
export const deriveSearchView = ({
  trimmedInput,
  term,
  query,
}: DeriveSearchViewInput): SearchView => {
  const { isFetching, isError, isPlaceholderData, data } = query
  // 1. blank input: idle at once, regardless of debounce or in-flight state
  if (trimmedInput === '') return { kind: 'idle' }
  // 2. debounce pending: nothing for older text is shown
  if (term !== trimmedInput) return loading(null)
  // 3. request in flight (or placeholder from the previous page): controls disabled
  if (isFetching || isPlaceholderData) return loading(data ? paginationOf(data, false) : null)
  // 4. failure: no items
  if (isError) return { kind: 'error' }
  // The query is enabled for this term but has produced nothing yet.
  if (!data) return loading(null)
  // 5. no matches
  if (data.items.length === 0) return { kind: 'empty', prefix: trimmedInput }
  // 6. results
  return {
    kind: 'results',
    items: data.items,
    totalElements: data.totalElements,
    pagination: paginationOf(data, true),
  }
}
