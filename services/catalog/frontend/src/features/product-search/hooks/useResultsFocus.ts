import { useCallback, useRef } from 'react'

// Ref for the always-mounted results region (`tabIndex={-1}`) plus a `focus()` that moves
// keyboard focus there. Activating Next, Previous or Retry disables or removes that button,
// which would otherwise drop focus to <body>. No-op while the region is not mounted.
export const useResultsFocus = () => {
  const ref = useRef<HTMLElement | null>(null)
  const focus = useCallback(() => {
    ref.current?.focus()
  }, [])
  return { ref, focus }
}
