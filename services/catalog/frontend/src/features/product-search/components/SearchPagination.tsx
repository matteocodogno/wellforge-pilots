import { Button, Group, Text } from '@mantine/core'
import type { PaginationView } from '../types'

type SearchPaginationProps = {
  readonly pagination: PaginationView
  readonly onPrevious: () => void
  readonly onNext: () => void
}

// Previous / Next only: Mantine's Pagination offers page-number jumps, a non-goal.
export const SearchPagination = ({ pagination, onPrevious, onNext }: SearchPaginationProps) => (
  <nav aria-label="Search results pages">
    <Group gap="sm" wrap="wrap">
      <Button variant="default" disabled={!pagination.canPrevious} onClick={onPrevious}>
        Previous
      </Button>
      <Text>
        Page {pagination.pageIndex + 1} of {pagination.totalPages}
      </Text>
      <Button variant="default" disabled={!pagination.canNext} onClick={onNext}>
        Next
      </Button>
    </Group>
  </nav>
)
