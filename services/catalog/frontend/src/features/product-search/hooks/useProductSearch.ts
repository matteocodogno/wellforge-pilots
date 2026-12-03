import { useState } from 'react'
import type { SearchView } from '../types'
import { deriveSearchView } from '../utils/deriveSearchView'
import { useDebouncedSearchTerm } from './useDebouncedSearchTerm'
import { useProductSearchQuery } from './useProductSearchQuery'

type PageState = { readonly term: string; readonly page: number }

export type ProductSearch = {
  readonly input: string
  readonly setInput: (value: string) => void
  readonly view: SearchView
  readonly next: () => void
  readonly previous: () => void
  readonly retry: () => void
}

export const useProductSearch = (): ProductSearch => {
  const [input, setInput] = useState('')
  const [pageState, setPageState] = useState<PageState>({ term: '', page: 0 })
  const trimmedInput = input.trim()
  const debounced = useDebouncedSearchTerm(input)
  // Clearing switches to the disabled '' key in the same render, which aborts in-flight work.
  const term = trimmedInput === '' ? '' : debounced
  // A new term requests page 0 on its first render: derived, not reset in an effect, so no
  // render ever pairs the new prefix with the old page index (AC-4.4).
  const page = pageState.term === term ? pageState.page : 0

  const query = useProductSearchQuery(term, page)
  const view = deriveSearchView({
    trimmedInput,
    term,
    page,
    query: {
      isFetching: query.isFetching,
      isError: query.isError,
      isPlaceholderData: query.isPlaceholderData,
      data: query.data,
    },
  })

  const pagination = view.kind === 'results' ? view.pagination : null
  const next = () => {
    if (pagination?.canNext) setPageState({ term, page: page + 1 })
  }
  const previous = () => {
    if (pagination?.canPrevious) setPageState({ term, page: page - 1 })
  }
  const retry = () => {
    void query.refetch()
  }

  return { input, setInput, view, next, previous, retry }
}
