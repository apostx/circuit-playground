import { ui, useText } from '../i18n'
import { Close, Flask, Next, Restart } from './Icons'
import { Mini } from './Mini'

interface Props {
  heading?: string
  learned: string
  next: string | null
  onPlay: () => void
  onClose: () => void
  onAgain?: () => void
}

export function WinCard({ heading, learned, next, onPlay, onClose, onAgain }: Props) {
  const text = useText()
  return (
    <section className="win" role="status">
      <div className="win-lamp"><Mini tight type="lamp" view="picture" light="bright" /></div>
      <div className="win-text">
        {heading && <strong>{heading}</strong>}
        <p>{learned}</p>
      </div>
      <div className="win-buttons">
        <a className="primary" href={next ? `#level-${next}` : '#'}>{text(next ? ui.next : ui.map)}<Next /></a>
        {onAgain && <button type="button" className="round" aria-label={text(ui.again)} title={text(ui.again)} onClick={onAgain}><Restart /></button>}
        <button type="button" className="round" aria-label={text(ui.tryFree)} title={text(ui.tryFree)} onClick={onPlay}><Flask /></button>
        <button type="button" className="round" aria-label={text(ui.close)} title={text(ui.close)} onClick={onClose}><Close /></button>
      </div>
    </section>
  )
}
