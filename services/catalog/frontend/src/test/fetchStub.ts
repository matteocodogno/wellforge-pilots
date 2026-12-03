import { vi } from 'vitest'

// A stubbed global `fetch` whose responses are settled by the test, so ordering and
// abort behaviour (AC-3.8, AC-3.9) can be driven deterministically.
export type PendingCall = {
  readonly url: URL
  readonly signal: AbortSignal | null | undefined
  readonly resolveJson: (body: unknown, status?: number) => void
  readonly reject: (error?: Error) => void
}

export const stubDeferredFetch = () => {
  const calls: PendingCall[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (input: string, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'))
          })
          calls.push({
            url: new URL(input, 'http://localhost'),
            signal: init?.signal,
            resolveJson: (body, status = 200) => {
              resolve(Response.json(body, { status }))
            },
            reject: (error = new TypeError('Failed to fetch')) => {
              reject(error)
            },
          })
        })
    )
  )
  return calls
}

export const searchPage = (
  names: readonly string[],
  over: { page?: number; totalPages?: number; totalElements?: number } = {}
) => ({
  items: names.map((name, index) => ({ id: index + 1, name })),
  page: over.page ?? 0,
  size: 20,
  totalElements: over.totalElements ?? names.length,
  totalPages: over.totalPages ?? (names.length > 0 ? 1 : 0),
})
