import { sql } from 'drizzle-orm'
import { check, integer, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'

export const carts = pgTable('carts', {
  id: uuid('id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const cartLines = pgTable(
  'cart_lines',
  {
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    productRef: varchar('product_ref', { length: 64 }).notNull(),
    quantity: integer('quantity').notNull(),
  },
  t => [
    primaryKey({ columns: [t.cartId, t.productRef] }),
    check('cart_lines_quantity_range', sql`${t.quantity} between 1 and 9999`),
  ]
)

export type Cart = typeof carts.$inferSelect
export type CartLine = typeof cartLines.$inferSelect
