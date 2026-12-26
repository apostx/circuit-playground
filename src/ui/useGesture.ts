import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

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

/** Where the page scrolls, a finger on an empty spot of the bench moves it. On anything that can be touched it must not. */
export function useScrollGuard(el: RefObject<SVGSVGElement | null>, grabs: (clientX: number, clientY: number) => boolean) {
  const latest = useRef(grabs)
  latest.current = grabs
  useLayoutEffect(() => {
    const svg = el.current!
    const onTouch = (e: TouchEvent) => {
      if (latest.current(e.touches[0].clientX, e.touches[0].clientY)) e.preventDefault()
    }
    svg.addEventListener('touchstart', onTouch, { passive: false })
    return () => svg.removeEventListener('touchstart', onTouch)
  }, [el])
}
