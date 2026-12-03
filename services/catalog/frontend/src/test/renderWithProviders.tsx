import { MantineProvider } from '@mantine/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'

// A fresh QueryClient per call so no cache leaks between tests. Defaults are left
// untouched: the search query sets its own options (plan: Frontend components).
export const renderWithProviders = (ui: ReactElement): RenderResult => {
  const queryClient = new QueryClient()
  return render(
    <MantineProvider>
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
    </MantineProvider>
  )
}
