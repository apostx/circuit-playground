import { useRef } from 'react'
import { TAPE_SECONDS, type Engine } from '../circuit/engine'
import { recorded } from '../circuit/meter'
import type { Circuit } from '../circuit/types'
import type { Bend, Zigzag } from '../levels/curve'
import { laneOf, LANES } from '../levels/evaluate'
import { ui } from '../texts'
import { glow, tintClass } from '../parts/art'
import { Curve } from './Curve'
import { Pause, Play, Turtle } from './Icons'
import type { Pace } from './useSim'

const WIDTH = 180
const HEIGHT = 22

interface Props {
  engine: Engine
  circuit: Circuit
  badges?: Record<string, number>
  pace: Pace
  onPace: (pace: Pace) => void
  /** The goal that belongs to the present state of the circuit. */
  goal?: { row: number; curves: (Bend | Zigzag)[]; seconds: number }
}

/** The height of a tone on the tape: a third for each lane, from a hum to a whistle. */
const EDGES = [45, ...LANES, 1800]
function pitch(hz: number) {
  const lane = laneOf(hz)
  const share = Math.log(hz / EDGES[lane]) / Math.log(EDGES[lane + 1] / EDGES[lane])
  return (lane + Math.max(0, Math.min(1, share))) / 3
}

/** Records every light, every buzzer and every speaker, like paper running under a pen, next to the controls for time itself. */
export function TimeBar({ engine, circuit, badges, pace, onPace, goal }: Props) {
  const { samples, lights, time } = engine
  const measuring = recorded(circuit)
  // Every state of the circuit begins its curve anew, and so does a new clock.
  const since = useRef<{ engine: Engine; row?: number; at: number }>({ engine, row: goal?.row, at: time })
  if (since.current.engine !== engine || since.current.row !== goal?.row) since.current = { engine, row: goal?.row, at: time }
  const aim = goal && { goal: goal.curves[0], since: since.current.at, seconds: goal.seconds }
  const lit = lights.length <= 3 - measuring.length ? lights : []
  const x = (t: number) => ((WIDTH * (t - time)) / TAPE_SECONDS + WIDTH).toFixed(1)

  return (
    <div className={`time curves-${measuring.length}`}>
      {lit.length + measuring.length > 0 && (
        <div className="tapes" role="img" aria-label={ui.tape}>
          {measuring.map((meter) => <Curve key={meter.id} engine={engine} meter={meter} badge={badges?.[meter.id]} aim={aim} />)}
          {lit.map((id, i) => {
            const seen = samples.filter((s) => s.t >= time - TAPE_SECONDS)
            const top = seen.map((s) => `L${x(s.t)} ${(HEIGHT - 2 - Math.min(1, glow(s.light[i] ?? 0)) * (HEIGHT - 5)).toFixed(1)}`).join('')
            const part = circuit.parts.find((p) => p.id === id)
            // A tone is a line that rises and falls, and a click is a short stroke at the bottom.
            const tones = part?.type === 'speaker' && seen.map((s, n) => (s.tone[i] > 0 && s.light[i] > 0.03 ? `${n > 0 && seen[n - 1].tone[i] > 0 && seen[n - 1].light[i] > 0.03 ? 'L' : 'M'}${x(s.t)} ${(HEIGHT - 3 - pitch(s.tone[i]) * (HEIGHT - 6)).toFixed(1)}` : s.light[i] > 0.12 && (n === 0 || seen[n - 1].light[i] < s.light[i]) ? `M${x(s.t)} ${HEIGHT - 2}v-6` : '')).join('')
            return (
              <div key={id} className="tape">
                {badges?.[id] !== undefined && <b translate="no">{badges[id]}</b>}
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
                  {Array.from({ length: TAPE_SECONDS + 1 }, (_, n) => (
                    <path key={n} className="second" d={`M${x(Math.floor(time) - n)} 0V${HEIGHT}`} />
                  ))}
                  {part?.type === 'speaker' && <path className="lane" d={[1, 2].map((n) => `M0 ${3 + (n * (HEIGHT - 6)) / 3}H${WIDTH}`).join('')} />}
                  {tones ? <path className="pitch" d={tones} /> : seen.length > 1 && <path className={`light ${part?.type} ${tintClass(part?.tint) ?? ''}`} d={`M${x(seen[0].t)} ${HEIGHT - 2}${top}V${HEIGHT - 2}Z`} />}
                </svg>
              </div>
            )
          })}
        </div>
      )}
      <button type="button" aria-label={pace === 'paused' ? ui.resume : ui.pause} title={pace === 'paused' ? ui.resume : ui.pause} onClick={() => onPace(pace === 'paused' ? 'normal' : 'paused')}>
        {pace === 'paused' ? <Play /> : <Pause />}
      </button>
      <button type="button" aria-label={ui.slow} title={ui.slow} aria-pressed={pace === 'slow'} onClick={() => onPace(pace === 'slow' ? 'normal' : 'slow')}><Turtle /></button>
    </div>
  )
}
