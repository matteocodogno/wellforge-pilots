import { Effect } from 'effect'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchJson, HttpStatusError, NetworkError, ParseError } from './http'

const stubFetch = (impl: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(impl))

describe('fetchJson', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('decodes a 2xx JSON body and forwards the abort signal', async () => {
    stubFetch(() => Promise.resolve(Response.json({ ok: true })))
    const controller = new AbortController()

    const body = await Effect.runPromise(fetchJson('/x', controller.signal))

    expect(body).toEqual({ ok: true })
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.signal).toBe(controller.signal)
  })

  it('fails with NetworkError when fetch rejects', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))

    const error = await Effect.runPromise(Effect.flip(fetchJson('/x')))

    expect(error).toBeInstanceOf(NetworkError)
  })

  it.each([400, 404, 500])('fails with HttpStatusError(%i) on a non-2xx status', async (status) => {
    stubFetch(() => Promise.resolve(Response.json({ message: 'nope' }, { status })))

    const error = await Effect.runPromise(Effect.flip(fetchJson('/x')))

    expect(error).toBeInstanceOf(HttpStatusError)
    expect((error as HttpStatusError).status).toBe(status)
  })

  it('fails with ParseError when a 2xx body is not JSON', async () => {
    stubFetch(() => Promise.resolve(new Response('<html>', { status: 200 })))

    const error = await Effect.runPromise(Effect.flip(fetchJson('/x')))

    expect(error).toBeInstanceOf(ParseError)
  })
})
