import { pinsOf } from './geometry'
import { BATTERY_VOLTS, FLOW_MIN, IDLE, partSim, SHORT_AMPS } from './idle'
import { LAMP_OHMS, solve, type PartReading } from './solver'
import { ballIn } from './tilt'
import { DISPLAY, key, RELAY, SEGMENTS, TIMER, type Circuit, type Part, type Terminal } from './types'

/**
 * `blocked`: the loop may be complete, but a diode or an LED facing the wrong way stops the current.
 * `stored`: the battery is cut off and a charged capacitor keeps things going.
 * `rattling`: a relay keeps switching itself off, too fast to follow by eye.
 * `polarity`: a capacitor is charged the wrong way round.
 * `beeping`: like `blinking`, but it is a buzzer that starts and stops.
 * `clicking`: a speaker gets a new push every now and then.
 * `sounding`: the pushes come so fast that they make a tone.
 * `night`: only solar cells could push a current, and there is no light.
 * `measuring`: no battery pushes a current, but a multimeter shows something.
 * `live`: a battery disturbs a multimeter that is set to resistance.
 */
export type Status =
  | 'empty' | 'night' | 'open' | 'blocked' | 'closed' | 'stored' | 'measuring' | 'live' | 'blinking' | 'beeping' | 'clicking' | 'sounding' | 'rattling' | 'short' | 'overload' | 'polarity' | 'unknown'

export interface PartSim {
  current: number
  volts: number
  /** Light output relative to one lamp on one fresh battery. For a buzzer or a speaker, how loud it is. */
  light: number
  /** Speakers and timer chips: how many times per second they go back and forth, once that is too fast to follow. Otherwise 0. */
  tone: number
  /** Light on the surroundings. Follows more slowly, so fast blinking never flashes a large area. */
  halo: number
  /** Motors: 1 on one fresh battery, negative when turning left. */
  speed: number
  /** Too much for this part: a smoking LED, number display, lamp, motor, speaker, diode, transistor, potentiometer or capacitor, or a shorted battery. */
  over: boolean
  /** Diode, LED, number display, buzzer, capacitor or transistor facing the wrong way while a voltage pushes against it. */
  reversed: boolean
  /** Relays: current through the contact, whether the magnet holds the lever down, and whether it flutters. A timer chip that is on counts as pulled. */
  contact: number
  pulled: boolean
  rattling: boolean
  /** Parts with three legs: current into the middle one. Together with `current` it leaves through the last leg. */
  middle: number
  /** Transistors: how far the base current opens the way for the large one, from 0 to 1. Diodes: how clearly current passes. */
  open: number
  /** Parts with many legs: current into each of them. */
  pins: number[]
  /** Number displays: the light of every bar, in the order of their names. */
  segments: number[]
  /** Timer chips with power: the voltage of every leg as a share of the supply, from 0 at − to 1 at +. */
  levels: number[]
  /** Multimeters on Ω: infinite without a path, not a number when something else pushes current. */
  ohms: number
  /** Tilt switches: where the ball is, from −1 at the bare end to 1 at the contacts. */
  ball: number
}

export { FLOW_MIN, IDLE, partSim, SHORT_AMPS }

export interface WireSim {
  current: number
  hot: boolean
}

export interface Sim {
  status: Status
  parts: Record<string, PartSim>
  wires: Record<string, WireSim>
  /** The voltage of legs, holes and pads, by their names in the calculation. Worked out only when somebody looks. */
  volts?: () => Record<string, number>
}

const LED_FULL_AMPS = 0.02
const LED_MAX_AMPS = 0.04
/** On one battery, and on five of them. A buzzer needs no resistor. */
const BUZZER_FULL_AMPS = 0.02
const BUZZER_MAX_AMPS = 0.15
/** A speaker is loudest when a timer chip switches it on and off directly. Four batteries are too much for it. */
export const SPEAKER_FULL_AMPS = 0.05
const SPEAKER_MAX_AMPS = 0.15
const LAMP_FULL_WATTS = BATTERY_VOLTS ** 2 / LAMP_OHMS
const LAMP_MAX_LIGHT = 6
const MOTOR_MAX_SPEED = 2.5
const BASE_MAX_AMPS = 0.1
const KNOB_MAX_AMPS = 1
const DIODE_MAX_AMPS = 1.5
const COLLECTOR_MAX_AMPS = 1
const TRANSISTOR_MAX_WATTS = 1.5
/** What the switches inside a timer chip can stand, and the voltage it needs to work. */
const CHIP_MAX_AMPS = 0.2
export const CHIP_MIN_VOLTS = 2
/** With this base current a transistor passes enough for a lamp. */
const BASE_FULL_AMPS = 0.0015

