import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchPage, stubDeferredFetch, type PendingCall } from '@/test/fetchStub'
import { useProductSearch } from './useProductSearch'

const setup = () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  )
  return renderHook(() => useProductSearch(), { wrapper })
}

const waitForCalls = async (calls: PendingCall[], n: number) => {
  await waitFor(() => {
    expect(calls).toHaveLength(n)
  })
}

const manyPages = (names: string[], page = 0) =>
  searchPage(names, { page, totalPages: 3, totalElements: 45 })

describe('useProductSearch', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('starts idle with no request', () => {
    const calls = stubDeferredFetch()
    const { result } = setup()
    expect(result.current.view).toEqual({ kind: 'idle' })
    expect(calls).toHaveLength(0)
  })

  it('is loading from the first keystroke, then requests page 0 after the debounce', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup()
    act(() => {
      result.current.setInput('app')
    })
    expect(result.current.view).toEqual({ kind: 'loading', pagination: null })
    expect(calls).toHaveLength(0)

    await waitForCalls(calls, 1)
    expect(calls[0]?.url.searchParams.get('page')).toBe('0')
    act(() => {
      calls[0]?.resolveJson(searchPage(['Apple']))
    })
    await waitFor(() => {
      expect(result.current.view.kind).toBe('results')
    })
  })

  it('next and previous request the right page index and keep size 20', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup()
    act(() => {
      result.current.setInput('app')
    })
    await waitForCalls(calls, 1)
    act(() => {
      calls[0]?.resolveJson(manyPages(['Apple']))
    })
    await waitFor(() => {
      expect(result.current.view.kind).toBe('results')
    })

    act(() => {
      result.current.next()
    })
    await waitForCalls(calls, 2)
    expect(calls[1]?.url.searchParams.get('page')).toBe('1')
    expect(result.current.view).toMatchObject({
      kind: 'loading',
      pagination: { canNext: false, canPrevious: false },
    })
    act(() => {
      calls[1]?.resolveJson(manyPages(['Banana'], 1))
    })
    await waitFor(() => {
      expect(result.current.view.kind).toBe('results')
    })

    act(() => {
      result.current.previous()
    })
    await waitForCalls(calls, 3)
    expect(calls[2]?.url.searchParams.get('page')).toBe('0')
    expect(calls.every((c) => c.url.searchParams.get('size') === '20')).toBe(true)
  })

  it('ignores next while a page is loading (no overlapping requests)', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup()
    act(() => {
      result.current.setInput('app')
    })
    await waitForCalls(calls, 1)
    act(() => {
      calls[0]?.resolveJson(manyPages(['Apple']))
    })
    await waitFor(() => {
      expect(result.current.view.kind).toBe('results')
    })
    act(() => {
      result.current.next()
    })
    await waitForCalls(calls, 2)
    act(() => {
      result.current.next()
    })
    await new Promise((r) => setTimeout(r, 30))
    expect(calls).toHaveLength(2)
  })

  it('requests page 0 on the first render of a new term, never page N with it (AC-4.4)', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup()
    act(() => {
      result.current.setInput('app')
    })
    await waitForCalls(calls, 1)
    act(() => {
      calls[0]?.resolveJson(manyPages(['Apple']))
    })
    await waitFor(() => {
      expect(result.current.view.kind).toBe('results')
    })
    act(() => {
      result.current.next()
    })
    await waitForCalls(calls, 2)
    act(() => {
      calls[1]?.resolveJson(manyPages(['Banana'], 1))
    })
    await waitFor(() => {
      expect(result.current.view.kind).toBe('results')
    })

    act(() => {
      result.current.setInput('apple')
    })
    await waitForCalls(calls, 3)
    expect(calls[2]?.url.searchParams.get('prefix')).toBe('apple')
    expect(calls[2]?.url.searchParams.get('page')).toBe('0')
    expect(
      calls.some(
        (c) =>
          c.url.searchParams.get('prefix') === 'apple' && c.url.searchParams.get('page') !== '0'
      )
    ).toBe(false)
  })

  it('retry repeats the same page after a failure (AC-4.6)', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup()
    act(() => {
      result.current.setInput('app')
    })
    await waitForCalls(calls, 1)
    act(() => {
      calls[0]?.resolveJson(manyPages(['Apple']))
    })
    await waitFor(() => {
      expect(result.current.view.kind).toBe('results')
    })
    act(() => {
      result.current.next()
    })
    await waitForCalls(calls, 2)
    act(() => {
      calls[1]?.resolveJson({ message: 'Internal error' }, 500)
    })
    await waitFor(() => {
      expect(result.current.view).toEqual({ kind: 'error' })
    })

    act(() => {
      result.current.retry()
    })
    await waitForCalls(calls, 3)
    expect(calls[2]?.url.searchParams.get('page')).toBe('1')
    expect(result.current.view.kind).toBe('loading')
  })

  it('never shows a superseded response (AC-3.8)', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup()
    act(() => {
      result.current.setInput('ap')
    })
    await waitForCalls(calls, 1)
    act(() => {
      result.current.setInput('apple')
    })
    await waitForCalls(calls, 2)

    act(() => {
      calls[0]?.resolveJson(searchPage(['stale ap']))
    })
    await new Promise((r) => setTimeout(r, 30))
    expect(result.current.view.kind).toBe('loading')

    act(() => {
      calls[1]?.resolveJson(searchPage(['Apple']))
    })
    await waitFor(() => {
      expect(result.current.view).toMatchObject({ kind: 'results', items: [{ name: 'Apple' }] })
    })
  })

  it('clearing aborts the in-flight request and returns to idle (AC-3.9)', async () => {
    const calls = stubDeferredFetch()
    const { result } = setup()
    act(() => {
      result.current.setInput('app')
    })
    await waitForCalls(calls, 1)

    act(() => {
      result.current.setInput('')
    })
    expect(result.current.view).toEqual({ kind: 'idle' })
    await waitFor(() => {
      expect(calls[0]?.signal?.aborted).toBe(true)
    })
    act(() => {
      calls[0]?.resolveJson(searchPage(['late']))
    })
    expect(result.current.view).toEqual({ kind: 'idle' })
  })
})
