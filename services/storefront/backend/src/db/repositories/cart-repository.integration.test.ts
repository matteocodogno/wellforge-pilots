import { randomUUID } from 'node:crypto'
import { drizzle } from 'drizzle-orm/postgres-js'
import { Effect, Either } from 'effect'
import postgres from 'postgres'
import { afterAll, describe, expect, it } from 'vitest'
import * as schema from '@/db/schema'
import { createCartRepository } from './cart-repository'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL not set — run via `mise run backend:test:integration`')

const sql = postgres(url, { max: 10 })
const repo = createCartRepository(drizzle(sql, { schema }))
const run = <A, E>(e: Effect.Effect<A, E>) => Effect.runPromise(e)
const fail = <A, E>(e: Effect.Effect<A, E>) => Effect.runPromise(Effect.flip(e))

afterAll(async () => {
  await sql.end()
})

describe('cart repository', () => {
  it('creates an empty cart that findById returns', async () => {
    const id = await run(repo.create())
    expect(await run(repo.findById(id))).toBe(true)
    expect(await run(repo.getCart(id))).toEqual({ itemCount: 0, lines: [] })
  })

  it('findById is false for an unknown id', async () => {
    expect(await run(repo.findById(randomUUID()))).toBe(false)
  })

  it('itemCount is the sum of quantities, not the number of lines', async () => {
    const id = await run(repo.create())
    await run(repo.addLine(id, 'a', 2))
    const cart = await run(repo.addLine(id, 'b', 3))
    expect(cart.itemCount).toBe(5)
    expect(cart.lines).toHaveLength(2)
  })

  it('adding an existing productRef merges into one line', async () => {
    const id = await run(repo.create())
    await run(repo.addLine(id, 'a', 2))
    const cart = await run(repo.addLine(id, 'a', 4))
    expect(cart.lines).toEqual([{ productRef: 'a', quantity: 6 }])
    expect(cart.itemCount).toBe(6)
  })

  it('removes a line and its quantity leaves the count', async () => {
    const id = await run(repo.create())
    await run(repo.addLine(id, 'a', 2))
    await run(repo.addLine(id, 'b', 3))
    const cart = await run(repo.removeLine(id, 'a'))
    expect(cart).toEqual({ itemCount: 3, lines: [{ productRef: 'b', quantity: 3 }] })
  })

  it('removing a missing line fails with NotFoundError', async () => {
    const id = await run(repo.create())
    const err = await fail(repo.removeLine(id, 'nope'))
    expect(err).toMatchObject({ _tag: 'NotFoundError' })
  })

  it('a total above 9999 fails with CartLimitError and leaves the cart unchanged', async () => {
    const id = await run(repo.create())
    await run(repo.addLine(id, 'a', 99))
    // Fill up to exactly 9999 in increments of 99, then one more is over the limit.
    for (let i = 0; i < 100; i++) await run(repo.addLine(id, `f${i}`, 99))
    const before = await run(repo.getCart(id))
    expect(before.itemCount).toBe(9999)
    const err = await fail(repo.addLine(id, 'a', 1))
    expect(err).toMatchObject({ _tag: 'CartLimitError', limit: 9999 })
    expect(await run(repo.getCart(id))).toEqual(before)
  })

  it('exactly 9999 is allowed', async () => {
    const id = await run(repo.create())
    for (let i = 0; i < 101; i++) await run(repo.addLine(id, `f${i}`, 99))
    expect((await run(repo.getCart(id))).itemCount).toBe(9999)
  })

  it('concurrent adds cannot both pass the limit check', async () => {
    const id = await run(repo.create())
    for (let i = 0; i < 100; i++) await run(repo.addLine(id, `f${i}`, 99)) // 9900
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        Effect.runPromise(Effect.either(repo.addLine(id, `c${i}`, 50)))
      )
    )
    expect(results.filter(Either.isRight)).toHaveLength(1) // 9950; the rest would exceed...
    expect((await run(repo.getCart(id))).itemCount).toBeLessThanOrEqual(9999)
  })
})
