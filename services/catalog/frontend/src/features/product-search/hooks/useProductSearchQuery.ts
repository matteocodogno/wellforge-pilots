import { useQuery } from '@tanstack/react-query'
import { Effect } from 'effect'
import { SEARCH_PAGE_SIZE } from '../types'
import { searchProducts } from '../utils/searchProducts'

// Per-query options, not the shared client's: the global defaults (retry: 2, 5 min staleTime,
// refetch on focus) contradict AC-3.3, AC-3.7 and AC-4.3 (plan: Frontend components).
// `Effect.runPromise` lives here only (the skill's boundary rule).
export const useProductSearchQuery = (term: string, page: number) =>
  useQuery({
    queryKey: ['products', 'search', { prefix: term, page, size: SEARCH_PAGE_SIZE }] as const,
    queryFn: ({ signal }) =>
      Effect.runPromise(searchProducts({ prefix: term, page, size: SEARCH_PAGE_SIZE }, signal)),
    enabled: term !== '',
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    // Keep the previous page's totals while a page loads (AC-4.5), never across prefixes.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2].prefix === term ? previous : undefined,
  })
