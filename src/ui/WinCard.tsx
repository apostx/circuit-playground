import { ui } from '../texts'
import { Close, Flask, Next } from './Icons'
import { Mini } from './Mini'

interface Props {
  heading?: string
  learned: string
  next: string | null
  onPlay: () => void
  onClose: () => void
}

export function WinCard({ heading, learned, next, onPlay, onClose }: Props) {
  return (
    <section className="win" role="status">
      <div className="win-lamp"><Mini tight type="lamp" view="picture" light="bright" /></div>
      <div className="win-text">
        {heading && <strong>{heading}</strong>}
        <p>{learned}</p>
      </div>
      <div className="win-buttons">
        <a className="primary" href={next ? `#level-${next}` : '#'}><span>{next ? ui.next : ui.map}</span><Next /></a>
        <button type="button" className="round" aria-label={ui.tryFree} title={ui.tryFree} onClick={onPlay}><Flask /></button>
        <button type="button" className="round" aria-label={ui.close} title={ui.close} onClick={onClose}><Close /></button>
      </div>
    </section>
  )
}
