import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { Effect } from 'effect'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '@/config/database'
import * as schema from '@/db/schema'
import { CART_ITEM_LIMIT, createCartRepository } from './cart-repository'

// Default-lane (Docker-free) tests: the real repository and the real migrations, run against
// an in-process PostgreSQL (PGlite). The integration lane keeps proving the same behaviour
// plus concurrency on a networked server.
const run = <A, E>(e: Effect.Effect<A, E>) => Effect.runPromise(e)
const fail = <A, E>(e: Effect.Effect<A, E>) => Effect.runPromise(Effect.flip(e))

const migrationsFolder = path.resolve(import.meta.dirname, '../migrations')
const open = async (withSchema: boolean) => {
  const db = drizzle(new PGlite(), { schema })
  if (withSchema) await migrate(db, { migrationsFolder })
  return createCartRepository(db as unknown as Database)
}

let repo: Awaited<ReturnType<typeof open>>
beforeEach(async () => {
  repo = await open(true)
})

describe('cart repository (in-process postgres)', () => {
  it('limit constant is 9999', () => {
    expect(CART_ITEM_LIMIT).toBe(9999)
  })

  it('creates an empty cart that findById returns', async () => {
    const id = await run(repo.create())
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await run(repo.findById(id))).toBe(true)
    expect(await run(repo.getCart(id))).toEqual({ itemCount: 0, lines: [] })
  })

  it('creates distinct carts and findById is false for an unknown id', async () => {
    const a = await run(repo.create())
    const b = await run(repo.create())
    expect(a).not.toBe(b)
    expect(await run(repo.findById('00000000-0000-4000-8000-000000000000'))).toBe(false)
  })

  it('itemCount is the sum of quantities and lines are ordered by productRef', async () => {
    const id = await run(repo.create())
    await run(repo.addLine(id, 'b', 3))
    const cart = await run(repo.addLine(id, 'a', 2))
    expect(cart).toEqual({
      itemCount: 5,
      lines: [
        { productRef: 'a', quantity: 2 },
        { productRef: 'b', quantity: 3 },
      ],
    })
  })

  it('adding an existing productRef merges into one line', async () => {
    const id = await run(repo.create())
    await run(repo.addLine(id, 'a', 2))
    const cart = await run(repo.addLine(id, 'a', 4))
    expect(cart).toEqual({ itemCount: 6, lines: [{ productRef: 'a', quantity: 6 }] })
  })

  it('carts are isolated from each other', async () => {
    const one = await run(repo.create())
    const two = await run(repo.create())
    await run(repo.addLine(one, 'a', 2))
    await run(repo.addLine(two, 'a', 5))
    expect(await run(repo.getCart(one))).toEqual({
      itemCount: 2,
      lines: [{ productRef: 'a', quantity: 2 }],
    })
    const afterRemove = await run(repo.removeLine(one, 'a'))
    expect(afterRemove.itemCount).toBe(0)
    expect((await run(repo.getCart(two))).itemCount).toBe(5)
  })

  it('removes only the named line', async () => {
    const id = await run(repo.create())
    await run(repo.addLine(id, 'a', 2))
    await run(repo.addLine(id, 'b', 3))
    expect(await run(repo.removeLine(id, 'a'))).toEqual({
      itemCount: 3,
      lines: [{ productRef: 'b', quantity: 3 }],
    })
  })

  it('removing a missing line fails with NotFoundError for the Line', async () => {
    const id = await run(repo.create())
    await run(repo.addLine(id, 'a', 1))
    const err = await fail(repo.removeLine(id, 'nope'))
    expect(err).toMatchObject({ _tag: 'NotFoundError', resource: 'Line', id: 'nope' })
    expect((await run(repo.getCart(id))).itemCount).toBe(1)
  })

  it('mutating an unknown cart fails with NotFoundError for the Cart', async () => {
    const unknown = '00000000-0000-4000-8000-000000000000'
    expect(await fail(repo.addLine(unknown, 'a', 1))).toMatchObject({
      _tag: 'NotFoundError',
      resource: 'Cart',
      id: unknown,
    })
    expect(await fail(repo.removeLine(unknown, 'a'))).toMatchObject({
      _tag: 'NotFoundError',
      resource: 'Cart',
      id: unknown,
    })
  })

  it('exactly 9999 is allowed, one more fails with CartLimitError and changes nothing', async () => {
    const id = await run(repo.create())
    await run(repo.addLine(id, 'a', 9998))
    const full = await run(repo.addLine(id, 'b', 1))
    expect(full.itemCount).toBe(9999)

    const err = await fail(repo.addLine(id, 'b', 1))
    expect(err).toMatchObject({ _tag: 'CartLimitError', limit: 9999 })
    expect(await run(repo.getCart(id))).toEqual(full)
  })

  it('a single add that overshoots the limit is rejected', async () => {
    const id = await run(repo.create())
    expect(await fail(repo.addLine(id, 'a', 10000))).toMatchObject({ _tag: 'CartLimitError' })
    expect((await run(repo.getCart(id))).itemCount).toBe(0)
  })

  it('wraps storage failures in DatabaseError', async () => {
    const broken = await open(false) // no tables
    const id = '00000000-0000-4000-8000-000000000000'
    for (const failing of [
      broken.create(),
      broken.findById(id),
      broken.getCart(id),
      broken.addLine(id, 'a', 1),
      broken.removeLine(id, 'a'),
    ]) {
      expect(await fail(failing)).toMatchObject({
        _tag: 'DatabaseError',
        message: 'Cart query failed',
      })
    }
  })
})
