import type { PartSim } from '../circuit/simulate'
import { SEGMENTS } from '../circuit/types'

/** Unlike `glow` for lamps, this has to be clearly on or off, because a digit is read and not enjoyed. */
const shineOf = (light: number) => (light < 0.02 ? 0 : Math.min(1, 0.35 + light))

/** Half the width and height of the digit between the middles of its bars, and how thick these are. */
interface Size {
  dx: number
  dy: number
  t: number
}

/** The seven bars, in the order of their names. They meet in slanted corners with a small gap. */
function barsOf({ dx, dy, t }: Size): string[] {
  const h = t / 2
  const gap = 1.1
  const flat = (y: number) => `M${gap - dx} ${y}l${h} ${-h}H${dx - gap - h}l${h} ${h}l${-h} ${h}H${gap - dx + h}Z`
  const upright = (x: number, y: number) => `M${x} ${y + gap}l${h} ${h}V${y + dy - gap - h}l${-h} ${h}l${-h} ${-h}V${y + gap + h}Z`
  return [flat(-dy), upright(dx, -dy), upright(dx, 0), flat(dy), upright(-dx, 0), upright(-dx, -dy), flat(0)]
}

export function Digit({ sim, ...size }: Size & { sim: PartSim }) {
  return (
    <>
      {barsOf(size).map((d, i) => (
        <g key={SEGMENTS[i]}>
          <path className="bar" d={d} />
          <path className="bar lit-bar" d={d} opacity={shineOf(sim.segments[i] ?? 0)} />
        </g>
      ))}
    </>
  )
}

/** Names of the legs, in the order of the pins. */
export const LEG_NAMES = [...'ed−cbafg']
export const LEG_X = [-60, -20, 20, 60, 60, 20, -20, -60]

/** On a board: the legs come out below the case, and their names are printed on it. */
export function DisplayBody({ sim, wide, upright }: { sim: PartSim; wide: boolean; upright: string }) {
  const half = wide ? 70 : 39
  return (
    <>
      <rect x={-half} y="-50" width={2 * half} height="100" rx="7" fill={sim.over ? '#59605f' : 'var(--display)'} />
      <rect x={-half} y="-50" width={2 * half} height="100" rx="7" fill="url(#shade)" />
      <Digit sim={sim} dx={16} dy={27} t={8.5} />
      {LEG_NAMES.map((name, pin) => (
        <text key={pin} className="bar-name" transform={`translate(${LEG_X[pin] * (wide ? 1 : 0.5)} ${pin < 4 ? 41 : -41}) ${upright}`} y="3.5">{name}</text>
      ))}
    </>
  )
}

/** From each leg to its bar, in the order of the names of the bars. No two of them cross. */
const WAYS = ['M20-53V-34', 'M60-53V-17H24', 'M60 53V17H24', 'M-20 53V34', 'M-60 53V17H-24', 'M-20-53V-44H-34V-17H-24', 'M-60-53V0H-20']

export function DisplayFace({ sim }: { sim: PartSim }) {
  return (
    <>
      <rect x="-46" y="-50" width="92" height="100" rx="10" fill={sim.over ? '#59605f' : 'var(--display)'} />
      <rect x="-46" y="-50" width="92" height="100" rx="10" fill="url(#shade)" />
      <g className="plate ways">
        <path d="M20 53V47" />
        {WAYS.map((d) => <path key={d} d={d} />)}
        {WAYS.map((d, i) => <path key={d} className="lit-way" d={d} opacity={shineOf(sim.segments[i] ?? 0)} />)}
      </g>
      <Digit sim={sim} dx={20} dy={34} t={10} />
    </>
  )
}
