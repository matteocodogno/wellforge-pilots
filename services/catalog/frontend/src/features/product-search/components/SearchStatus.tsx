import { Group, Loader, Text } from '@mantine/core'

// Mounted only while loading. The only element with role="status" in the slice.
export const SearchStatus = () => (
  <Group role="status" aria-busy="true" gap="xs">
    <Loader size="sm" />
    <Text>Searching…</Text>
  </Group>
)
