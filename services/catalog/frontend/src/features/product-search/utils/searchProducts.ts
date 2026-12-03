import { Data, Effect, Schema } from 'effect'
import { fetchJson, type HttpError } from '@/utils/http'
import { ProductSearchPageSchema, type ProductSearchPage, type SearchParams } from '../types'
import { buildSearchUrl } from './searchProductsUrl'

export class SearchDecodeError extends Data.TaggedError('SearchDecodeError')<{
  readonly cause: unknown
}> {}

export type SearchError = HttpError | SearchDecodeError

// A body that does not match the contract is an error state, never a crash.
export const searchProducts = (
  { prefix, page, size }: SearchParams,
  signal?: AbortSignal
): Effect.Effect<ProductSearchPage, SearchError> =>
  fetchJson(buildSearchUrl(prefix, page, size), signal).pipe(
    Effect.flatMap((body) =>
      Schema.decodeUnknown(ProductSearchPageSchema)(body).pipe(
        Effect.mapError((cause) => new SearchDecodeError({ cause }))
      )
    )
  )