export const UNSAFE: Status[] = ['short', 'overload', 'polarity']

/** Circuits that depend on what happened before. A timer chip remembers whether it is on. A speaker only moves when its current changes. Two transistors can hold each other in one of two states. Everything else settles at once. */
export const isTimed = (c: Circuit) =>
  c.parts.some((p) => p.type === 'capacitor' || p.type === 'relay' || p.type === 'timer' || p.type === 'speaker') || c.parts.filter((p) => p.type === 'transistor').length > 1

/**
 * How much voltage a capacitor takes the wrong way round. Between two transistors that switch each other, 0.7 V is normal and harmless.
 * Everywhere else, the same voltage means that the learner has confused + and −.
 */
export const backwardsLimit = (c: Circuit) => (c.parts.filter((p) => p.type === 'transistor').length > 1 ? 1 : 0.5)

export function readPart(part: Part, { current, volts, contact = 0, middle = 0, pins = [], levels = [], ohms = Infinity }: PartReading, backwards = 0.5): PartSim {
  const amps = Math.abs(current)
  const base = { ...IDLE, current, volts, contact, middle, pins, ohms }
  switch (part.type) {
    case 'lamp': {
      const light = (amps * amps * LAMP_OHMS) / LAMP_FULL_WATTS
      return { ...base, light, halo: light, over: light > LAMP_MAX_LIGHT }
    }
    case 'led': {
      const light = Math.max(0, current) / LED_FULL_AMPS
      return { ...base, light, halo: light, over: amps > LED_MAX_AMPS, reversed: volts < -0.5 }
    }
    case 'display':
      return { ...base, segments: SEGMENTS.map((bar) => Math.max(0, pins[DISPLAY[bar]]) / LED_FULL_AMPS), over: SEGMENTS.some((bar) => pins[DISPLAY[bar]] > LED_MAX_AMPS), reversed: volts < -0.5 }
    case 'timer':
      return { ...base, levels: volts < CHIP_MIN_VOLTS ? [] : levels.map((v) => v / volts), over: [TIMER.out, TIMER.empty].some((leg) => Math.abs(pins[leg]) > CHIP_MAX_AMPS), reversed: volts < -0.5 }
    case 'diode':
      return { ...base, open: Math.min(1, Math.sqrt(Math.max(0, current) / 0.01)), over: amps > DIODE_MAX_AMPS, reversed: volts < -0.5 }
    case 'buzzer':
      return { ...base, light: Math.max(0, current) / BUZZER_FULL_AMPS, over: amps > BUZZER_MAX_AMPS, reversed: volts < -0.5 }
    case 'speaker':
      return { ...base, over: amps > SPEAKER_MAX_AMPS }
    case 'motor': {
      const speed = volts / BATTERY_VOLTS
      return { ...base, speed, over: Math.abs(speed) > MOTOR_MAX_SPEED }
    }
    case 'transistor': {
      const over = Math.abs(middle) > BASE_MAX_AMPS || amps > COLLECTOR_MAX_AMPS || amps * Math.abs(volts) > TRANSISTOR_MAX_WATTS
      return { ...base, open: Math.max(0, Math.min(1, middle / BASE_FULL_AMPS)), over, reversed: volts < -0.5 }
    }
    case 'potentiometer':
      return { ...base, over: Math.max(amps, Math.abs(current + middle)) > KNOB_MAX_AMPS }
    case 'capacitor':
      return { ...base, over: volts < -backwards, reversed: volts < -backwards }
    case 'battery':
      return { ...base, over: amps > SHORT_AMPS }
    default:
      return base
  }
}

/** A part that gets too much goes dark, falls silent or stops, whatever its current says. */
export const burn = (p: PartSim): PartSim => (p.over ? { ...p, light: 0, tone: 0, halo: 0, speed: 0, segments: p.segments.map(() => 0) } : p)

