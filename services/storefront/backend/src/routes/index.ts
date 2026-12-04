import { OpenAPIHono } from '@hono/zod-openapi'
import { db } from '@/config/database'
import { createCartRepository } from '@/db/repositories/cart-repository'
import { createCartRouter } from './cart'
import { healthRouter } from './health'

/**
 * Route registry. Mount one OpenAPIHono router per resource here.
 */
export const createRouter = () => {
  const app = new OpenAPIHono()

  app.route('/health', healthRouter)
  app.route('/cart', createCartRouter(createCartRepository(db)))

  return app
}
