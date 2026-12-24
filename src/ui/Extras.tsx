import type { Status } from '../circuit/simulate'
import { statusText, ui, useText } from '../i18n'
import { Bolt, BrokenRing, Question, Redo, Restart, Ring, Trash, Undo } from './Icons'

const STATUS_ICON = { empty: BrokenRing, open: BrokenRing, blocked: BrokenRing, closed: Ring, short: Bolt, overload: Bolt, unknown: Question }

export function StatusChip({ status }: { status: Status }) {
  const text = useText()
  const Icon = STATUS_ICON[status]
  return (
    <p className={`status ${status}`} role="status">
      <Icon />{text(statusText[status])}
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
