import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { outline } from '../levels/outline'
import { reducedMotion } from '../parts/ticker'
import { ui } from '../texts'
import { chapterColor } from '../theme'
import { Sign } from './Medal'

interface ButtonProps {
  chapter: number
  won: boolean
  current: boolean
  onPress: () => void
}

/** A chapter as the sign of its badge. */
export const ChapterButton = ({ chapter, won, current, onPress }: ButtonProps) => {
  const { title, badge } = outline[chapter]
  return (
    <button
      type="button" className={won ? 'jump won' : 'jump'} style={chapterColor(chapter)}
      aria-label={won ? `${title}, ${ui.done}` : title} title={title} aria-current={current || undefined} onClick={onPress}
    >
      <Sign badge={badge} />
    </button>
  )
}

/** Browsers take up to 300 ms to turn a tap into a click. */
const CLICK_DELAY = 350

interface Props {
  /** The chapters whose badge is won. */
  won: boolean[]
  map: RefObject<HTMLElement | null>
  /** The height of one chapter on the map. */
  row: number
}

/** All chapters in one line. It appears at the top as soon as the page is scrolled, and leads to any of them. */
export function Jumps({ won, map, row }: Props) {
  const bar = useRef<HTMLElement>(null)
  /** The chapter that is in view, or null at the top of the page. */
  const [here, setHere] = useState<number | null>(null)

  useEffect(() => {
    const look = () => {
      const top = map.current!.getBoundingClientRect().top - bar.current!.offsetHeight
      const chapter = Math.floor(row * 0.4 - top) / row
      setHere(top > -8 ? null : Math.min(outline.length - 1, Math.floor(chapter)))
    }
    look()
    addEventListener('scroll', look, { passive: true })
    addEventListener('resize', look)
    return () => {
      removeEventListener('scroll', look)
      removeEventListener('resize', look)
    }
  }, [map, row])

  // On narrow screens the line is longer than the page is wide, so it follows.
  const follow = () => {
    const line = bar.current!
    const button = line.querySelector<HTMLElement>('[aria-current]')
    if (button && !busy.current) line.scrollLeft = button.offsetLeft - (line.clientWidth - button.offsetWidth) / 2
  }
  useEffect(follow, [here])

  /** A line that moves under a finger or a mouse would take the press away from its button. */
  const busy = useRef(false)
  const timer = useRef(0)
  const hold = () => {
    clearTimeout(timer.current)
    busy.current = true
  }
  const release = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') {
      busy.current = false
      follow()
    } else {
      // The click comes after the finger is gone, and Safari then looks again at what lies there.
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => (busy.current = false), CLICK_DELAY)
    }
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  const holding = { onPointerEnter: hold, onPointerDown: hold, onPointerLeave: release, onPointerCancel: release }

  const go = (chapter: number) => {
    const y = map.current!.getBoundingClientRect().top + scrollY + chapter * row - bar.current!.offsetHeight
    scrollTo({ top: y, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  return (
    <nav ref={bar} className={`jumps${here === null ? '' : ' shown'}`} aria-label={ui.chapters} {...holding}>
      {outline.map((c, i) => <ChapterButton key={c.title} chapter={i} won={won[i]} current={here === i} onPress={() => go(i)} />)}
    </nav>
  )
}
