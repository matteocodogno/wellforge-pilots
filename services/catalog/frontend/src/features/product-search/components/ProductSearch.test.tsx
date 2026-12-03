import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchPage, stubDeferredFetch, type PendingCall } from '@/test/fetchStub'
import { renderWithProviders } from '@/test/renderWithProviders'
import { ProductSearch } from './ProductSearch'

const box = () => screen.getByRole('searchbox', { name: 'Search products by name' })
const region = () => screen.getByRole('region', { name: 'Search results' })
const announcer = () => screen.getByTestId('search-announcer')
const names = () => screen.queryAllByRole('listitem').map((li) => li.textContent)
const multi = (list: string[], page = 0) =>
  searchPage(list, { page, totalPages: 3, totalElements: 45 })

const setup = () => {
  const calls = stubDeferredFetch()
  const user = userEvent.setup()
  renderWithProviders(<ProductSearch />)
  return { calls, user }
}

const settle = (call: PendingCall | undefined, body: unknown, status = 200) => {
  act(() => {
    call?.resolveJson(body, status)
  })
}

const waitForCalls = (calls: PendingCall[], n: number) =>
  waitFor(() => {
    expect(calls).toHaveLength(n)
  })

// Type, wait out the debounce, return the new call.
const search = async (
  user: ReturnType<typeof userEvent.setup>,
  calls: PendingCall[],
  text: string
) => {
  const before = calls.length
  await user.type(box(), text)
  await waitForCalls(calls, before + 1)
  return calls[before]
}

// Search, resolve with `body`, wait for results.
const searchAndResolve = async (
  user: ReturnType<typeof userEvent.setup>,
  calls: PendingCall[],
  text: string,
  body: unknown
) => {
  settle(await search(user, calls, text), body)
  await screen.findAllByRole('listitem')
}

