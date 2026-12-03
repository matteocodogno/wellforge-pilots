import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import type { PaginationView } from '../types'
import { SearchPagination } from './SearchPagination'

const view = (over: Partial<PaginationView> = {}): PaginationView => ({
  pageIndex: 0,
  totalPages: 3,
  canPrevious: false,
  canNext: true,
  ...over,
})

const renderIt = (pagination: PaginationView) => {
  const onPrevious = vi.fn()
  const onNext = vi.fn()
  const utils = renderWithProviders(
    <SearchPagination pagination={pagination} onPrevious={onPrevious} onNext={onNext} />
  )
  return { onPrevious, onNext, ...utils }
}

describe('SearchPagination', () => {
  it('is a labelled nav with Previous, Page X of Y, Next in order (AC-4.1)', () => {
    renderIt(view())
    const nav = screen.getByRole('navigation', { name: 'Search results pages' })
    expect(nav.textContent).toBe('PreviousPage 1 of 3Next')
  })

  it('shows the 1-based page', () => {
    renderIt(view({ pageIndex: 1, canPrevious: true }))
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
  })

  it('disables Previous on the first page (AC-4.2)', () => {
    renderIt(view())
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled()
  })

  it('disables Next on the last page (AC-4.2)', () => {
    renderIt(view({ pageIndex: 2, canPrevious: true, canNext: false }))
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  it('disables both while loading (AC-4.5)', () => {
    renderIt(view({ canPrevious: false, canNext: false }))
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  it('calls the handlers', async () => {
    const user = userEvent.setup()
    const { onPrevious, onNext } = renderIt(view({ pageIndex: 1, canPrevious: true }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    expect(onNext).toHaveBeenCalledTimes(1)
    expect(onPrevious).toHaveBeenCalledTimes(1)
  })
})
