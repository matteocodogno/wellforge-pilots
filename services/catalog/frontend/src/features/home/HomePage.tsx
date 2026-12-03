import { Title, Stack } from '@mantine/core'
import { config } from '@/config'
import { ProductSearch } from '@/features/product-search/components/ProductSearch'

export const HomePage = () => (
  <Stack className="p-8">
    <Title order={1}>{config.appName}</Title>
    <ProductSearch />
  </Stack>
)