describe('ProductSearch', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  describe('idle (AC-3.1, AC-3.2)', () => {
    it('shows the labelled input and hint, no status, list, alert or empty text', () => {
      const { calls } = setup()
      expect(box()).toBeInTheDocument()
      expect(screen.getByText(/Matches start at the beginning of a product name/)).toBeVisible()
      expect(screen.queryByRole('status')).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByRole('list')).toBeNull()
      expect(screen.queryByText(/No products start with/)).toBeNull()
      expect(calls).toHaveLength(0)
    })

    it('sends nothing for whitespace-only input', async () => {
      const { calls, user } = setup()
      await user.type(box(), '   ')
      await new Promise((r) => setTimeout(r, 400))
      expect(calls).toHaveLength(0)
      expect(screen.queryByRole('status')).toBeNull()
    })
  })

  describe('debounce (AC-3.3)', () => {
    it('sends one request at 300 ms for the final text and none for intermediates', async () => {
      vi.useFakeTimers()
      const calls = stubDeferredFetch()
      renderWithProviders(<ProductSearch />)

      // fireEvent, not user-event: RTL's asyncWrapper hangs on vitest fake timers.
      for (const value of ['a', 'ap', 'app']) {
        fireEvent.change(box(), { target: { value } })
        await act(async () => {
          await vi.advanceTimersByTimeAsync(100)
        })
      }
      await act(async () => {
        await vi.advanceTimersByTimeAsync(199)
      })
      expect(calls).toHaveLength(0)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1)
      })
      expect(calls).toHaveLength(1)
      expect(calls[0]?.url.searchParams.get('prefix')).toBe('app')
    })

    it('still sends exactly one request when the server answers 400', async () => {
      const { calls, user } = setup()
      settle(await search(user, calls, 'app'), { message: 'bad' }, 400)
      await screen.findByRole('alert')
      await new Promise((r) => setTimeout(r, 50))
      expect(calls).toHaveLength(1)
    })
  })

  describe('loading (AC-3.4)', () => {
    it('shows a busy status from the first keystroke and nothing else', async () => {
      const { calls, user } = setup()
      await user.type(box(), 'a')
      expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true')
      await waitForCalls(calls, 1)
      expect(screen.getAllByRole('status')).toHaveLength(1)
      expect(screen.queryByRole('list')).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByText(/No products start with/)).toBeNull()
    })
  })

  describe('results and empty (AC-3.5, AC-3.6)', () => {
    it('lists names in API order with the total, and no status', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', searchPage(['apple pie', 'Apple Watch']))
      expect(names()).toEqual(['apple pie', 'Apple Watch'])
      expect(screen.getByText('2 products')).toBeInTheDocument()
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('uses the singular for one match', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', searchPage(['Apple Watch']))
      expect(screen.getByText('1 product')).toBeInTheDocument()
    })

    it('shows the empty message with the prefix and no pagination', async () => {
      const { calls, user } = setup()
      settle(await search(user, calls, 'xyz'), searchPage([]))
      // The announcer repeats the message for screen readers; assert the visible one.
      expect(await within(region()).findByText('No products start with "xyz"')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Previous' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    })
  })

  describe('failure and retry (AC-3.7)', () => {
    it.each([
      ['network failure', (c: PendingCall | undefined) => c?.reject()],
      ['400', (c: PendingCall | undefined) => c?.resolveJson({ message: 'bad' }, 400)],
      ['500', (c: PendingCall | undefined) => c?.resolveJson({ message: 'Internal error' }, 500)],
    ])('shows an alert and Retry after a %s, and no stale results', async (_name, fail) => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', searchPage(['Apple']))

      await user.type(box(), 'l')
      await waitForCalls(calls, 2)
      act(() => {
        fail(calls[1])
      })

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Something went wrong while searching.'
      )
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
      expect(screen.queryByRole('listitem')).toBeNull()
      expect(screen.queryByText('Apple')).toBeNull()

      await user.click(screen.getByRole('button', { name: 'Retry' }))
      await waitForCalls(calls, 3)
      expect(calls[2]?.url.href).toBe(calls[1]?.url.href)
      expect(screen.getByRole('status')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })

  describe('out-of-order responses (AC-3.8)', () => {
    it('never renders the older response', async () => {
      const { calls, user } = setup()
      const ap = await search(user, calls, 'ap')
      const apple = await search(user, calls, 'ple')
      expect(apple?.url.searchParams.get('prefix')).toBe('apple')

      settle(apple, searchPage(['Apple']))
      await screen.findByText('Apple')
      settle(ap, searchPage(['stale ap result']))
      await new Promise((r) => setTimeout(r, 30))
      expect(names()).toEqual(['Apple'])
      expect(screen.queryByText('stale ap result')).toBeNull()
    })

    it('keeps loading when the older response arrives while the newer is pending', async () => {
      const { calls, user } = setup()
      const ap = await search(user, calls, 'ap')
      await search(user, calls, 'ple')

      settle(ap, searchPage(['stale ap result']))
      await new Promise((r) => setTimeout(r, 30))
      expect(screen.getByRole('status')).toBeInTheDocument()
      expect(screen.queryByText('stale ap result')).toBeNull()
    })
  })

  describe('clearing (AC-3.9)', () => {
    it('returns to idle at once from results', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', searchPage(['Apple']))
      await user.clear(box())
      expect(screen.queryByRole('listitem')).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('returns to idle when deleted down to whitespace', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'a', searchPage(['Apple']))
      await user.type(box(), '{Backspace} ')
      expect(screen.queryByRole('listitem')).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('never sends a request when cleared within the debounce', async () => {
      const { calls, user } = setup()
      await user.type(box(), 'app')
      await user.clear(box())
      await new Promise((r) => setTimeout(r, 400))
      expect(calls).toHaveLength(0)
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('aborts the in-flight request and ignores a late response', async () => {
      const { calls, user } = setup()
      const call = await search(user, calls, 'app')
      await user.clear(box())
      await waitFor(() => {
        expect(call?.signal?.aborted).toBe(true)
      })
      settle(call, searchPage(['late']))
      expect(screen.queryByText('late')).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('returns to idle after select-all and delete', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', searchPage(['Apple']))
      await user.type(box(), '{Control>}a{/Control}{Delete}')
      expect(screen.queryByRole('listitem')).toBeNull()
    })
  })

  describe('input bound and encoding (AC-3.10, AC-3.11)', () => {
    it('caps typing at 100 characters', async () => {
      const { user } = setup()
      expect(box()).toHaveAttribute('maxlength', '100')
      await user.type(box(), 'x'.repeat(101))
      expect((box() as HTMLInputElement).value).toHaveLength(100)
    })

    it('caps a paste at 100 characters', async () => {
      const { user } = setup()
      await user.click(box())
      await user.paste('y'.repeat(150))
      expect((box() as HTMLInputElement).value).toHaveLength(100)
    })

    it('sends special characters intact and shows the match', async () => {
      const { calls, user } = setup()
      const call = await search(user, calls, '100% & #+é')
      expect(call?.url.searchParams.get('prefix')).toBe('100% & #+é')
      settle(call, searchPage(['100% & #+é Special']))
      expect(await screen.findByText('100% & #+é Special')).toBeInTheDocument()
    })
  })

  describe('pagination (US-4)', () => {
    it('shows Previous, Page 1 of 3, Next with Previous disabled (AC-4.1, AC-4.2)', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', multi(['A']))
      expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled()
    })

    it('shows no controls for a single page (AC-4.1)', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', searchPage(['A']))
      expect(screen.queryByRole('navigation')).toBeNull()
    })

    it('disables Next on the last page (AC-4.2)', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', multi(['A']))
      await user.click(screen.getByRole('button', { name: 'Next' }))
      await waitForCalls(calls, 2)
      settle(calls[1], multi(['B'], 1))
      await screen.findByText('Page 2 of 3')
      await user.click(screen.getByRole('button', { name: 'Next' }))
      await waitForCalls(calls, 3)
      settle(calls[2], multi(['C'], 2))
      await screen.findByText('Page 3 of 3')
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    })

    it('Next requests page+1 with loading, Previous requests a new page 0 (AC-4.3, AC-4.5, AC-4.7)', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', multi(['A']))

      await user.click(screen.getByRole('button', { name: 'Next' }))
      await waitForCalls(calls, 2)
      expect(calls[1]?.url.searchParams.get('prefix')).toBe('app')
      expect(calls[1]?.url.searchParams.get('page')).toBe('1')
      expect(screen.getByRole('status')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
      await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(calls).toHaveLength(2)

      settle(calls[1], multi(['B'], 1))
      await screen.findByText('Page 2 of 3')
      expect(screen.queryByRole('status')).toBeNull()

      await user.click(screen.getByRole('button', { name: 'Previous' }))
      await waitForCalls(calls, 3)
      expect(calls[2]?.url.searchParams.get('page')).toBe('0')
      expect(screen.getByRole('status')).toBeInTheDocument()
      expect(calls.every((c) => c.url.searchParams.get('size') === '20')).toBe(true)
      expect(screen.queryByRole('combobox')).toBeNull()
    })

    it('resets to page 0 when the text changes (AC-4.4)', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', multi(['A']))
      await user.click(screen.getByRole('button', { name: 'Next' }))
      await waitForCalls(calls, 2)
      settle(calls[1], multi(['B'], 1))
      await screen.findByText('Page 2 of 3')

      const call = await search(user, calls, 'l')
      expect(call?.url.searchParams.get('prefix')).toBe('appl')
      expect(call?.url.searchParams.get('page')).toBe('0')
      settle(call, multi(['Apple']))
      await screen.findByText('Page 1 of 3')
      expect(
        calls.some(
          (c) =>
            c.url.searchParams.get('prefix') === 'appl' && c.url.searchParams.get('page') !== '0'
        )
      ).toBe(false)
    })

    it('retries the same page after a failure (AC-4.6)', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', multi(['A']))
      await user.click(screen.getByRole('button', { name: 'Next' }))
      await waitForCalls(calls, 2)
      settle(calls[1], { message: 'Internal error' }, 500)
      await user.click(await screen.findByRole('button', { name: 'Retry' }))
      await waitForCalls(calls, 3)
      expect(calls[2]?.url.searchParams.get('page')).toBe('1')
    })
  })

  describe('accessibility additions', () => {
    it('keeps the results region mounted in every state', async () => {
      const { calls, user } = setup()
      expect(region()).toHaveAttribute('tabindex', '-1')
      await searchAndResolve(user, calls, 'app', searchPage(['A']))
      expect(region()).toBeInTheDocument()
    })

    it('moves focus to the results region after Next, Previous and Retry', async () => {
      const { calls, user } = setup()
      await searchAndResolve(user, calls, 'app', multi(['A']))

      await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(region()).toHaveFocus()
      await waitForCalls(calls, 2)
      settle(calls[1], multi(['B'], 1))
      await screen.findByText('Page 2 of 3')

      await user.click(screen.getByRole('button', { name: 'Previous' }))
      expect(region()).toHaveFocus()
      await waitForCalls(calls, 3)
      settle(calls[2], { message: 'x' }, 500)
      await user.click(await screen.findByRole('button', { name: 'Retry' }))
      expect(region()).toHaveFocus()
    })

    it('keeps focus in the input while typing', async () => {
      const { user } = setup()
      await user.type(box(), 'ab')
      expect(box()).toHaveFocus()
    })

    it('announces results and the empty state, and stays silent otherwise', async () => {
      const { calls, user } = setup()
      expect(announcer()).toBeEmptyDOMElement()

      const call = await search(user, calls, 'app')
      expect(announcer()).toBeEmptyDOMElement()
      settle(call, multi(['A']))
      await screen.findAllByRole('listitem')
      expect(announcer()).toHaveTextContent('45 products. Page 1 of 3.')

      await user.clear(box())
      expect(announcer()).toBeEmptyDOMElement()
      const empty = await search(user, calls, 'zz')
      settle(empty, searchPage([]))
      await within(region()).findByText('No products start with "zz"')
      expect(announcer()).toHaveTextContent('No products start with "zz"')
    })

    it('has exactly one role=status, only while loading', async () => {
      const { calls, user } = setup()
      expect(screen.queryAllByRole('status')).toHaveLength(0)
      const call = await search(user, calls, 'app')
      expect(screen.getAllByRole('status')).toHaveLength(1)
      settle(call, searchPage(['A']))
      await screen.findAllByRole('listitem')
      expect(screen.queryAllByRole('status')).toHaveLength(0)
    })
  })
})
