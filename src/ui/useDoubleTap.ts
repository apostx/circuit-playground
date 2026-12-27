import { useRef } from 'react'

/** As long as fresh tool buttons let taps through, see `let-through` in `styles.css`. */
const WITHIN = 400

/** Recognises the second of two quick taps on the same thing, for mouse, pen and finger alike. */
export function useDoubleTap(): (id: string) => boolean {
  const last = useRef({ id: '', time: -Infinity })
  return (id) => {
    const now = performance.now()
    const second = last.current.id === id && now - last.current.time < WITHIN
    last.current = { id: second ? '' : id, time: now }
    return second
  }
}
