import { useEffect, useRef, useState } from 'react'

/** A small panel next to its button. It closes with Escape, or when something else is used. */
export function usePopup() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const leave = (e: Event) => {
      if (!box.current!.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current!.focus()
    }
    // Early, because the bench keeps presses to itself.
    addEventListener('pointerdown', leave, true)
    addEventListener('focusin', leave)
    addEventListener('keydown', escape)
    return () => {
      removeEventListener('pointerdown', leave, true)
      removeEventListener('focusin', leave)
      removeEventListener('keydown', escape)
    }
  }, [open])
  return { open, setOpen, box, button }
}
