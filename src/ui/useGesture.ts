import { useRef, useState, type RefObject } from 'react'

/**
 * What the pointer is doing, both to draw it and to act on it. A quick release can arrive before the last
 * move is drawn, so event handlers read `now` instead of the drawn state.
 */
export function useGesture<G>(): [shown: G | null, now: RefObject<G | null>, set: (gesture: G | null) => void] {
  const [shown, show] = useState<G | null>(null)
  const now = useRef<G | null>(null)
  const set = (gesture: G | null) => {
    now.current = gesture
    show(gesture)
  }
  return [shown, now, set]
}
