import type { Status } from '../circuit/simulate'
import { statusText, ui } from '../texts'
import { Blink, Bolt, BrokenRing, Drop, Gauge, Question, Redo, Restart, Ring, Trash, Undo } from './Icons'

const STATUS_ICON = {
  empty: BrokenRing, open: BrokenRing, blocked: BrokenRing, closed: Ring, stored: Drop, measuring: Gauge, live: Bolt, blinking: Blink, rattling: Blink,
  short: Bolt, overload: Bolt, polarity: Bolt, unknown: Question,
}

/** `rate` is the measured number of flashes per second. */
export function StatusChip({ status, rate }: { status: Status; rate?: number | null }) {
  const Icon = STATUS_ICON[status]
  return (
    <p className={`status ${status}`}>
      <Icon /><span role="status">{statusText[status]}</span>
      {status === 'blinking' && rate && <b translate="no">{`${rate.toFixed(1)} / s`}</b>}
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
  const reset = empties ? ui.clear : ui.restart
  return (
    <div className="history">
      <button type="button" className="round" aria-label={ui.undo} title={ui.undo} disabled={!canUndo} onClick={onUndo}><Undo /></button>
      <button type="button" className="round" aria-label={ui.redo} title={ui.redo} disabled={!canRedo} onClick={onRedo}><Redo /></button>
      <button type="button" className="round" aria-label={reset} title={reset} onClick={onReset}>{empties ? <Trash /> : <Restart />}</button>
    </div>
  )
}
