import { Text } from '@mantine/core'

type SearchEmptyProps = { readonly prefix: string }

// The prefix is user text: rendered as a text node, never as HTML.
export const SearchEmpty = ({ prefix }: SearchEmptyProps) => (
  <Text className="break-words">{`No products start with "${prefix}"`}</Text>
)
