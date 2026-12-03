import { Alert, Button, Stack } from '@mantine/core'

type SearchErrorProps = { readonly onRetry: () => void }

// The server's message is never shown.
export const SearchError = ({ onRetry }: SearchErrorProps) => (
  <Alert color="red" role="alert">
    <Stack gap="xs" align="flex-start">
      <span>Something went wrong while searching.</span>
      <Button variant="default" onClick={onRetry}>
        Retry
      </Button>
    </Stack>
  </Alert>
)
