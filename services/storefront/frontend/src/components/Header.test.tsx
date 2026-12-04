import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { config } from '@/config'
import { CartContext } from '@/features/cart/useCart'
import { Header } from './Header'

const noop = () => Promise.resolve()

describe('Header', () => {
  it('shows the app name and the cart control, with no navigation', () => {
    render(
      <CartContext.Provider
        value={{ state: { status: 'ready', count: 2 }, addLine: noop, removeLine: noop }}
      >
        <Header />
      </CartContext.Provider>
    )
    const header = screen.getByRole('banner')
    expect(header.textContent).toContain(config.appName)
    expect(screen.getByRole('button', { name: 'Cart, 2 items' })).toBeTruthy()
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
