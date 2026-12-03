import { Effect } from 'effect'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HttpStatusError, NetworkError, ParseError } from '@/utils/http'
import {
  PREFIX_MAX_LENGTH,
  SEARCH_DEBOUNCE_MS,
  SEARCH_PAGE_SIZE,
  type PaginationView,
  type SearchView,
} from '../types'
import { buildSearchUrl } from './searchProductsUrl'
import { SearchDecodeError, searchProducts } from './searchProducts'

// The plan's 200 example, verbatim (cross-stack contract fixture).
const planResponse = {
  items: [
    { id: 12, name: 'apple pie' },
    { id: 7, name: 'Apple Watch' },
  ],
  page: 0,
  size: 20,
  totalElements: 2,
  totalPages: 1,
}

const stubFetch = (impl: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(impl))
const params = { prefix: 'app', page: 0, size: 20 }

describe('constants and view types', () => {
  it('exports the plan constants', () => {
    expect(SEARCH_PAGE_SIZE).toBe(20)
    expect(PREFIX_MAX_LENGTH).toBe(100)
    expect(SEARCH_DEBOUNCE_MS).toBe(300)
  })

  it('exports SearchView and PaginationView types', () => {
    const pagination: PaginationView = {
      pageIndex: 0,
      totalPages: 2,
      canPrevious: false,
      canNext: true,
    }
    const view: SearchView = { kind: 'loading', pagination }
    expect(view.kind).toBe('loading')
  })
})

describe('buildSearchUrl', () => {
  it('encodes the cross-stack fixture exactly', () => {
    expect(buildSearchUrl('100% & #+é', 0, 20, '/')).toBe(
      '/api/products/search?prefix=100%25+%26+%23%2B%C3%A9&page=0&size=20'
    )
  })

  it('round-trips the prefix through URLSearchParams', () => {
    const url = new URL(buildSearchUrl('100% & #+é', 3, 20, '/'), 'http://localhost')
    expect(url.searchParams.get('prefix')).toBe('100% & #+é')
    expect(url.searchParams.get('page')).toBe('3')
    expect(url.searchParams.get('size')).toBe('20')
  })

  it('strips trailing slashes from an absolute base', () => {
    expect(buildSearchUrl('a', 1, 20, 'http://host:8080/')).toBe(
      'http://host:8080/api/products/search?prefix=a&page=1&size=20'
    )
  })
})

describe('searchProducts', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('decodes the plan 200 example', async () => {
    stubFetch(() => Promise.resolve(Response.json(planResponse)))

    const page = await Effect.runPromise(searchProducts(params))

    expect(page).toEqual(planResponse)
  })

  it('requests the built URL with the signal', async () => {
    stubFetch(() => Promise.resolve(Response.json(planResponse)))
    const controller = new AbortController()

    await Effect.runPromise(searchProducts(params, controller.signal))

    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? []
    expect(url).toEqual(expect.stringContaining('/api/products/search?prefix=app&page=0&size=20'))
    expect(init?.signal).toBe(controller.signal)
  })

  it('maps a network failure to NetworkError', async () => {
    stubFetch(() => Promise.reject(new TypeError('offline')))
    expect(await Effect.runPromise(Effect.flip(searchProducts(params)))).toBeInstanceOf(
      NetworkError
    )
  })

  it('maps a non-2xx response to HttpStatusError', async () => {
    stubFetch(() => Promise.resolve(Response.json({ message: 'x' }, { status: 400 })))
    const error = await Effect.runPromise(Effect.flip(searchProducts(params)))
    expect(error).toBeInstanceOf(HttpStatusError)
  })

  it('maps bad JSON to ParseError', async () => {
    stubFetch(() => Promise.resolve(new Response('nope', { status: 200 })))
    expect(await Effect.runPromise(Effect.flip(searchProducts(params)))).toBeInstanceOf(ParseError)
  })

  it('maps a body of the wrong shape to SearchDecodeError, never a crash', async () => {
    stubFetch(() => Promise.resolve(Response.json({ items: 'nope' })))
    expect(await Effect.runPromise(Effect.flip(searchProducts(params)))).toBeInstanceOf(
      SearchDecodeError
    )
  })
})
