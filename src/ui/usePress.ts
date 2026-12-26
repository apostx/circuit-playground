import { useEffect, useRef } from 'react'
import { press, release } from '../circuit/edit'
import type { Circuit } from '../circuit/types'

/** Even the quickest tap closes a push button long enough to see it, and for a relay to react. */
const SHORTEST = 140

/** A long press would otherwise open the menu of the browser. */
const noMenu = (e: Event) => e.preventDefault()

/** Push buttons are closed only while a finger, the mouse or a key holds them down. */
export function usePress(circuit: Circuit, onOperate?: (c: Circuit) => void) {
  const latest = useRef({ circuit, onOperate })
  latest.current = { circuit, onOperate }
  const since = useRef<number | null>(null)
  const timer = useRef(0)
  useEffect(() => () => {
    clearTimeout(timer.current)
    removeEventListener('contextmenu', noMenu)
  }, [])

  const change = (to: (c: Circuit) => Circuit) => {
    const next = to(latest.current.circuit)
    if (next !== latest.current.circuit) latest.current.onOperate?.(next)
  }
  return {
    press(id: string) {
      clearTimeout(timer.current)
      since.current = performance.now()
      addEventListener('contextmenu', noMenu)
      change((c) => press(c, id))
    },
    /** Does nothing when no button is held. */
    release() {
      if (since.current === null) return
      const left = SHORTEST - (performance.now() - since.current)
      since.current = null
      timer.current = window.setTimeout(() => {
        removeEventListener('contextmenu', noMenu)
        change(release)
      }, Math.max(0, left))
    },
  }
}
