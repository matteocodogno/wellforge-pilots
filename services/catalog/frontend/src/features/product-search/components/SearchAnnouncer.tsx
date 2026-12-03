import { VisuallyHidden } from '@mantine/core'
import type { SearchView } from '../types'

type SearchAnnouncerProps = { readonly view: SearchView }

const announcementFor = (view: SearchView): string => {
  switch (view.kind) {
    case 'results': {
      const count =
        view.totalElements === 1 ? '1 product.' : `${String(view.totalElements)} products.`
      const { pagination } = view
      return pagination
        ? `${count} Page ${String(pagination.pageIndex + 1)} of ${String(pagination.totalPages)}.`
        : count
    }
    case 'empty':
      return `No products start with "${view.prefix}"`
    case 'idle':
    case 'loading':
    case 'error':
      // Loading repeats on every debounce and the error has its own role="alert".
      return ''
  }
}

// Persistent polite live region: it must exist before its text changes for a screen reader
// to announce. No `role`, so it never collides with SearchStatus's role="status".
export const SearchAnnouncer = ({ view }: SearchAnnouncerProps) => (
  <VisuallyHidden aria-live="polite" aria-atomic="true" data-testid="search-announcer">
    {announcementFor(view)}
  </VisuallyHidden>
)
