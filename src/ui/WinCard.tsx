import type { ReactNode } from 'react'
import type { Circuit } from '../circuit/types'
import { ui } from '../texts'
import { STAR } from '../routes'
import { Close, Flask, Next, Star } from './Icons'
import { Medal } from './Medal'
import { Mini, MiniTopic } from './Mini'
import { PrintButton } from './PrintSheet'

interface Props {
  heading?: string
  /** The chapter that this level completes. */
  completes?: number
  /** After a repair: how many there have been, and the way to the next one. */
  repair?: { chapter: number; count: number; onNext: () => void; next?: string }
  /** The star of the level, or the next one after a star. */
  star?: { won: boolean; open?: string; next?: string | null }
  /** An own board that is ready to be printed. */
  board?: Circuit
  /** A button that shows a different solution. */
  other?: ReactNode
  learned: string
  next: string | null
  onPlay?: () => void
  onClose: () => void
}

/** A star that is won. */
export const BigStar = () => <span className="big-star"><Star /></span>

export function WinCard({ heading, completes, repair, star, board, other, learned, next, onPlay, onClose }: Props) {
  return (
    <section className="win" role="status">
      <div className="win-lamp">{board ? <MiniTopic topic={board.pcb ? 'pcb' : 'board'} view="picture" /> : repair ? <Medal chapter={repair.chapter} sign={String(repair.count)} /> : star?.won && completes === undefined ? <BigStar /> : completes === undefined ? <Mini tight type="lamp" view="picture" light="bright" /> : <Medal chapter={completes} />}</div>
      <div className="win-text">
        {heading && <strong>{heading}</strong>}
        <p>{learned}</p>
      </div>
      <div className="win-buttons">
        {board
          ? <PrintButton circuit={board} className="primary"><span>{ui.print}</span></PrintButton>
          : repair
          ? <button type="button" className="primary" onClick={repair.onNext}><span>{repair.next ?? ui.nextRepair}</span><Next /></button>
          : star?.next !== undefined
          ? <a className="primary" href={star.next ? `#${STAR}${star.next}` : '#'}><span>{star.next ? ui.nextStar : ui.map}</span><Next /></a>
          : <a className="primary" href={next ? `#level-${next}` : '#'}><span>{next ? ui.next : ui.map}</span><Next /></a>}
        {star && !star.won
          ? <a className="round get-star" href={star.open} aria-label={ui.star} title={ui.star}><Star /></a>
          : onPlay && <button type="button" className="round" aria-label={ui.tryFree} title={ui.tryFree} onClick={onPlay}><Flask /></button>}
        {other}
        <button type="button" className="round" aria-label={ui.close} title={ui.close} onClick={onClose}><Close /></button>
      </div>
    </section>
  )
}
