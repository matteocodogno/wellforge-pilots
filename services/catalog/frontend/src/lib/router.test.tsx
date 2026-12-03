import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { router } from './router'

describe('router', () => {
  it('renders the home page with the search box inside the app shell at /', async () => {
    router.update({ history: createMemoryHistory({ initialEntries: ['/'] }) })
    render(
      <MantineProvider>
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </MantineProvider>
    )
    expect(await screen.findByRole('heading')).toBeTruthy()
    expect(screen.getByRole('main')).toBeTruthy()
    expect(screen.getByRole('searchbox', { name: 'Search products by name' })).toBeInTheDocument()
  })

  it('has no route beyond / (D5: no new route or navigation)', () => {
    expect(Object.keys(router.routesByPath)).toEqual(['/'])
  })
})
