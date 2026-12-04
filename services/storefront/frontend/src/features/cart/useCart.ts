import { createContext, useContext } from 'react'

export type CartState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; count: number }

export type CartContextValue = {
  state: CartState
  /** Resolves once the server-confirmed count is applied; rejects on failure. */
  addLine: (productRef: string, quantity: number) => Promise<void>
  removeLine: (productRef: string) => Promise<void>
}

export const CartContext = createContext<CartContextValue | null>(null)

export const useCart = (): CartContextValue => {
  const value = useContext(CartContext)
  if (!value) throw new Error('useCart must be used within a CartProvider')
  return value
}
