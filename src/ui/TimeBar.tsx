import { TAPE_SECONDS, type Engine } from '../circuit/engine'
import type { Circuit } from '../circuit/types'
import { ui, useText } from '../i18n'
import { glow } from '../parts/art'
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

/** Records the light of every lamp, like paper running under a pen, next to the controls for time itself. */
export function TimeBar({ engine, circuit, badges, pace, onPace }: Props) {
  const text = useText()
  const { samples, lights, time } = engine
  const x = (t: number) => ((WIDTH * (t - time)) / TAPE_SECONDS + WIDTH).toFixed(1)

  return (
    <div className="time">
      {lights.length > 0 && lights.length <= 3 && (
        <div className="tapes" role="img" aria-label={text(ui.tape)}>
          {lights.map((id, i) => {
            const seen = samples.filter((s) => s.t >= time - TAPE_SECONDS)
            const top = seen.map((s) => `L${x(s.t)} ${(HEIGHT - 2 - Math.min(1, glow(s.light[i] ?? 0)) * (HEIGHT - 5)).toFixed(1)}`).join('')
            const led = circuit.parts.find((p) => p.id === id)?.type === 'led'
            return (
              <div key={id} className="tape">
                {badges?.[id] !== undefined && <b>{badges[id]}</b>}
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
                  {Array.from({ length: TAPE_SECONDS + 1 }, (_, n) => (
                    <path key={n} className="second" d={`M${x(Math.floor(time) - n)} 0V${HEIGHT}`} />
                  ))}
                  {seen.length > 1 && <path className={led ? 'light led' : 'light'} d={`M${x(seen[0].t)} ${HEIGHT - 2}${top}V${HEIGHT - 2}Z`} />}
                </svg>
              </div>
            )
          })}
        </div>
      )}
      <button type="button" aria-label={text(pace === 'paused' ? ui.resume : ui.pause)} title={text(pace === 'paused' ? ui.resume : ui.pause)} onClick={() => onPace(pace === 'paused' ? 'normal' : 'paused')}>
        {pace === 'paused' ? <Play /> : <Pause />}
      </button>
      <button type="button" aria-label={text(ui.slow)} title={text(ui.slow)} aria-pressed={pace === 'slow'} onClick={() => onPace(pace === 'slow' ? 'normal' : 'slow')}><Turtle /></button>
    </div>
  )
}
