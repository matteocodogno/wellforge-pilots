import { Data, Effect } from 'effect'

export class NetworkError extends Data.TaggedError('NetworkError')<{ readonly cause: unknown }> {}
export class HttpStatusError extends Data.TaggedError('HttpStatusError')<{
  readonly status: number
}> {}
export class ParseError extends Data.TaggedError('ParseError')<{ readonly cause: unknown }> {}

export type HttpError = NetworkError | HttpStatusError | ParseError

// GET `url` and return the decoded JSON body as `unknown`. Any non-2xx is a failure
// (the server's message is never surfaced to the UI). `signal` aborts the request.
export const fetchJson = (url: string, signal?: AbortSignal): Effect.Effect<unknown, HttpError> =>
  Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: () => fetch(url, signal ? { signal } : {}),
      catch: (cause) => new NetworkError({ cause }),
    })
    if (!response.ok) return yield* Effect.fail(new HttpStatusError({ status: response.status }))
    return yield* Effect.tryPromise({
      try: () => response.json() as Promise<unknown>,
      catch: (cause) => new ParseError({ cause }),
    })
  })
