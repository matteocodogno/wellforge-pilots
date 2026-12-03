import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { SearchEmpty } from './SearchEmpty'

describe('SearchEmpty', () => {
  it('names the searched prefix (AC-3.6)', () => {
    renderWithProviders(<SearchEmpty prefix="xyz" />)
    expect(screen.getByText('No products start with "xyz"')).toBeInTheDocument()
  })

  it('renders the prefix as text, never as markup', () => {
    renderWithProviders(<SearchEmpty prefix="<b>x</b>" />)
    expect(screen.getByText('No products start with "<b>x</b>"')).toBeInTheDocument()
    expect(document.querySelector('b')).toBeNull()
  })

  it('wraps a long prefix', () => {
    renderWithProviders(<SearchEmpty prefix={'y'.repeat(100)} />)
    expect(screen.getByText(/^No products start with/)).toHaveClass('break-words')
  })
})
