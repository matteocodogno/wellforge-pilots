import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CartBadge } from './CartBadge'
import { CartContext, type CartState } from './useCart'

const noop = () => Promise.resolve()
const wrap = (state: CartState) => (
  <CartContext.Provider value={{ state, addLine: noop, removeLine: noop }}>
    <CartBadge />
  </CartContext.Provider>
)
const ready = (count: number): CartState => ({ status: 'ready', count })
const control = () => screen.getByRole('button')

describe('CartBadge', () => {
  it('shows no number at 0 but keeps the control', () => {
    render(wrap(ready(0)))
    expect(control().getAttribute('aria-label')).toBe('Cart, empty')
    expect(screen.queryByTestId('cart-count')).toBeNull()
  })

  it.each([
    [1, '1', 'Cart, 1 item'],
    [3, '3', 'Cart, 3 items'],
    [99, '99', 'Cart, 99 items'],
    [100, '99+', 'Cart, 100 items'],
    [150, '99+', 'Cart, 150 items'],
  ])('count %i shows %s with name %s', (count, text, name) => {
    render(wrap(ready(count)))
    expect(screen.getByTestId('cart-count').textContent).toBe(text)
    expect(control().getAttribute('aria-label')).toBe(name)
  })

  it('shows no number and is aria-busy while loading', () => {
    render(wrap({ status: 'loading' }))
    expect(screen.queryByTestId('cart-count')).toBeNull()
    expect(control().getAttribute('aria-busy')).toBe('true')
  })

  it('shows no number and an unavailable name on error', () => {
    render(wrap({ status: 'error' }))
    expect(screen.queryByTestId('cart-count')).toBeNull()
    expect(control().getAttribute('aria-label')).toBe('Cart, count unavailable')
    expect(control().getAttribute('aria-busy')).not.toBe('true')
  })

  it('announces a count change in a polite live region, not the initial load', () => {
    const { rerender } = render(wrap({ status: 'loading' }))
    const region = screen.getByRole('status')
    expect(region.getAttribute('aria-live')).toBe('polite')
    rerender(wrap(ready(2)))
    expect(region.textContent).toBe('')
    rerender(wrap(ready(5)))
    expect(region.textContent).toBe('Cart, 5 items')
  })
})
