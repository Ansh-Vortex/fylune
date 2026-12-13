import * as React from 'react'

/**
 * Radix dialogs return focus to their `Trigger` when they close. Most dialogs in
 * Fylune are opened from code (controlled `open`) without a Trigger, so focus
 * fell back to `<body>` and keyboard users lost their place. This remembers what
 * had focus when the dialog opened and returns focus there on close.
 *
 * A caller's own handlers run first; if one calls `event.preventDefault()`,
 * its choice wins.
 */
export function useReturnFocus(
  onOpenAutoFocus?: (event: Event) => void,
  onCloseAutoFocus?: (event: Event) => void,
) {
  const openerRef = React.useRef<HTMLElement | null>(null)

  return {
    onOpenAutoFocus: (event: Event) => {
      const active = document.activeElement
      openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null
      onOpenAutoFocus?.(event)
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event)
      const opener = openerRef.current
      openerRef.current = null
      if (event.defaultPrevented || !opener?.isConnected) return
      event.preventDefault()
      opener.focus({ preventScroll: true })
    },
  }
}
