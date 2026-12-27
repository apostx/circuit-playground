import { TAPE_SECONDS, type Engine } from '../circuit/engine'
import type { Circuit } from '../circuit/types'
import { ui } from '../texts'
import { glow, tintClass } from '../parts/art'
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
}

/** Records every light and every buzzer, like paper running under a pen, next to the controls for time itself. */
export function TimeBar({ engine, circuit, badges, pace, onPace }: Props) {
  const { samples, lights, time } = engine
  const x = (t: number) => ((WIDTH * (t - time)) / TAPE_SECONDS + WIDTH).toFixed(1)

  return (
    <div className="time">
      {lights.length > 0 && lights.length <= 3 && (
        <div className="tapes" role="img" aria-label={ui.tape}>
          {lights.map((id, i) => {
            const seen = samples.filter((s) => s.t >= time - TAPE_SECONDS)
            const top = seen.map((s) => `L${x(s.t)} ${(HEIGHT - 2 - Math.min(1, glow(s.light[i] ?? 0)) * (HEIGHT - 5)).toFixed(1)}`).join('')
            const part = circuit.parts.find((p) => p.id === id)
            return (
              <div key={id} className="tape">
                {badges?.[id] !== undefined && <b translate="no">{badges[id]}</b>}
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
                  {Array.from({ length: TAPE_SECONDS + 1 }, (_, n) => (
                    <path key={n} className="second" d={`M${x(Math.floor(time) - n)} 0V${HEIGHT}`} />
                  ))}
                  {seen.length > 1 && <path className={`light ${part?.type} ${tintClass(part?.tint) ?? ''}`} d={`M${x(seen[0].t)} ${HEIGHT - 2}${top}V${HEIGHT - 2}Z`} />}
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
