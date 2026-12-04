import { randomUUID } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import { Effect } from 'effect'
import type { Database } from '@/config/database'
import { cartLines, carts } from '@/db/schema'
import { CartLimitError, DatabaseError, NotFoundError } from '@/lib/errors'

export const CART_ITEM_LIMIT = 9999

export type CartView = {
  itemCount: number
  lines: { productRef: string; quantity: number }[]
}

export type CartRepository = {
  create: () => Effect.Effect<string, DatabaseError>
  findById: (id: string) => Effect.Effect<boolean, DatabaseError>
  getCart: (cartId: string) => Effect.Effect<CartView, DatabaseError>
  addLine: (
    cartId: string,
    productRef: string,
    quantity: number
  ) => Effect.Effect<CartView, CartLimitError | NotFoundError | DatabaseError>
  removeLine: (
    cartId: string,
    productRef: string
  ) => Effect.Effect<CartView, NotFoundError | DatabaseError>
}

type Executor = Pick<Database, 'select' | 'insert' | 'delete' | 'update'>

const readCart = async (tx: Executor, cartId: string): Promise<CartView> => {
  const lines = await tx
    .select({ productRef: cartLines.productRef, quantity: cartLines.quantity })
    .from(cartLines)
    .where(eq(cartLines.cartId, cartId))
    .orderBy(cartLines.productRef)
  return { itemCount: lines.reduce((sum, l) => sum + l.quantity, 0), lines }
}

const toDbError = (cause: unknown) => new DatabaseError({ message: 'Cart query failed', cause })

/**
 * Runs `work` in a transaction holding a row lock on the cart, so concurrent mutations of
 * one cart are serialised. Domain errors are thrown inside and recovered as typed failures.
 */
const withLockedCart = <A>(
  db: Database,
  cartId: string,
  work: (tx: Executor) => Promise<A>
): Effect.Effect<A, CartLimitError | NotFoundError | DatabaseError> =>
  Effect.tryPromise({
    try: () =>
      db.transaction(async tx => {
        const locked = await tx
          .select({ id: carts.id })
          .from(carts)
          .where(eq(carts.id, cartId))
          .for('update')
        if (locked.length === 0) throw new NotFoundError({ resource: 'Cart', id: cartId })
        return work(tx)
      }),
    catch: e => (e instanceof CartLimitError || e instanceof NotFoundError ? e : toDbError(e)),
  })

export const createCartRepository = (db: Database): CartRepository => ({
  create: () =>
    Effect.tryPromise({
      try: async () => {
        const id = randomUUID()
        await db.insert(carts).values({ id })
        return id
      },
      catch: toDbError,
    }),

  findById: id =>
    Effect.tryPromise({
      try: async () => {
        const rows = await db.select({ id: carts.id }).from(carts).where(eq(carts.id, id))
        return rows.length > 0
      },
      catch: toDbError,
    }),

  getCart: cartId => Effect.tryPromise({ try: () => readCart(db, cartId), catch: toDbError }),

  addLine: (cartId, productRef, quantity) =>
    withLockedCart(db, cartId, async tx => {
      const current = await readCart(tx, cartId)
      if (current.itemCount + quantity > CART_ITEM_LIMIT) {
        throw new CartLimitError({ limit: CART_ITEM_LIMIT })
      }
      await tx
        .insert(cartLines)
        .values({ cartId, productRef, quantity })
        .onConflictDoUpdate({
          target: [cartLines.cartId, cartLines.productRef],
          set: { quantity: sql`${cartLines.quantity} + ${quantity}` },
        })
      return readCart(tx, cartId)
    }),

  removeLine: (cartId, productRef) =>
    withLockedCart(db, cartId, async tx => {
      const removed = await tx
        .delete(cartLines)
        .where(and(eq(cartLines.cartId, cartId), eq(cartLines.productRef, productRef)))
        .returning({ productRef: cartLines.productRef })
      if (removed.length === 0) throw new NotFoundError({ resource: 'Line', id: productRef })
      return readCart(tx, cartId)
    }).pipe(Effect.catchTag('CartLimitError', Effect.die)), // cannot occur when removing
})
