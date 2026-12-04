import { OpenAPIHono } from '@hono/zod-openapi'
import { errorHandler } from '@/middleware/error-handler'
import { requestLogger } from '@/middleware/logger'
import { createRouter } from '@/routes'

export const createApp = () => {
  const app = new OpenAPIHono()
  debugger

  // Global middleware
  app.use('*', requestLogger)
  app.onError(errorHandler)

  // Routes
  app.route('/', createRouter())

  // OpenAPI spec
  app.doc('/openapi.json', {
    openapi: '3.1.0',
    info: {
      title: 'Storefront',
      version: '0.1.0',
    },
  })

  return app
}
