import { randomUUID } from 'node:crypto'
import { OpenAPIHono } from '@hono/zod-openapi'
import { Effect } from 'effect'
import { describe, expect, it } from 'vitest'
import {
  CART_ITEM_LIMIT,
  type CartRepository,
  type CartView,
} from '@/db/repositories/cart-repository'
import { CartLimitError, NotFoundError } from '@/lib/errors'
import { errorHandler } from '@/middleware/error-handler'
import { createCartRouter } from './cart'

// In-memory repository: same observable semantics as the Drizzle one (the integration lane
// proves that), so these tests need no database.
const createFakeRepository = (): CartRepository & { carts: Map<string, Map<string, number>> } => {
  const carts = new Map<string, Map<string, number>>()
  const view = (id: string): CartView => {
    const lines = [...(carts.get(id) ?? [])].map(([productRef, quantity]) => ({
      productRef,
      quantity,
    }))
    return { itemCount: lines.reduce((s, l) => s + l.quantity, 0), lines }
  }
  return {
    carts,
    create: () =>
      Effect.sync(() => {
        const id = randomUUID()
        carts.set(id, new Map())
        return id
      }),
    findById: id => Effect.sync(() => carts.has(id)),
    getCart: id => Effect.sync(() => view(id)),
    addLine: (id, ref, qty) => {
      const lines = carts.get(id)
      if (!lines) return Effect.fail(new NotFoundError({ resource: 'Cart', id }))
      if (view(id).itemCount + qty > CART_ITEM_LIMIT) {
        return Effect.fail(new CartLimitError({ limit: CART_ITEM_LIMIT }))
      }
      lines.set(ref, (lines.get(ref) ?? 0) + qty)
      return Effect.succeed(view(id))
    },
    removeLine: (id, ref) => {
      const lines = carts.get(id)
      if (!lines?.delete(ref)) return Effect.fail(new NotFoundError({ resource: 'Line', id: ref }))
      return Effect.succeed(view(id))
    },
  }
}

const setup = () => {
  const repo = createFakeRepository()
  const app = new OpenAPIHono()
  app.onError(errorHandler)
  app.route('/cart', createCartRouter(repo))
  app.doc('/openapi.json', { openapi: '3.1.0', info: { title: 't', version: '0' } })
  return { app, repo }
}

const cookieHeader = (res: Response) => res.headers.get('set-cookie')
const cartIdFrom = (res: Response) => /cart_id=([^;]+)/.exec(cookieHeader(res) ?? '')?.[1]
const post = (app: OpenAPIHono, body: unknown, cookie?: string) =>
  app.request('/cart/lines', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  })

describe('GET /cart', () => {
  it('creates an empty cart and sets an HttpOnly SameSite=Lax cookie (AC-1.1, AC-2.2)', async () => {
    const { app, repo } = setup()
    const res = await app.request('/cart')

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ itemCount: 0, lines: [] })
    const cookie = cookieHeader(res) ?? ''
    expect(cookie).toMatch(/^cart_id=[0-9a-f-]{36};/)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(cookie).toMatch(/Path=\//)
    expect(cookie).toMatch(/Max-Age=2592000/)
    expect(cookie).not.toMatch(/Secure/i)
    expect(repo.carts.has(cartIdFrom(res) ?? '')).toBe(true)
  })

  it('returns the same cart for a valid cookie without a new Set-Cookie (AC-1.2)', async () => {
    const { app } = setup()
    const first = await app.request('/cart')
    const id = cartIdFrom(first)
    await post(app, { productRef: 'sku-1', quantity: 2 }, `cart_id=${id}`)

    const res = await app.request('/cart', { headers: { cookie: `cart_id=${id}` } })

    expect(cookieHeader(res)).toBeNull()
    expect(await res.json()).toEqual({
      itemCount: 2,
      lines: [{ productRef: 'sku-1', quantity: 2 }],
    })
  })

  it.each([
    ['malformed', 'not-a-uuid'],
    ['unknown', randomUUID()],
  ])('a %s cookie gets a new empty cart and a replaced cookie (AC-1.3)', async (_n, value) => {
    const { app } = setup()
    const res = await app.request('/cart', { headers: { cookie: `cart_id=${value}` } })

    expect(await res.json()).toEqual({ itemCount: 0, lines: [] })
    const newId = cartIdFrom(res)
    expect(newId).toBeDefined()
    expect(newId).not.toBe(value)
  })

  it('does not hand out another cart for an unknown id, and never echoes the id in the body (AC-1.3)', async () => {
    const { app } = setup()
    const other = await app.request('/cart')
    const otherId = cartIdFrom(other)
    await post(app, { productRef: 'x', quantity: 5 }, `cart_id=${otherId}`)

    const res = await app.request('/cart', { headers: { cookie: `cart_id=${randomUUID()}` } })
    const text = await res.text()

    expect(JSON.parse(text).itemCount).toBe(0)
    expect(text).not.toContain(otherId ?? 'missing')
  })

  it('adds Secure to the cookie in production', async () => {
    const { app } = setup()
    const prev = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      const res = await app.request('/cart')
      expect(cookieHeader(res)).toMatch(/Secure/i)
    } finally {
      process.env.NODE_ENV = prev
    }
  })
})

