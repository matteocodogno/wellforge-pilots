import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import type { PaginationView, SearchView } from '../types'
import { SearchAnnouncer } from './SearchAnnouncer'

const pagination: PaginationView = {
  pageIndex: 1,
  totalPages: 3,
  canPrevious: true,
  canNext: true,
}
const results = (totalElements: number, p: PaginationView | null): SearchView => ({
  kind: 'results',
  items: [{ id: 1, name: 'Apple' }],
  totalElements,
  pagination: p,
})

const announcer = () => screen.getByTestId('search-announcer')

describe('SearchAnnouncer', () => {
  it('is a persistent polite atomic live region with no role', () => {
    renderWithProviders(<SearchAnnouncer view={{ kind: 'idle' }} />)
    expect(announcer()).toHaveAttribute('aria-live', 'polite')
    expect(announcer()).toHaveAttribute('aria-atomic', 'true')
    expect(announcer()).not.toHaveAttribute('role')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it.each<[string, SearchView]>([
    ['idle', { kind: 'idle' }],
    ['loading', { kind: 'loading', pagination: null }],
    ['error', { kind: 'error' }],
  ])('is empty for %s', (_name, view) => {
    renderWithProviders(<SearchAnnouncer view={view} />)
    expect(announcer()).toBeEmptyDOMElement()
  })

  it('announces count and page for multi-page results', () => {
    renderWithProviders(<SearchAnnouncer view={results(45, pagination)} />)
    expect(announcer()).toHaveTextContent('45 products. Page 2 of 3.')
  })

  it('omits the page part for a single page', () => {
    renderWithProviders(<SearchAnnouncer view={results(2, null)} />)
    expect(announcer()).toHaveTextContent(/^2 products\.$/)
  })

  it('uses the singular', () => {
    renderWithProviders(<SearchAnnouncer view={results(1, null)} />)
    expect(announcer()).toHaveTextContent(/^1 product\.$/)
  })

  it('announces the empty message', () => {
    renderWithProviders(<SearchAnnouncer view={{ kind: 'empty', prefix: 'xyz' }} />)
    expect(announcer()).toHaveTextContent('No products start with "xyz"')
  })
})
