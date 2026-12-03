import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchPage, stubDeferredFetch } from '@/test/fetchStub'
import { useProductSearchQuery } from './useProductSearchQuery'

const setup = (initial: { term: string; page: number }) => {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(({ term, page }) => useProductSearchQuery(term, page), {
    wrapper,
    initialProps: initial,
  })
}

describe('useProductSearchQuery', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('does not request anything for the empty term', () => {
    const calls = stubDeferredFetch()
    setup({ term: '', page: 0 })
    expect(calls).toHaveLength(0)
  })

  it('requests the term, page and size 20 (AC-4.7)', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup({ term: 'app', page: 2 })
    await waitFor(() => {
      expect(calls).toHaveLength(1)
    })
    expect(calls[0]?.url.searchParams.get('prefix')).toBe('app')
    expect(calls[0]?.url.searchParams.get('page')).toBe('2')
    expect(calls[0]?.url.searchParams.get('size')).toBe('20')

    act(() => {
      calls[0]?.resolveJson(searchPage(['Apple']))
    })
    await waitFor(() => {
      expect(result.current.data?.items).toHaveLength(1)
    })
  })

  it('sends exactly one request on a 400: no retry (AC-3.3)', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup({ term: 'app', page: 0 })
    await waitFor(() => {
      expect(calls).toHaveLength(1)
    })
    act(() => {
      calls[0]?.resolveJson({ message: 'bad' }, 400)
    })
    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
    await new Promise((r) => setTimeout(r, 50))
    expect(calls).toHaveLength(1)
  })

  it('does not refetch on window focus', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup({ term: 'app', page: 0 })
    await waitFor(() => {
      expect(calls).toHaveLength(1)
    })
    act(() => {
      calls[0]?.resolveJson(searchPage(['Apple']))
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await new Promise((r) => setTimeout(r, 50))
    expect(calls).toHaveLength(1)
  })

  it('re-requests a revisited term instead of answering from cache (AC-4.3)', async () => {
    const calls = stubDeferredFetch()
    const { result, rerender } = setup({ term: 'a', page: 0 })
    await waitFor(() => {
      expect(calls).toHaveLength(1)
    })
    act(() => {
      calls[0]?.resolveJson(searchPage(['Apple']))
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })

    rerender({ term: 'b', page: 0 })
    await waitFor(() => {
      expect(calls).toHaveLength(2)
    })
    rerender({ term: 'a', page: 0 })
    await waitFor(() => {
      expect(calls).toHaveLength(3)
    })
    // Any cached copy may still be present for a tick; the view is loading regardless.
    expect(result.current.isFetching).toBe(true)
  })

  it('aborts the in-flight signal when the term is cleared (AC-3.9)', async () => {
    const calls = stubDeferredFetch()
    const { rerender } = setup({ term: 'app', page: 0 })
    await waitFor(() => {
      expect(calls).toHaveLength(1)
    })
    expect(calls[0]?.signal?.aborted).toBe(false)

    rerender({ term: '', page: 0 })
    await waitFor(() => {
      expect(calls[0]?.signal?.aborted).toBe(true)
    })
  })

  it('keeps previous-page data as placeholder for the same prefix only', async () => {
    const calls = stubDeferredFetch()
    const { result, rerender } = setup({ term: 'app', page: 0 })
    await waitFor(() => {
      expect(calls).toHaveLength(1)
    })
    act(() => {
      calls[0]?.resolveJson(searchPage(['Apple'], { totalPages: 3, totalElements: 45 }))
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })

    rerender({ term: 'app', page: 1 })
    expect(result.current.isPlaceholderData).toBe(true)
    expect(result.current.data?.totalPages).toBe(3)

    rerender({ term: 'apple', page: 0 })
    expect(result.current.data).toBeUndefined()
    expect(result.current.isPlaceholderData).toBe(false)
  })
})
