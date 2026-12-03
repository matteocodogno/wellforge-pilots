import { render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { useResultsFocus } from './useResultsFocus'

const Harness = () => {
  const { ref, focus } = useResultsFocus()
  return (
    <>
      <button type="button" onClick={focus}>
        go
      </button>
      <section ref={ref} tabIndex={-1} aria-label="Search results" />
    </>
  )
}

describe('useResultsFocus', () => {
  it('moves focus to the tabIndex -1 results region', async () => {
    render(<Harness />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'go' }))
    expect(screen.getByRole('region', { name: 'Search results' })).toHaveFocus()
  })

  it('is a no-op when the region is not mounted', () => {
    const { result } = renderHook(() => useResultsFocus())
    expect(() => {
      result.current.focus()
    }).not.toThrow()
    expect(document.body).toHaveFocus()
  })
})
