import { use } from 'react'
import type { Status } from '../circuit/simulate'
import { LangContext, statusText, ui, useText } from '../i18n'
import { Blink, Bolt, BrokenRing, Drop, Question, Redo, Restart, Ring, Trash, Undo } from './Icons'

const STATUS_ICON = {
  empty: BrokenRing, open: BrokenRing, blocked: BrokenRing, closed: Ring, stored: Drop, blinking: Blink, rattling: Blink,
  short: Bolt, overload: Bolt, polarity: Bolt, unknown: Question,
}

/** `rate` is the measured number of flashes per second. */
export function StatusChip({ status, rate }: { status: Status; rate?: number | null }) {
  const text = useText()
  const lang = use(LangContext)
  const Icon = STATUS_ICON[status]
  return (
    <p className={`status ${status}`}>
      <Icon /><span role="status">{text(statusText[status])}</span>
      {status === 'blinking' && rate && <b>{rate.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} {text(ui.perSecond)}</b>}
    </p>
  )
}

interface HistoryProps {
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onReset: () => void
  empties?: boolean
}

export function HistoryButtons({ canUndo, canRedo, onUndo, onRedo, onReset, empties }: HistoryProps) {
  const text = useText()
  const reset = text(empties ? ui.clear : ui.restart)
  return (
    <div className="history">
      <button type="button" className="round" aria-label={text(ui.undo)} title={text(ui.undo)} disabled={!canUndo} onClick={onUndo}><Undo /></button>
      <button type="button" className="round" aria-label={text(ui.redo)} title={text(ui.redo)} disabled={!canRedo} onClick={onRedo}><Redo /></button>
      <button type="button" className="round" aria-label={reset} title={reset} onClick={onReset}>{empties ? <Trash /> : <Restart />}</button>
    </div>
  )
}
