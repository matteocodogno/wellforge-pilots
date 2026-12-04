import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CartProvider } from './CartProvider'
import { useCart } from './useCart'

type Cart = { itemCount: number; lines: { productRef: string; quantity: number }[] }
const cart = (itemCount: number): Cart => ({ itemCount, lines: [] })
const ok = (body: Cart) => new Response(JSON.stringify(body), { status: 200 })
const status = () => screen.getByTestId('state').textContent

let api: ReturnType<typeof useCart>
const Probe = () => {
  api = useCart()
  return (
    <p data-testid="state">{api.state.status === 'ready' ? api.state.count : api.state.status}</p>
  )
}
const renderProvider = () =>
  render(
    <CartProvider>
      <Probe />
    </CartProvider>
  )

const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('CartProvider', () => {
  it('loads the count from GET /api/cart with same-origin credentials', async () => {
    fetchMock.mockResolvedValueOnce(ok(cart(4)))
    renderProvider()
    expect(status()).toBe('loading')
    await waitFor(() => {
      expect(status()).toBe('4')
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/cart', { credentials: 'same-origin' })
  })

  it('goes to error on a 5xx without throwing', async () => {
    fetchMock.mockResolvedValueOnce(new Response('x', { status: 503 }))
    renderProvider()
    await waitFor(() => {
      expect(status()).toBe('error')
    })
  })

  it('goes to error on a network failure', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('network'))
    renderProvider()
    await waitFor(() => {
      expect(status()).toBe('error')
    })
  })

  it('sets the count from the add and remove responses', async () => {
    fetchMock.mockResolvedValueOnce(ok(cart(1)))
    renderProvider()
    await waitFor(() => {
      expect(status()).toBe('1')
    })

    fetchMock.mockResolvedValueOnce(ok(cart(3)))
    await act(() => api.addLine('sku-1', 2))
    expect(status()).toBe('3')
    const [url, init] = fetchMock.mock.calls[1] ?? []
    expect(url).toBe('/api/cart/lines')
    expect(init).toMatchObject({
      method: 'POST',
      credentials: 'same-origin',
      body: JSON.stringify({ productRef: 'sku-1', quantity: 2 }),
    })

    fetchMock.mockResolvedValueOnce(ok(cart(1)))
    await act(() => api.removeLine('sku-1'))
    expect(status()).toBe('1')
    expect(fetchMock.mock.calls[2]?.[0]).toBe('/api/cart/lines/sku-1')
    expect(fetchMock.mock.calls[2]?.[1]).toMatchObject({ method: 'DELETE' })
  })

  it('keeps the last confirmed count and rejects when a mutation fails', async () => {
    fetchMock.mockResolvedValueOnce(ok(cart(5)))
    renderProvider()
    await waitFor(() => {
      expect(status()).toBe('5')
    })

    fetchMock.mockResolvedValueOnce(new Response('x', { status: 400 }))
    let caught: unknown
    await act(async () => {
      await api.addLine('sku-1', 1).catch((e: unknown) => (caught = e))
    })
    expect(caught).toBeInstanceOf(Error)
    expect(status()).toBe('5')
  })

  it('ends at the last-issued response even when responses arrive out of order', async () => {
    fetchMock.mockResolvedValueOnce(ok(cart(0)))
    renderProvider()
    await waitFor(() => {
      expect(status()).toBe('0')
    })

    const resolvers: ((r: Response) => void)[] = []
    fetchMock.mockImplementation(() => new Promise<Response>((res) => resolvers.push(res)))
    let p1: Promise<void> = Promise.resolve()
    let p2: Promise<void> = Promise.resolve()
    act(() => {
      p1 = api.addLine('a', 1)
      p2 = api.addLine('a', 1)
    })
    await act(async () => {
      resolvers[1]?.(ok(cart(2)))
      await p2
    })
    await act(async () => {
      resolvers[0]?.(ok(cart(1)))
      await p1
    })
    expect(status()).toBe('2')
  })
})
