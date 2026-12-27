import { useEffect, useRef, useState, type RefObject } from 'react'
import { chapters } from '../levels/levels'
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
  const { title, badge } = chapters[chapter]
  return (
    <button
      type="button" className={won ? 'jump won' : 'jump'} style={chapterColor(chapter)}
      aria-label={won ? `${title}, ${ui.done}` : title} title={title} aria-current={current || undefined} onClick={onPress}
    >
      <Sign badge={badge} />
    </button>
  )
}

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
      setHere(top > -8 ? null : Math.min(chapters.length - 1, Math.floor(chapter)))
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
  useEffect(() => {
    const line = bar.current!
    const button = here === null ? null : (line.children[here] as HTMLElement)
    if (button) line.scrollLeft = button.offsetLeft - (line.clientWidth - button.offsetWidth) / 2
  }, [here])

  const go = (chapter: number) => {
    const y = map.current!.getBoundingClientRect().top + scrollY + chapter * row - bar.current!.offsetHeight
    scrollTo({ top: y, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  return (
    <nav ref={bar} className={`jumps${here === null ? '' : ' shown'}`} aria-label={ui.chapters}>
      {chapters.map((c, i) => <ChapterButton key={c.title} chapter={i} won={won[i]} current={here === i} onPress={() => go(i)} />)}
    </nav>
  )
}
