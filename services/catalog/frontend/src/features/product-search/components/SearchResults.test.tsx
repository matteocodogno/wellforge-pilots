import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { SearchResults } from './SearchResults'

const items = [
  { id: 2, name: 'apple pie' },
  { id: 1, name: 'Apple Watch' },
]

describe('SearchResults', () => {
  it('lists names in the given order with the total count (AC-3.5)', () => {
    renderWithProviders(<SearchResults items={items} totalElements={45} />)
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'apple pie',
      'Apple Watch',
    ])
    expect(screen.getByText('45 products')).toBeInTheDocument()
  })

  it('uses the singular for one product', () => {
    renderWithProviders(<SearchResults items={items.slice(0, 1)} totalElements={1} />)
    expect(screen.getByText('1 product')).toBeInTheDocument()
  })

  it('wraps long unbroken names', () => {
    const long = [{ id: 1, name: 'x'.repeat(100) }]
    renderWithProviders(<SearchResults items={long} totalElements={1} />)
    expect(screen.getByRole('listitem')).toHaveClass('break-words')
  })
})
