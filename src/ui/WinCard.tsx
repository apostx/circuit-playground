import { ui } from '../texts'
import { Close, Flask, Next } from './Icons'
import { Medal } from './Medal'
import { Mini } from './Mini'

interface Props {
  heading?: string
  /** The chapter that this level completes. */
  completes?: number
  /** After a repair: how many there have been, and the way to the next one. */
  repair?: { chapter: number; count: number; onNext: () => void; next?: string }
  learned: string
  next: string | null
  onPlay: () => void
  onClose: () => void
}

export function WinCard({ heading, completes, repair, learned, next, onPlay, onClose }: Props) {
  return (
    <section className="win" role="status">
      <div className="win-lamp">{repair ? <Medal chapter={repair.chapter} sign={String(repair.count)} /> : completes === undefined ? <Mini tight type="lamp" view="picture" light="bright" /> : <Medal chapter={completes} />}</div>
      <div className="win-text">
        {heading && <strong>{heading}</strong>}
        <p>{learned}</p>
      </div>
      <div className="win-buttons">
        {repair
          ? <button type="button" className="primary" onClick={repair.onNext}><span>{repair.next ?? ui.nextRepair}</span><Next /></button>
          : <a className="primary" href={next ? `#level-${next}` : '#'}><span>{next ? ui.next : ui.map}</span><Next /></a>}
        <button type="button" className="round" aria-label={ui.tryFree} title={ui.tryFree} onClick={onPlay}><Flask /></button>
        <button type="button" className="round" aria-label={ui.close} title={ui.close} onClick={onClose}><Close /></button>
      </div>
    </section>
  )
}
