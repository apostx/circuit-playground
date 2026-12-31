import { useState, type PointerEvent } from 'react'
import { TAPE_SECONDS, type Engine } from '../circuit/engine'
import { IDLE, partSim } from '../circuit/idle'
import { readingOf } from '../circuit/meter'
import type { Part } from '../circuit/types'
import { dashed, topOf, type Bend, type Zigzag } from '../levels/curve'

const WIDTH = 180
const HEIGHT = 44
/** Room for the pen at both edges. */
const EDGE = 4

/** Where the scale can end, in volts and in amperes. A curve that hardly moves should look like one. */
const ENDS = { V: [2, 5, 10, 20, 50], A: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5] }

/** The smallest scale that holds all values. */
export const endFor = (mode: 'V' | 'A', values: number[]): number => {
  const most = Math.max(...values.map(Math.abs))
  return ENDS[mode].find((end) => most <= end) ?? ENDS[mode].at(-1)!
}

/** The curve that a level asks for, and when its first moment was. */
export interface Aim {
  goal: Bend | Zigzag
  since: number
  seconds: number
}

/** What a multimeter has measured over the last seconds, like the screen of an oscilloscope. A finger on it reads any moment. */
export function Curve({ engine, meter, badge, aim }: { engine: Engine; meter: Part; badge?: number; aim?: Aim }) {
  /** How far to the right the finger is, from 0 to 1. */
  const [at, setAt] = useState<number | null>(null)
  const { samples, meters, time } = engine
  const index = meters.indexOf(meter.id)
  const mode = meter.mode === 'A' ? 'A' : 'V'
  const seen = samples.filter((s) => s.t >= time - TAPE_SECONDS && s.read?.[index]).map((s) => ({ t: s.t, value: mode === 'A' ? s.read![index].current : s.read![index].volts, read: s.read![index] }))
  if (seen.length === 0) return null

  // In volts the goal of a level fits every multimeter on V, in milliamperes every one on A.
  const wanted = aim && ('unit' in aim.goal && aim.goal.unit === 'mA' ? 'A' : 'V') === mode ? aim : null
  const size = mode === 'A' ? 1000 : 1
  const end = endFor(mode, [...seen.map((s) => s.value), ...(wanted ? [topOf(wanted.goal) / size] : [])])
  // Below zero there is only something to see when the current turns round.
  const low = seen.some((s) => s.value < -end / 50) ? -end : 0
  const x = (t: number) => (WIDTH * (t - time)) / TAPE_SECONDS + WIDTH
  const y = (value: number) => HEIGHT - EDGE - ((HEIGHT - 2 * EDGE) * (Math.max(low, Math.min(end, value)) - low)) / (end - low)
  const now = seen[seen.length - 1]
  const spot = at === null ? now : seen.reduce((a, b) => (Math.abs(x(b.t) - at * WIDTH) < Math.abs(x(a.t) - at * WIDTH) ? b : a))
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setAt(Math.max(0, Math.min(1, (e.clientX - box.x) / box.width)))
  }

  return (
    <div className="tape curve">
      {badge !== undefined && <b translate="no">{badge}</b>}
      <div className="screen-glass" onPointerDown={point} onPointerMove={point} onPointerLeave={() => setAt(null)} onPointerCancel={() => setAt(null)}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
          {Array.from({ length: TAPE_SECONDS + 1 }, (_, n) => <path key={n} className="second" d={`M${(x(Math.floor(time) - n)).toFixed(1)} 0V${HEIGHT}`} />)}
          <path className="lane" d={[0, end / 2, end].map((v) => `M0 ${y(v).toFixed(1)}H${WIDTH}`).join('')} />
          {wanted && 'unit' in wanted.goal && <path className="aim" d={dashed(wanted.goal, wanted.seconds, (t) => x(wanted.since + t), (value) => y(value / size))} />}
          {wanted && 'period' in wanted.goal && <path className="aim" d={[wanted.goal.low, wanted.goal.high].map((v) => `M0 ${y(v).toFixed(1)}H${WIDTH}`).join('')} />}
          <path className="pen" d={`M${seen.map((s) => `${x(s.t).toFixed(1)} ${y(s.value).toFixed(1)}`).join('L')}`} />
          {at !== null && <path className="cursor" d={`M${x(spot.t).toFixed(1)} 0V${HEIGHT}`} />}
        </svg>
        <i style={{ left: `${(100 * x(spot.t)) / WIDTH}%`, top: `${(100 * y(spot.value)) / HEIGHT}%` }} />
        <output translate="no" className={y(spot.value) < HEIGHT / 2 && x(spot.t) < WIDTH / 2 ? 'below' : ''}>{readingOf({ ...meter, mode }, at === null ? partSim(engine.sim, meter.id) : { ...IDLE, ...spot.read })}</output>
      </div>
    </div>
  )
}
