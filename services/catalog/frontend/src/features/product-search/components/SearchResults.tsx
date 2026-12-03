import { List, Text } from '@mantine/core'
import type { ProductSummary } from '../types'

type SearchResultsProps = {
  readonly items: readonly ProductSummary[]
  readonly totalElements: number
}

export const SearchResults = ({ items, totalElements }: SearchResultsProps) => (
  <>
    <Text fw={500}>{totalElements === 1 ? '1 product' : `${String(totalElements)} products`}</Text>
    <List listStyleType="none" spacing="xs" withPadding={false}>
      {items.map((item) => (
        <List.Item key={item.id} className="break-words">
          {item.name}
        </List.Item>
      ))}
    </List>
  </>
)
