import type { Status } from '../circuit/simulate'
import { statusText, ui } from '../texts'
import { setSound, useSoundOn } from './sound'
import { Blink, Bolt, BrokenRing, Drop, Gauge, Moon, Question, Redo, Restart, Ring, Speaker, SpeakerOff, Trash, Undo } from './Icons'

const STATUS_ICON = {
  empty: BrokenRing, night: Moon, open: BrokenRing, blocked: BrokenRing, closed: Ring, stored: Drop, measuring: Gauge, live: Bolt, blinking: Blink, beeping: Speaker, clicking: Speaker, sounding: Speaker, rattling: Blink,
  short: Bolt, overload: Bolt, polarity: Bolt, unknown: Question,
}

/** `rate` is the measured number of flashes, beeps or clicks per second. A tone has its own unit for the same thing. */
export function StatusChip({ status, rate }: { status: Status; rate?: number | null }) {
  const Icon = STATUS_ICON[status]
  return (
    <p className={`status ${status}`}>
      <Icon /><span role="status">{statusText[status]}</span>
      {(status === 'blinking' || status === 'beeping' || status === 'clicking') && rate && <b translate="no">{`${rate.toFixed(1)} / s`}</b>}
      {status === 'sounding' && rate && <b translate="no">{`${Math.round(rate)} Hz`}</b>}
    </p>
  )
}

export function SoundButton({ className = 'round' }: { className?: string }) {
  const on = useSoundOn()
  const name = on ? ui.mute : ui.unmute
  return <button type="button" className={className} aria-label={name} title={name} onClick={() => setSound(!on)}>{on ? <Speaker /> : <SpeakerOff />}</button>
}

interface HistoryProps {
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onReset: () => void
  empties?: boolean
  /** There is something to hear, so there must be a way to turn it off. */
  audible?: boolean
}

export function HistoryButtons({ canUndo, canRedo, onUndo, onRedo, onReset, empties, audible }: HistoryProps) {
  const reset = empties ? ui.clear : ui.restart
  return (
    <div className="history">
      {audible && <SoundButton />}
      <button type="button" className="round" aria-label={ui.undo} title={ui.undo} disabled={!canUndo} onClick={onUndo}><Undo /></button>
      <button type="button" className="round" aria-label={ui.redo} title={ui.redo} disabled={!canRedo} onClick={onRedo}><Redo /></button>
      <button type="button" className="round" aria-label={reset} title={reset} onClick={onReset}>{empties ? <Trash /> : <Restart />}</button>
    </div>
  )
}
