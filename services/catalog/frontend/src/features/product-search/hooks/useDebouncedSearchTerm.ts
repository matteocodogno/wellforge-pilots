import { useEffect, useState } from 'react'
import { SEARCH_DEBOUNCE_MS } from '../types'

// The trimmed text once it has been stable for SEARCH_DEBOUNCE_MS. Blank input returns ''
// synchronously (derived during render, not via an effect), so clearing then retyping the
// same text always waits a full debounce (AC-3.3, AC-3.9). Not Mantine's useDebouncedValue:
// it cannot reset to '' in the same render.
export const useDebouncedSearchTerm = (raw: string): string => {
  const trimmed = raw.trim()
  const [settled, setSettled] = useState('')

  useEffect(() => {
    if (trimmed === '') {
      setSettled('')
      return
    }
    const timer = setTimeout(() => {
      setSettled(trimmed)
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [trimmed])

  return trimmed === '' ? '' : settled
}
