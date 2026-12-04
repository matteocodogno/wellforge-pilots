import type { ErrorHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { ZodError } from 'zod'
import { logger } from '@/config/logger'

/**
 * Global error handler. Wire with `app.onError(errorHandler)`.
 *
 * Error shape:
 *   - Zod validation: 400 { error: 'Validation failed', issues }
 *   - HTTPException with a 4xx status (e.g. malformed JSON body): that status, { error: message }
 *   - everything else: 500 { error: 'Internal server error', message? }
 *     (message included only in development)
 */
export const errorHandler: ErrorHandler = (err, c) => {
  logger.error({
    error: err.message,
    stack: err.stack,
    path: c.req.path,
    method: c.req.method,
  })

  if (err instanceof ZodError) {
    return c.json({ error: 'Validation failed', issues: err.issues }, 400)
  }

  if (err instanceof HTTPException && err.status >= 400 && err.status < 500) {
    // Hono answers a non-JSON body to a JSON route with 415; the API contract (AC-2.5) calls
    // every unusable body a plain 400.
    return c.json({ error: err.message }, err.status === 415 ? 400 : err.status)
  }

  return c.json(
    {
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? err.message : undefined,
    },
    500
  )
}
