import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi'
import { Effect } from 'effect'
import type { Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { CART_ITEM_LIMIT, type CartRepository } from '@/db/repositories/cart-repository'

const CART_COOKIE = 'cart_id'
const CART_COOKIE_MAX_AGE = 60 * 60 * 24 * 30
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const productRefSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/)
  .openapi({ example: 'sku-123' })

const cartSchema = z
  .object({
    itemCount: z.number().int().min(0),
    lines: z.array(z.object({ productRef: z.string(), quantity: z.number().int() })),
  })
  .openapi('Cart')

const validationErrorSchema = z.object({
  error: z.literal('Validation failed'),
  issues: z.array(z.unknown()),
})
const limitErrorSchema = z.object({
  error: z.literal('Cart item limit exceeded'),
  limit: z.number(),
})
const notFoundSchema = z.object({ error: z.literal('Line not found') })

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
})

const getCartRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['Cart'],
  summary: 'Get the current cart (creates one when the cookie is missing or unknown)',
  responses: { 200: json(cartSchema, 'The current cart') },
})

const addLineRoute = createRoute({
  method: 'post',
  path: '/lines',
  tags: ['Cart'],
  summary: 'Add a line to the cart (merges into an existing line)',
  request: {
    body: {
      // required: without it @hono/zod-openapi skips the json validator entirely (no body or
      // no content-type then reaches the handler unvalidated). AC-2.5.
      required: true,
      content: {
        'application/json': {
          schema: z.object({
            productRef: productRefSchema,
            quantity: z.number().int().min(1).max(99),
          }),
        },
      },
    },
  },
  responses: {
    200: json(cartSchema, 'The updated cart'),
    400: json(z.union([validationErrorSchema, limitErrorSchema]), 'Invalid body or cart limit'),
  },
})

const removeLineRoute = createRoute({
  method: 'delete',
  path: '/lines/{productRef}',
  tags: ['Cart'],
  summary: 'Remove a line from the cart',
  request: { params: z.object({ productRef: productRefSchema }) },
  responses: {
    200: json(cartSchema, 'The updated cart'),
    400: json(validationErrorSchema, 'Invalid productRef'),
    404: json(notFoundSchema, 'Line not in the cart'),
  },
})

/**
 * Cookie contract: a valid known `cart_id` cookie selects that cart; anything else
 * (absent, not a UUID, unknown) creates a new cart and replaces the cookie.
 */
const resolveCartId = (c: Context, repo: CartRepository) =>
  Effect.gen(function* () {
    const presented = getCookie(c, CART_COOKIE)
    if (presented && UUID_RE.test(presented) && (yield* repo.findById(presented))) {
      return presented
    }
    const id = yield* repo.create()
    setCookie(c, CART_COOKIE, id, {
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: CART_COOKIE_MAX_AGE,
      secure: process.env.NODE_ENV === 'production',
    })
    return id
  })

export const createCartRouter = (repo: CartRepository) => {
  const router = new OpenAPIHono({
    // Surface zod failures to the global error handler: 400 { error: 'Validation failed', issues }.
    defaultHook: result => {
      if (!result.success) throw result.error
    },
  })

  router.openapi(getCartRoute, async c => {
    const cart = await Effect.gen(function* () {
      const id = yield* resolveCartId(c, repo)
      return yield* repo.getCart(id)
    }).pipe(Effect.runPromise)
    return c.json(cart, 200)
  })

  router.openapi(addLineRoute, async c => {
    const { productRef, quantity } = c.req.valid('json')
    const result = await Effect.gen(function* () {
      const id = yield* resolveCartId(c, repo)
      return yield* repo.addLine(id, productRef, quantity)
    }).pipe(
      Effect.map(cart => ({ ok: true as const, cart })),
      Effect.catchTag('CartLimitError', () => Effect.succeed({ ok: false as const })),
      Effect.runPromise
    )
    if (!result.ok) {
      return c.json({ error: 'Cart item limit exceeded' as const, limit: CART_ITEM_LIMIT }, 400)
    }
    return c.json(result.cart, 200)
  })

  router.openapi(removeLineRoute, async c => {
    const { productRef } = c.req.valid('param')
    const result = await Effect.gen(function* () {
      const id = yield* resolveCartId(c, repo)
      return yield* repo.removeLine(id, productRef)
    }).pipe(
      Effect.map(cart => ({ cart }) as const),
      Effect.catchIf(
        e => e._tag === 'NotFoundError' && e.resource === 'Line',
        () => Effect.succeed(null)
      ),
      Effect.runPromise
    )
    if (!result) return c.json({ error: 'Line not found' as const }, 404)
    return c.json(result.cart, 200)
  })

  return router
}