describe('POST /cart/lines', () => {
  it('creates a cart when there is no cookie, then adds the line (AC-2.3)', async () => {
    const { app } = setup()
    const res = await post(app, { productRef: 'sku-1', quantity: 3 })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      itemCount: 3,
      lines: [{ productRef: 'sku-1', quantity: 3 }],
    })
    expect(cartIdFrom(res)).toBeDefined()
  })

  it('itemCount is the sum of quantities and the same productRef merges (AC-2.1, AC-2.3)', async () => {
    const { app } = setup()
    const first = await post(app, { productRef: 'a', quantity: 2 })
    const cookie = `cart_id=${cartIdFrom(first)}`
    await post(app, { productRef: 'b', quantity: 3 }, cookie)
    const res = await post(app, { productRef: 'a', quantity: 1 }, cookie)
    const body = await res.json()

    expect(body.itemCount).toBe(6)
    expect(body.lines).toHaveLength(2)
    expect(body.lines).toContainEqual({ productRef: 'a', quantity: 3 })
    expect(cookieHeader(res)).toBeNull()
  })

  it.each([
    ['zero', { productRef: 'a', quantity: 0 }],
    ['negative', { productRef: 'a', quantity: -1 }],
    ['non-integer', { productRef: 'a', quantity: 1.5 }],
    ['missing', { productRef: 'a' }],
    ['above 99', { productRef: 'a', quantity: 100 }],
    ['bad productRef', { productRef: 'has space', quantity: 1 }],
    ['empty productRef', { productRef: '', quantity: 1 }],
    ['too long productRef', { productRef: 'a'.repeat(65), quantity: 1 }],
  ])('rejects %s with 400 Validation failed (AC-2.5, AC-2.7)', async (_n, body) => {
    const { app, repo } = setup()
    const res = await post(app, body)
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json.error).toBe('Validation failed')
    expect(Array.isArray(json.issues)).toBe(true)
    expect(repo.carts.size).toBe(0)
  })

  it('rejects a total above 9999 with 400 and leaves the cart unchanged (AC-2.7)', async () => {
    const { app } = setup()
    const first = await post(app, { productRef: 'p0', quantity: 99 })
    const cookie = `cart_id=${cartIdFrom(first)}`
    for (let i = 1; i < 101; i++) await post(app, { productRef: `p${i}`, quantity: 99 }, cookie)
    const before = await (await app.request('/cart', { headers: { cookie } })).json()
    expect(before.itemCount).toBe(9999)

    const res = await post(app, { productRef: 'p0', quantity: 1 }, cookie)

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Cart item limit exceeded', limit: 9999 })
    expect(await (await app.request('/cart', { headers: { cookie } })).json()).toEqual(before)
  })
})

describe('POST /cart/lines with an unusable body (AC-2.5)', () => {
  const cases: [string, RequestInit][] = [
    ['no body at all', { method: 'POST', headers: { 'content-type': 'application/json' } }],
    ['no body and no content-type', { method: 'POST' }],
    [
      'malformed JSON',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad json' },
    ],
    [
      'a text/plain body',
      { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'quantity=1' },
    ],
  ]

  for (const [name, init] of cases) {
    it(`answers 400 and creates no cart for ${name}`, async () => {
      const { app, repo } = setup()
      const res = await app.request('/cart/lines', init)

      expect(res.status).toBe(400)
      const body = (await res.json()) as { error: string }
      expect(typeof body.error).toBe('string')
      expect(repo.carts.size).toBe(0)
      expect(res.headers.get('set-cookie')).toBeNull()
    })
  }
})

