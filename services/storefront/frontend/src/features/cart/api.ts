// Cart API client. The browser only ever calls the relative `/api/cart…` path; Vite proxies
// it to the backend (see vite.config.ts), so the cart cookie stays same-origin.

export type Cart = {
  itemCount: number
  lines: { productRef: string; quantity: number }[]
}

const request = async (path: string, init: RequestInit = {}): Promise<Cart> => {
  const response = await fetch(path, { ...init, credentials: 'same-origin' })
  if (!response.ok) {
    throw new Error(`Cart request failed: ${String(response.status)}`)
  }
  return (await response.json()) as Cart
}

export const fetchCart = (): Promise<Cart> => request('/api/cart')

export const addCartLine = (productRef: string, quantity: number): Promise<Cart> =>
  request('/api/cart/lines', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productRef, quantity }),
  })

export const removeCartLine = (productRef: string): Promise<Cart> =>
  request(`/api/cart/lines/${encodeURIComponent(productRef)}`, { method: 'DELETE' })
