import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { SearchError } from './SearchError'

describe('SearchError', () => {
  it('is an alert with a fixed message and a Retry button (AC-3.7)', () => {
    renderWithProviders(<SearchError onRetry={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong while searching.')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('calls onRetry when Retry is activated', async () => {
    const onRetry = vi.fn()
    renderWithProviders(<SearchError onRetry={onRetry} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
