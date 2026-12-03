import { Stack, TextInput } from '@mantine/core'
import { useProductSearch } from '../hooks/useProductSearch'
import { useResultsFocus } from '../hooks/useResultsFocus'
import { PREFIX_MAX_LENGTH } from '../types'
import { SearchAnnouncer } from './SearchAnnouncer'
import { SearchEmpty } from './SearchEmpty'
import { SearchError } from './SearchError'
import { SearchPagination } from './SearchPagination'
import { SearchResults } from './SearchResults'
import { SearchStatus } from './SearchStatus'

export const ProductSearch = () => {
  const { input, setInput, view, next, previous, retry } = useProductSearch()
  const { ref, focus } = useResultsFocus()

  // Activating these disables or removes the button: move focus to the results region
  // first so it does not fall to <body>.
  const withFocus = (action: () => void) => () => {
    focus()
    action()
  }
  const pagination = view.kind === 'loading' || view.kind === 'results' ? view.pagination : null

  return (
    <Stack gap="md">
      <TextInput
        type="search"
        label="Search products by name"
        description={
          'Matches start at the beginning of a product name, for example "app" finds "Apple Watch".'
        }
        maxLength={PREFIX_MAX_LENGTH}
        value={input}
        onChange={(event) => {
          setInput(event.currentTarget.value)
        }}
      />
      <SearchAnnouncer view={view} />
      <section ref={ref} tabIndex={-1} aria-label="Search results" className="min-h-16">
        <Stack gap="sm">
          {view.kind === 'loading' && <SearchStatus />}
          {view.kind === 'results' && (
            <SearchResults items={view.items} totalElements={view.totalElements} />
          )}
          {view.kind === 'empty' && <SearchEmpty prefix={view.prefix} />}
          {view.kind === 'error' && <SearchError onRetry={withFocus(retry)} />}
          {pagination && (
            <SearchPagination
              pagination={pagination}
              onPrevious={withFocus(previous)}
              onNext={withFocus(next)}
            />
          )}
        </Stack>
      </section>
    </Stack>
  )
}
