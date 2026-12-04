import { useState } from 'react'
import { useCart, type CartState } from './useCart'

const label = (state: CartState): string => {
  if (state.status === 'error') return 'Cart, count unavailable'
  if (state.status === 'loading') return 'Cart'
  if (state.count === 0) return 'Cart, empty'
  return `Cart, ${String(state.count)} ${state.count === 1 ? 'item' : 'items'}`
}

const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const

export const CartBadge = () => {
  const { state } = useCart()
  const name = label(state)
  const count = state.status === 'ready' ? state.count : null

  // Announce only changes between two confirmed counts, never the initial load.
  const [seen, setSeen] = useState<number | null>(null)
  const [announcement, setAnnouncement] = useState('')
  if (count !== seen) {
    setSeen(count)
    if (count !== null && seen !== null) setAnnouncement(name)
  }

  return (
    <>
      <button
        type="button"
        aria-label={name}
        aria-busy={state.status === 'loading' ? true : undefined}
        style={{ position: 'relative' }}
      >
        <span aria-hidden="true">Cart</span>
        {count !== null && count > 0 && (
          <span data-testid="cart-count" aria-hidden="true">
            {count > 99 ? '99+' : count}
          </span>
        )}
        {state.status === 'error' && <span aria-hidden="true">!</span>}
      </button>
      <span role="status" aria-live="polite" style={visuallyHidden}>
        {announcement}
      </span>
    </>
  )
}
