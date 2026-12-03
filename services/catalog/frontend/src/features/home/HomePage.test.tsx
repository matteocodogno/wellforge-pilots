import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { HomePage } from './HomePage'

describe('HomePage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('renders the app name heading', () => {
    renderWithProviders(<HomePage />)
    expect(screen.getByRole('heading')).toBeInTheDocument()
  })

  it('replaces the scaffold text with a labelled, keyboard-focusable search box (AC-3.1)', async () => {
    renderWithProviders(<HomePage />)
    expect(screen.queryByText(/to get started/)).toBeNull()

    await userEvent.setup().tab()

    expect(screen.getByRole('searchbox', { name: 'Search products by name' })).toHaveFocus()
    expect(screen.getByText(/Matches start at the beginning of a product name/)).toBeVisible()
  })

  it('sends no request on render', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    renderWithProviders(<HomePage />)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
