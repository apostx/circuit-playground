import { useLayoutEffect, useRef, useState } from 'react'
import type { Point } from '../circuit/types'
import type { Advice } from './advice'

/** Room around the finger tip, in pixels. */
const TIP = 26
/** From the best place to the last resort. The styles say where they are. */
const PLACES = ['', 'up', 'left', 'right', 'up left', 'up right']

/** What to do next. The text stays away from the places that the hand shows. */
export function AdviceText({ text, hand }: Advice) {
  const label = useRef<HTMLParagraphElement>(null)
  const [place, setPlace] = useState(PLACES[0])
  useLayoutEffect(() => {
    const box = label.current!
    const spots = [...box.parentElement!.querySelectorAll<SVGGraphicsElement>('.hand circle, .hand.tap')].map((e): Point => {
      const { x, y, width, height } = e.getBoundingClientRect()
      return e.matches('.tap') ? { x: x + width / 2, y } : { x: x + width / 2, y: y + height / 2 }
    })
    // On small phones the page is about to scroll to its end.
    const hidden = document.documentElement.scrollHeight - innerHeight - scrollY
    const isFree = (name: string) => {
      box.className = `advice ${name}`
      const { left, right, top, bottom } = box.getBoundingClientRect()
      return top >= hidden && spots.every((s) => s.x < left - TIP || s.x > right + TIP || s.y < top - TIP || s.y > bottom + TIP)
    }
    const free = PLACES.find(isFree) ?? PLACES[0]
    box.className = `advice ${free}`
    setPlace(free)
  }, [hand])
  return <p ref={label} className={`advice ${place}`} role="status">{text}</p>
}
