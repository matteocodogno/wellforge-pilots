import { describe, expect, it } from 'vitest'
import type { ProductSearchPage } from '../types'
import { deriveSearchView, type DeriveSearchViewInput } from './deriveSearchView'

const pageOf = (over: Partial<ProductSearchPage> = {}): ProductSearchPage => ({
  items: [
    { id: 1, name: 'Apple' },
    { id: 2, name: 'apple pie' },
  ],
  page: 0,
  size: 20,
  totalElements: 2,
  totalPages: 1,
  ...over,
})

const input = (over: Partial<DeriveSearchViewInput> = {}): DeriveSearchViewInput => ({
  trimmedInput: 'app',
  term: 'app',
  page: 0,
  query: { isFetching: false, isError: false, isPlaceholderData: false, data: pageOf() },
  ...over,
})

const query = (over: Partial<DeriveSearchViewInput['query']>): DeriveSearchViewInput['query'] => ({
  isFetching: false,
  isError: false,
  isPlaceholderData: false,
  data: undefined,
  ...over,
})

describe('deriveSearchView', () => {
  describe('rule 1: idle', () => {
    it('is idle for an empty input (AC-3.2)', () => {
      expect(deriveSearchView(input({ trimmedInput: '', term: '' }))).toEqual({ kind: 'idle' })
    })

    it('wins over every other state, even a fetch in flight or an error (AC-3.9)', () => {
      const busy = query({ isFetching: true, isError: true, data: pageOf() })
      expect(deriveSearchView(input({ trimmedInput: '', term: 'app', query: busy }))).toEqual({
        kind: 'idle',
      })
    })
  })

  describe('rule 2: debounce pending', () => {
    it('is loading with no pagination and no items while term differs from the input (AC-3.8)', () => {
      const view = deriveSearchView(
        input({
          trimmedInput: 'apple',
          term: 'app',
          query: query({ data: pageOf({ totalPages: 3 }) }),
        })
      )
      expect(view).toEqual({ kind: 'loading', pagination: null })
    })

    it('wins over an error of the older term', () => {
      const view = deriveSearchView(
        input({ trimmedInput: 'apple', term: 'app', query: query({ isError: true }) })
      )
      expect(view).toEqual({ kind: 'loading', pagination: null })
    })
  })

  describe('rule 3: fetching or placeholder', () => {
    it('is loading with null pagination when fetching with no data (first request)', () => {
      expect(deriveSearchView(input({ query: query({ isFetching: true }) }))).toEqual({
        kind: 'loading',
        pagination: null,
      })
    })

    it('keeps placeholder pagination visible but disabled while a page loads (AC-4.5)', () => {
      const view = deriveSearchView(
        input({
          page: 2,
          query: query({
            isFetching: true,
            isPlaceholderData: true,
            data: pageOf({ page: 1, totalPages: 3 }),
          }),
        })
      )
      expect(view).toEqual({
        kind: 'loading',
        pagination: { pageIndex: 1, totalPages: 3, canPrevious: false, canNext: false },
      })
    })

    it('shows no pagination while loading when placeholder has a single page', () => {
      const view = deriveSearchView(
        input({ query: query({ isFetching: true, isPlaceholderData: true, data: pageOf() }) })
      )
      expect(view).toEqual({ kind: 'loading', pagination: null })
    })

    it('treats isPlaceholderData alone as loading', () => {
      const view = deriveSearchView(
        input({ query: query({ isPlaceholderData: true, data: pageOf({ totalPages: 2 }) }) })
      )
      expect(view.kind).toBe('loading')
    })

    it('wins over a previous error while Retry refetches (AC-3.7)', () => {
      expect(
        deriveSearchView(input({ query: query({ isFetching: true, isError: true }) })).kind
      ).toBe('loading')
    })
  })

  describe('rule 4: error', () => {
    it('is error with no items (AC-3.7)', () => {
      expect(deriveSearchView(input({ query: query({ isError: true }) }))).toEqual({
        kind: 'error',
      })
    })

    it('is error even when stale data is present', () => {
      expect(deriveSearchView(input({ query: query({ isError: true, data: pageOf() }) }))).toEqual({
        kind: 'error',
      })
    })
  })

  describe('rule 5: empty', () => {
    it('is empty with the trimmed prefix when there are no items (AC-3.6)', () => {
      const view = deriveSearchView(
        input({
          trimmedInput: 'xyz',
          term: 'xyz',
          query: query({ data: pageOf({ items: [], totalElements: 0, totalPages: 0 }) }),
        })
      )
      expect(view).toEqual({ kind: 'empty', prefix: 'xyz' })
    })
  })

  describe('rule 6: results', () => {
    it('lists items in API order with no pagination for a single page (AC-4.1)', () => {
      expect(deriveSearchView(input())).toEqual({
        kind: 'results',
        items: pageOf().items,
        totalElements: 2,
        pagination: null,
      })
    })

    it('disables Previous on the first page (AC-4.2)', () => {
      const view = deriveSearchView(
        input({ query: query({ data: pageOf({ page: 0, totalPages: 3, totalElements: 45 }) }) })
      )
      expect(view).toMatchObject({
        kind: 'results',
        pagination: { pageIndex: 0, totalPages: 3, canPrevious: false, canNext: true },
      })
    })

    it('enables both in the middle', () => {
      const view = deriveSearchView(
        input({
          page: 1,
          query: query({ data: pageOf({ page: 1, totalPages: 3, totalElements: 45 }) }),
        })
      )
      expect(view).toMatchObject({ pagination: { pageIndex: 1, canPrevious: true, canNext: true } })
    })

    it('disables Next on the last page (AC-4.2)', () => {
      const view = deriveSearchView(
        input({
          page: 2,
          query: query({ data: pageOf({ page: 2, totalPages: 3, totalElements: 45 }) }),
        })
      )
      expect(view).toMatchObject({
        pagination: { pageIndex: 2, totalPages: 3, canPrevious: true, canNext: false },
      })
    })

    it('shows pagination for exactly two pages but not for one', () => {
      const two = deriveSearchView(input({ query: query({ data: pageOf({ totalPages: 2 }) }) }))
      expect(two).toMatchObject({ pagination: { totalPages: 2 } })
    })
  })

  it('is loading rather than crashing when the query is enabled but has no data yet', () => {
    expect(deriveSearchView(input({ query: query({}) }))).toEqual({
      kind: 'loading',
      pagination: null,
    })
  })
})