/** What each pin of a part takes from whatever it is connected to, in amperes. */
export function intake(part: Part, { current, contact, pulled, middle, pins: legs }: PartSim): number[] {
  if (legs.length > 0) return legs
  if (part.type === 'transistor' || part.type === 'potentiometer') return [current, middle, -current - middle]
  if (part.type !== 'relay') return [current, -current]
  const pins = [current, -current, contact, 0, 0]
  pins[pulled ? RELAY.pulled : RELAY.resting] = -contact
  return pins
}

export const readWire = (current: number): WireSim => ({ current, hot: Math.abs(current) > SHORT_AMPS / 2 })

export function statusOf(circuit: Circuit, parts: Sim['parts']): Status {
  const batteries = circuit.parts.filter((p) => p.type === 'battery')
  if (batteries.some((b) => parts[b.id].over)) return 'short'
  if (circuit.parts.some((p) => p.type === 'capacitor' && parts[p.id].over)) return 'polarity'
  if (circuit.parts.some((p) => parts[p.id].over)) return 'overload'
  const probes = circuit.parts.filter((p) => p.type === 'meter' && p.mode === 'Ω').map((p) => parts[p.id])
  if (probes.some((p) => Number.isNaN(p.ohms) && Math.abs(p.current) < FLOW_MIN)) return 'live'
  // In the dark, a solar cell only takes current from others.
  const cells = circuit.parts.filter((p) => p.type === 'solar')
  if (batteries.some((b) => Math.abs(parts[b.id].current) > FLOW_MIN) || cells.some((c) => parts[c.id].current < -FLOW_MIN)) return 'closed'
  if (probes.some((p) => Number.isFinite(p.ohms))) return 'measuring'
  if (circuit.parts.some((p) => p.type === 'capacitor' && Math.abs(parts[p.id].current) > FLOW_MIN)) return 'stored'
  if (circuit.parts.some((p) => p.type === 'meter' && p.mode === 'V' && Math.abs(parts[p.id].volts) >= 0.05)) return 'measuring'
  if (batteries.length === 0 && cells.length > 0 && cells.every((c) => (c.shine ?? 1) < 0.05)) return 'night'
  if (batteries.length + cells.length === 0) return probes.length > 0 ? 'open' : 'empty'
  // A full capacitor and a light sensor in the dark stop the current just like an LED that faces the wrong way.
  const holds = (p: Part) => (p.type === 'capacitor' && parts[p.id].volts > 0.5) || (p.type === 'sensor' && Math.abs(parts[p.id].volts) > 0.5)
  const stops = (p: Part) => parts[p.id].reversed || holds(p)
  return circuit.parts.some(stops) ? 'blocked' : 'open'
}

/** The state of a circuit in which nothing changes with time. */
export function simulate(circuit: Circuit): Sim {
  const solution = solve(circuit)
  if (!solution.ok) return { status: 'unknown', parts: {}, wires: {} }
  const parts: Sim['parts'] = {}
  for (const p of circuit.parts) {
    parts[p.id] = burn(readPart(p, solution.parts[p.id], backwardsLimit(circuit)))
    if (p.type === 'tilt') parts[p.id].ball = ballIn(circuit, p)
  }
  const wires: Sim['wires'] = {}
  for (const w of circuit.wires) wires[w.id] = readWire(solution.wires[w.id] ?? 0)
  return { status: statusOf(circuit, parts), parts, wires, volts: solution.volts }
}

/** Leaves out the pins that a part can do without: a relay may well have spare contacts, a number display dark bars, a timer chip legs that nobody uses, and a potentiometer works with two of its three legs. */
export const needed = (circuit: Circuit, loose: Terminal[]): Terminal[] =>
  loose.filter((t) => {
    const type = circuit.parts.find((p) => p.id === t.part)?.type
    if (type === 'display') return t.pin === DISPLAY.common
    if (type === 'timer') return [TIMER.plus, TIMER.minus, TIMER.start, TIMER.stop].includes(t.pin)
    return type !== 'relay' && (type !== 'potentiometer' || loose.filter((o) => o.part === t.part).length > 1)
  })

/** Pins with no wire attached: the places to look when the loop is broken. */
export function looseTerminals(circuit: Circuit): Terminal[] {
  const used = new Set(circuit.wires.flatMap((w) => [key(w.a), key(w.b)]))
  return needed(circuit, circuit.parts.flatMap(pinsOf).filter((t) => !used.has(key(t))))
}