describe('DELETE /cart/lines/{productRef}', () => {
  it('removes the line and lowers the count (AC-2.4)', async () => {
    const { app } = setup()
    const first = await post(app, { productRef: 'a', quantity: 2 })
    const cookie = `cart_id=${cartIdFrom(first)}`
    await post(app, { productRef: 'b', quantity: 3 }, cookie)

    const res = await app.request('/cart/lines/a', { method: 'DELETE', headers: { cookie } })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ itemCount: 3, lines: [{ productRef: 'b', quantity: 3 }] })
  })

  it('answers 404 Line not found for a line that is not in the cart (AC-2.4)', async () => {
    const { app } = setup()
    const first = await app.request('/cart')
    const cookie = `cart_id=${cartIdFrom(first)}`

    const res = await app.request('/cart/lines/nope', { method: 'DELETE', headers: { cookie } })

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Line not found' })
  })

  it('answers 400 Validation failed for a bad productRef', async () => {
    const { app } = setup()
    const res = await app.request('/cart/lines/bad%20ref', { method: 'DELETE' })

    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Validation failed')
  })
})

describe('OpenAPI', () => {
  it('lists the three cart paths (AC-2.6)', async () => {
    const { app } = setup()
    const doc = await (await app.request('/openapi.json')).json()

    expect(doc.paths['/cart'].get).toBeDefined()
    expect(doc.paths['/cart/lines'].post).toBeDefined()
    expect(doc.paths['/cart/lines/{productRef}'].delete).toBeDefined()
  })

  it('documents tags, summaries, response descriptions and request constraints', async () => {
    const { app } = setup()
    const doc = await (await app.request('/openapi.json')).json()
    const get = doc.paths['/cart'].get
    const add = doc.paths['/cart/lines'].post
    const del = doc.paths['/cart/lines/{productRef}'].delete

    for (const op of [get, add, del]) expect(op.tags).toEqual(['Cart'])
    expect(get.summary).toBe(
      'Get the current cart (creates one when the cookie is missing or unknown)'
    )
    expect(add.summary).toBe('Add a line to the cart (merges into an existing line)')
    expect(del.summary).toBe('Remove a line from the cart')

    expect(Object.keys(get.responses)).toEqual(['200'])
    expect(get.responses['200'].description).toBe('The current cart')
    expect(Object.keys(add.responses)).toEqual(['200', '400'])
    expect(add.responses['200'].description).toBe('The updated cart')
    expect(add.responses['400'].description).toBe('Invalid body or cart limit')
    expect(Object.keys(del.responses)).toEqual(['200', '400', '404'])
    expect(del.responses['200'].description).toBe('The updated cart')
    expect(del.responses['400'].description).toBe('Invalid productRef')
    expect(del.responses['404'].description).toBe('Line not in the cart')

    expect(add.requestBody.required).toBe(true)
    const body = add.requestBody.content['application/json'].schema
    expect(body.required.sort()).toEqual(['productRef', 'quantity'])
    expect(body.properties.quantity).toMatchObject({ type: 'integer', minimum: 1, maximum: 99 })
    expect(body.properties.productRef).toMatchObject({
      type: 'string',
      minLength: 1,
      maxLength: 64,
      example: 'sku-123',
    })
    expect(del.parameters[0]).toMatchObject({ name: 'productRef', in: 'path', required: true })
    expect(doc.components.schemas.Cart.required.sort()).toEqual(['itemCount', 'lines'])
    expect(doc.components.schemas.Cart.properties.itemCount).toMatchObject({
      type: 'integer',
      minimum: 0,
    })
  })

  it('accepts the exact boundaries of the add-line contract', async () => {
    const { app } = setup()
    const min = await post(app, { productRef: 'a', quantity: 1 })
    const cookie = `cart_id=${cartIdFrom(min)}`
    expect(min.status).toBe(200)
    expect((await post(app, { productRef: 'a'.repeat(64), quantity: 99 }, cookie)).status).toBe(200)
    expect((await post(app, { productRef: 'A_z-9', quantity: 1 }, cookie)).status).toBe(200)
  })
})
