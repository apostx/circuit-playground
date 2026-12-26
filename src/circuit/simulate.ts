import { pinsOf } from './geometry'
import { BATTERY_VOLTS, LAMP_OHMS, solve, type PartReading } from './solver'
import { key, type Circuit, type Part, type Terminal } from './types'

/**
 * `blocked`: the loop may be complete, but an LED facing the wrong way stops the current.
 * `stored`: the battery is cut off and a charged capacitor keeps things going.
 * `rattling`: a relay keeps switching itself off, too fast to follow by eye.
 * `polarity`: a capacitor is charged the wrong way round.
 * `measuring`: no battery pushes a current, but a multimeter shows something.
 * `live`: a battery disturbs a multimeter that is set to resistance.
 */
export type Status =
  | 'empty' | 'open' | 'blocked' | 'closed' | 'stored' | 'measuring' | 'live' | 'blinking' | 'rattling' | 'short' | 'overload' | 'polarity' | 'unknown'

export interface PartSim {
  current: number
  volts: number
  /** Light output relative to one lamp on one fresh battery. */
  light: number
  /** Light on the surroundings. Follows more slowly, so fast blinking never flashes a large area. */
  halo: number
  /** Motors: 1 on one fresh battery, negative when turning left. */
  speed: number
  /** Too much for this part: a smoking LED, lamp, motor or capacitor, or a shorted battery. */
  over: boolean
  /** LED or capacitor facing the wrong way while a voltage pushes against it. */
  reversed: boolean
  /** Relays: current through the contact, whether the magnet holds the lever down, and whether it flutters. */
  contact: number
  pulled: boolean
  rattling: boolean
  /** Multimeters on Ω: infinite without a path, not a number when something else pushes current. */
  ohms: number
}

export interface WireSim {
  current: number
  hot: boolean
}

export interface Sim {
  status: Status
  parts: Record<string, PartSim>
  wires: Record<string, WireSim>
}

export const FLOW_MIN = 0.0002
export const SHORT_AMPS = 5
const LED_FULL_AMPS = 0.02
const LED_MAX_AMPS = 0.04
const LAMP_FULL_WATTS = BATTERY_VOLTS ** 2 / LAMP_OHMS
const LAMP_MAX_LIGHT = 6
const MOTOR_MAX_SPEED = 2.5

export const IDLE: PartSim = { current: 0, volts: 0, light: 0, halo: 0, speed: 0, over: false, reversed: false, contact: 0, pulled: false, rattling: false, ohms: Infinity }

export const partSim = (sim: Sim, id: string): PartSim => sim.parts[id] ?? IDLE

export const UNSAFE: Status[] = ['short', 'overload', 'polarity']

/** Parts that behave differently from one moment to the next. Everything else settles at once. */
export const isTimed = (c: Circuit) => c.parts.some((p) => p.type === 'capacitor' || p.type === 'relay')

export function readPart(part: Part, { current, volts, contact = 0, ohms = Infinity }: PartReading): PartSim {
  const amps = Math.abs(current)
  const base = { ...IDLE, current, volts, contact, ohms }
  switch (part.type) {
    case 'lamp': {
      const light = (amps * amps * LAMP_OHMS) / LAMP_FULL_WATTS
      return { ...base, light, halo: light, over: light > LAMP_MAX_LIGHT }
    }
    case 'led': {
      const light = Math.max(0, current) / LED_FULL_AMPS
      return { ...base, light, halo: light, over: amps > LED_MAX_AMPS, reversed: volts < -0.5 }
    }
    case 'motor': {
      const speed = volts / BATTERY_VOLTS
      return { ...base, speed, over: Math.abs(speed) > MOTOR_MAX_SPEED }
    }
    case 'capacitor':
      return { ...base, over: volts < -0.5, reversed: volts < -0.5 }
    case 'battery':
      return { ...base, over: amps > SHORT_AMPS }
    default:
      return base
  }
}

/** A part that gets too much goes dark or stops, whatever its current says. */
export const burn = (p: PartSim): PartSim => (p.over ? { ...p, light: 0, halo: 0, speed: 0 } : p)

export const readWire = (current: number): WireSim => ({ current, hot: Math.abs(current) > SHORT_AMPS / 2 })

export function statusOf(circuit: Circuit, parts: Sim['parts']): Status {
  const batteries = circuit.parts.filter((p) => p.type === 'battery')
  if (batteries.some((b) => parts[b.id].over)) return 'short'
  if (circuit.parts.some((p) => p.type === 'capacitor' && parts[p.id].over)) return 'polarity'
  if (circuit.parts.some((p) => parts[p.id].over)) return 'overload'
  const probes = circuit.parts.filter((p) => p.type === 'meter' && p.mode === 'Ω').map((p) => parts[p.id])
  if (probes.some((p) => Number.isNaN(p.ohms) && Math.abs(p.current) < FLOW_MIN)) return 'live'
  if (batteries.some((b) => Math.abs(parts[b.id].current) > FLOW_MIN)) return 'closed'
  if (probes.some((p) => Number.isFinite(p.ohms))) return 'measuring'
  if (circuit.parts.some((p) => p.type === 'capacitor' && Math.abs(parts[p.id].current) > FLOW_MIN)) return 'stored'
  if (circuit.parts.some((p) => p.type === 'meter' && p.mode === 'V' && Math.abs(parts[p.id].volts) >= 0.05)) return 'measuring'
  if (batteries.length === 0) return probes.length > 0 ? 'open' : 'empty'
  // A full capacitor stops the current just like an LED that faces the wrong way.
  const stops = (p: Part) => parts[p.id].reversed || (p.type === 'capacitor' && parts[p.id].volts > 0.5)
  return circuit.parts.some(stops) ? 'blocked' : 'open'
}

/** The state of a circuit in which nothing changes with time. */
export function simulate(circuit: Circuit): Sim {
  const solution = solve(circuit)
  if (!solution.ok) return { status: 'unknown', parts: {}, wires: {} }
  const parts: Sim['parts'] = {}
  for (const p of circuit.parts) parts[p.id] = burn(readPart(p, solution.parts[p.id]))
  const wires: Sim['wires'] = {}
  for (const w of circuit.wires) wires[w.id] = readWire(solution.wires[w.id] ?? 0)
  return { status: statusOf(circuit, parts), parts, wires }
}

/** Pins with no wire attached: the places to look when the loop is broken. A relay may well have spare ones. */
export function looseTerminals(circuit: Circuit): Terminal[] {
  const used = new Set(circuit.wires.flatMap((w) => [key(w.a), key(w.b)]))
  return circuit.parts.filter((p) => p.type !== 'relay').flatMap(pinsOf).filter((t) => !used.has(key(t)))
}
