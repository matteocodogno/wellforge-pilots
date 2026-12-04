import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'

const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('renders the header above the home page, with the count from the API', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ itemCount: 7, lines: [] }), { status: 200 })
    )
    render(<App />)
    const header = screen.getByRole('banner')
    const main = screen.getByRole('main')
    expect(header.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cart, 7 items' })).toBeTruthy()
    })
  })

  it('still renders the page when the cart request fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('network'))
    render(<App />)
    expect(screen.getByRole('main')).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cart, count unavailable' })).toBeTruthy()
    })
  })
})
