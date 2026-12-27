import { faradsOf, solve, type Memory } from './solver'
import { TIMER, type Circuit } from './types'

/**
 * A timer chip compares two of its legs with parts of the supply voltage. A low `start` turns it on, a high `stop` turns it off,
 * and in between it stays as it is. `tune` holds the upper mark, and the lower one is half of that. A low `reset` always wins.
 */
const RESET_BELOW = 0.16
export function isOn(levels: number[], was: boolean): boolean {
  if (levels.length === 0 || levels[TIMER.reset] < RESET_BELOW) return false
  if (levels[TIMER.start] < levels[TIMER.tune] / 2) return true
  return was && levels[TIMER.stop] < levels[TIMER.tune]
}

/** How a timer chip and a capacitor push each other back and forth, too fast to follow every single move. */
export interface Beat {
  capacitor: string
  /** Seconds from one start to the next, and the share of them for which the chip is on. */
  seconds: number
  share: number
  /** The voltage halfway between the two marks. */
  middle: number
  /** How far the current through each speaker jumps, in amperes. */
  swing: Record<string, number>
}

/** So short that no charge changes: this only asks which currents flow now. */
const INSTANT = 1e-9
/** Anything less is noise and has nothing to do with the capacitor. */
const SLOPE = 0.05

/** How long a capacitor takes from one voltage to another while the current through it changes evenly. */
function secondsFor(farads: number, from: number, to: number, first: number, last: number): number {
  const steady = Math.abs(first - last) < 1e-6 * Math.abs(first)
  const amps = steady ? first : (first - last) / Math.log(first / last)
  return (farads * (to - from)) / amps
}

/**
 * Between two marks a capacitor always fills and empties along the same curve. Four looks at the circuit are enough to know it:
 * the chip on and off, and the capacitor at two different voltages. Null when they do not keep each other going.
 */
function beatWith(circuit: Circuit, memory: Memory, timer: string, capacitor: string, farads: number, supply: number, speakers: string[]): Beat | null {
  const ends = [supply / 3, (2 * supply) / 3]
  const look = (on: boolean) => {
    const seen = ends.map((volts) => {
      const { ok, parts } = solve(circuit, { ...memory, dt: INSTANT, charge: { ...memory.charge, [capacitor]: volts }, pulled: { ...memory.pulled, [timer]: on } })
      const levels = parts[timer]?.levels ?? []
      return { ok: ok && levels[TIMER.reset] >= RESET_BELOW * levels[TIMER.plus], levels, amps: parts[capacitor]?.current, speakers: speakers.map((id) => parts[id].current) }
    })
    if (!seen.every((s) => s.ok)) return null
    /** Where the chip switches: the voltage of the capacitor at which a leg reaches its mark. */
    const [first, last] = seen.map(({ levels }) => (on ? levels[TIMER.stop] - levels[TIMER.tune] : levels[TIMER.start] - levels[TIMER.tune] / 2))
    if (Math.abs(last - first) < SLOPE * (ends[1] - ends[0])) return null
    const along = (a: number, b: number, share: number) => a + (b - a) * share
    return {
      mark: along(ends[0], ends[1], first / (first - last)),
      ampsAt: (volts: number) => along(seen[0].amps, seen[1].amps, (volts - ends[0]) / (ends[1] - ends[0])),
      speakers: speakers.map((_, i) => (seen[0].speakers[i] + seen[1].speakers[i]) / 2),
    }
  }
  const [on, off] = [look(true), look(false)]
  if (!on || !off) return null
  const [filling, emptying] = [
    secondsFor(farads, off.mark, on.mark, on.ampsAt(off.mark), on.ampsAt(on.mark)),
    secondsFor(farads, on.mark, off.mark, off.ampsAt(on.mark), off.ampsAt(off.mark)),
  ]
  // A current that dries up or turns around on the way never reaches the mark.
  if (!(filling > 0 && emptying > 0 && filling + emptying < Infinity)) return null
  return {
    capacitor, seconds: filling + emptying, share: filling / (filling + emptying), middle: (on.mark + off.mark) / 2,
    swing: Object.fromEntries(speakers.map((id, i) => [id, Math.abs(on.speakers[i] - off.speakers[i])])),
  }
}

/** The fastest beat between a timer chip and one of the capacitors, or null. The one that it had `before` is tried first. */
export function beatOf(circuit: Circuit, memory: Memory, timer: string, supply: number, before?: string): Beat | null {
  const speakers = circuit.parts.filter((p) => p.type === 'speaker').map((p) => p.id)
  let best: Beat | null = null
  for (const p of circuit.parts.filter((c) => c.type === 'capacitor').sort((a, b) => Number(b.id === before) - Number(a.id === before))) {
    const beat = beatWith(circuit, memory, timer, p.id, faradsOf(p), supply, speakers)
    if (beat && p.id === before) return beat
    if (beat && beat.seconds < (best?.seconds ?? Infinity)) best = beat
  }
  return best
}
