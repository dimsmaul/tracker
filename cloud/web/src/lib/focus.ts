import { useRef } from 'react'

let last: HTMLElement | null = null

document.addEventListener('focusin', (event) => {
  const target = event.target
  if (target instanceof HTMLElement && !target.closest('[role=menu]')) last = target
})

export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null)
  return {
    onOpenAutoFocus: () => {
      opener.current = last
    },
    onCloseAutoFocus: (event: Event) => {
      if (!opener.current?.isConnected) return
      event.preventDefault()
      opener.current.focus()
    },
  }
}
