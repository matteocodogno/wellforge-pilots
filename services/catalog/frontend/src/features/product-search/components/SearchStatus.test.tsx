import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { SearchStatus } from './SearchStatus'

describe('SearchStatus', () => {
  it('is a busy status region with the loading text (AC-3.4)', () => {
    renderWithProviders(<SearchStatus />)
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-busy', 'true')
    expect(status).toHaveTextContent('Searching…')
  })
})
