import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedSearchTerm } from './useDebouncedSearchTerm'

describe('useDebouncedSearchTerm', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const setup = (initial: string) =>
    renderHook(({ raw }: { raw: string }) => useDebouncedSearchTerm(raw), {
      initialProps: { raw: initial },
    })

  it('starts empty for blank input', () => {
    expect(setup('').result.current).toBe('')
  })

  it('emits the trimmed value only after 300 ms of quiet, nothing at 299 ms', () => {
    const { result, rerender } = setup('')
    rerender({ raw: '  app ' })

    act(() => void vi.advanceTimersByTime(299))
    expect(result.current).toBe('')

    act(() => void vi.advanceTimersByTime(1))
    expect(result.current).toBe('app')
  })

  it('never emits intermediate values while typing faster than 300 ms', () => {
    const { result, rerender } = setup('')
    const seen: string[] = []
    for (const raw of ['a', 'ap', 'app']) {
      rerender({ raw })
      seen.push(result.current)
      act(() => void vi.advanceTimersByTime(100))
    }
    expect(seen).toEqual(['', '', ''])
    expect(result.current).toBe('')

    act(() => void vi.advanceTimersByTime(200))
    expect(result.current).toBe('app')
  })

  it('returns to "" immediately when the input becomes blank or whitespace', () => {
    const { result, rerender } = setup('')
    rerender({ raw: 'app' })
    act(() => void vi.advanceTimersByTime(300))
    expect(result.current).toBe('app')

    rerender({ raw: '   ' })
    expect(result.current).toBe('')
  })

  it('discards a pending debounce when the input is cleared', () => {
    const { result, rerender } = setup('')
    rerender({ raw: 'app' })
    act(() => void vi.advanceTimersByTime(100))
    rerender({ raw: '' })
    act(() => void vi.advanceTimersByTime(1000))
    expect(result.current).toBe('')
  })

  it('waits a full 300 ms when the same text is cleared and retyped', () => {
    const { result, rerender } = setup('')
    rerender({ raw: 'app' })
    act(() => void vi.advanceTimersByTime(300))
    rerender({ raw: '' })
    expect(result.current).toBe('')

    rerender({ raw: 'app' })
    expect(result.current).toBe('')
    act(() => void vi.advanceTimersByTime(299))
    expect(result.current).toBe('')
    act(() => void vi.advanceTimersByTime(1))
    expect(result.current).toBe('app')
  })

  it('does not restart the timer when only surrounding whitespace changes', () => {
    const { result, rerender } = setup('')
    rerender({ raw: 'app' })
    act(() => void vi.advanceTimersByTime(200))
    rerender({ raw: 'app ' })
    act(() => void vi.advanceTimersByTime(100))
    expect(result.current).toBe('app')
  })
})
