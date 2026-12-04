import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addCartLine, fetchCart, removeCartLine, type Cart } from './api'
import { CartContext, type CartState } from './useCart'

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<CartState>({ status: 'loading' })
  // Every request gets a sequence number; a response applies only if no later-issued request
  // has already applied, so the count ends at the last-issued successful response.
  const issued = useRef(0)
  const applied = useRef(0)

  const apply = useCallback((seq: number, cart: Cart) => {
    if (seq < applied.current) return
    applied.current = seq
    setState({ status: 'ready', count: cart.itemCount })
  }, [])

  useEffect(() => {
    const seq = ++issued.current
    fetchCart().then(
      (cart) => {
        apply(seq, cart)
      },
      () => {
        // Keep a confirmed count if a mutation already landed; otherwise surface the error.
        if (seq === issued.current) {
          setState((s) => (s.status === 'ready' ? s : { status: 'error' }))
        }
      }
    )
  }, [apply])

  const mutate = useCallback(
    async (run: () => Promise<Cart>) => {
      const seq = ++issued.current
      const cart = await run()
      apply(seq, cart)
    },
    [apply]
  )

  const value = useMemo(
    () => ({
      state,
      addLine: (productRef: string, quantity: number) =>
        mutate(() => addCartLine(productRef, quantity)),
      removeLine: (productRef: string) => mutate(() => removeCartLine(productRef)),
    }),
    [state, mutate]
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
