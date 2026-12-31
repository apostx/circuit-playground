import type { PartSim } from '../circuit/simulate'
import { TIMER } from '../circuit/types'
import { LEG_X } from './display'

/** Names of the legs, in the order of the pins. */
export const CHIP_LEGS = ['−', 'start', 'out', 'reset', 'tune', 'stop', 'empty', '+']

/** The legs that do something right now: `start` and `stop` have noticed their voltage, `out` is on, `empty` lets charge out, and `reset` holds the chip. */
export function busyLegs({ levels, pulled, over }: PartSim): Set<number> {
  if (levels.length === 0 || over) return new Set()
  const top = levels[TIMER.tune]
  return new Set([
    levels[TIMER.start] < top / 2 && TIMER.start,
    levels[TIMER.stop] > top && TIMER.stop,
    pulled ? TIMER.out : TIMER.empty,
    levels[TIMER.reset] < 0.2 && TIMER.reset,
  ].filter((leg) => leg !== false))
}

const NOTCH = (x: number, r: number) => `M${x} ${-r}A${r} ${r} 0 0 1 ${x} ${r}Z`

/** On a board, the names are printed on the case. Where its legs are close together, they stand upright. */
export function ChipBody({ sim, wide, upright }: { sim: PartSim; wide: boolean; upright: string }) {
  const half = wide ? { x: 70, y: 28 } : { x: 40, y: 34 }
  // Across the page, two names share the short side of the case.
  const narrow = wide && /90|270/.test(upright)
  const busy = busyLegs(sim)
  return (
    <>
      <rect x={-half.x} y={-half.y} width={2 * half.x} height={2 * half.y} rx="6" fill={sim.over ? '#59605f' : 'var(--display)'} />
      <rect x={-half.x} y={-half.y} width={2 * half.x} height={2 * half.y} rx="6" fill="url(#shade)" />
      <path d={NOTCH(-half.x, 6)} fill="rgb(255 255 255 / .22)" />
      {CHIP_LEGS.map((name, pin) => {
        // The outer names move away from the edge of the case.
        const [x, y] = [LEG_X[pin] * (!wide ? 0.5 : name.length > 1 && Math.abs(LEG_X[pin]) > 30 ? 0.85 : 1), (pin < 4 ? 1 : -1) * (narrow ? 13.5 : wide ? 15 : 17)]
        const size = narrow ? [27, 14] : wide ? [36, 16] : [31, 14]
        return (
          <g key={pin} transform={`translate(${x} ${y}) ${upright}${wide ? '' : ' rotate(-90)'}`} className={busy.has(pin) ? 'leg-name busy' : 'leg-name'}>
            {name.length > 1 && <rect x={-size[0] / 2} y={-size[1] / 2} width={size[0]} height={size[1]} rx="5" />}
            <text className={wide ? undefined : 'close'} y={narrow ? 3 : 3.6} style={narrow ? { fontSize: 8.8 } : undefined}>{name}</text>
          </g>
        )
      })}
    </>
  )
}

const TANK = 56
/** From the legs to the inside: `start` and `stop` look at the tank, and `out` leads to the light. */
const WAYS = { start: 'M-20 53V', stop: 'M20-53V' }

/**
 * What the chip does, drawn as a tank: it shows the voltage at `stop`, which is that of the capacitor.
 * Down at the lower mark, `start` turns the chip on, and up at the other one, `stop` turns it off.
 */
export function ChipFace({ sim }: { sim: PartSim }) {
  const on = sim.levels.length > 0 && !sim.over
  const top = on ? sim.levels[TIMER.tune] : 2 / 3
  const heightOf = (level: number) => TANK / 2 - TANK * Math.max(0, Math.min(1, level))
  const [low, high] = [heightOf(top / 2), heightOf(top)]
  return (
    <>
      <rect x="-52" y="-42" width="104" height="84" rx="9" fill={sim.over ? '#59605f' : 'var(--display)'} />
      <rect x="-52" y="-42" width="104" height="84" rx="9" fill="url(#shade)" />
      <path d={NOTCH(-52, 9)} fill="rgb(255 255 255 / .2)" />
      <g className="plate ways">
        <path d={`${WAYS.start}${low}H-13`} />
        <path d={`${WAYS.stop}${high}H13`} />
        <path d="M20 53V20H36V12" />
        {on && sim.pulled && <path className="lit-way" d="M20 53V20H36V12" />}
      </g>
      <rect x="-13" y={-TANK / 2} width="26" height={TANK} rx="5" fill="rgb(255 255 255 / .16)" />
      <rect className="charge" x="-13" y={-TANK / 2} width="26" height={TANK} rx="5" fill="var(--charge)" style={{ transform: `scaleY(${on ? Math.max(0, Math.min(1, sim.levels[TIMER.stop])) : 0})`, transformOrigin: `0 ${TANK / 2}px` }} />
      <path d={`M-17 ${low}H13M-13 ${high}H17`} stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 5" />
      <circle cx="36" cy="4" r="8" fill="rgb(255 255 255 / .16)" />
      {on && sim.pulled && <circle cx="36" cy="4" r="8" fill="var(--light)" />}
    </>
  )
}
