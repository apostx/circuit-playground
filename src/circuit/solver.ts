import { pinsOf } from './geometry'
import { COPPER, endNode, HOLE, pinNode } from './holes'
import { BATTERY_VOLTS } from './idle'
import { ballIn } from './tilt'
import {
  DEFAULT_OHMS, DEFAULT_POTENTIOMETER_OHMS, DEFAULT_UF, DISPLAY, LED_VOLTS, POTENTIOMETER, RELAY, SEGMENTS, TIMER, TINTS, TRANSISTOR, sensorOhms, thermistorOhms, type Circuit, type Part, type Tint,
} from './types'

export { BATTERY_VOLTS }
export const BATTERY_OHMS = 0.1
export const LAMP_OHMS = 15
export const COIL_OHMS = 70
export const MOTOR_OHMS = 30
/** The coil of a small speaker. With the usual 8 Ω it would take too much from a timer chip. */
export const SPEAKER_OHMS = 64
/** Wires keep a tiny resistance so the current in every single wire is defined. */
export const WIRE_OHMS = 0.001
const CONTACT_OHMS = 0.001
// What is left when the contact of a potentiometer stands at the very end of the resistor.
const END_OHMS = 0.1
// An empty battery still shows a little voltage, but it cannot push any current worth mentioning.
const EMPTY_VOLTS = 0.5
const EMPTY_OHMS = 50
// Measuring must not disturb the circuit: across a part almost nothing flows through the meter, in a path it is like a wire.
const VOLTMETER_OHMS = 1e7
const AMMETER_OHMS = 0.01
// To measure resistance, the multimeter sends its own current. It is too weak to light a lamp or to open an LED.
const PROBE_VOLTS = 0.4
const PROBE_OHMS = 50
/** From here on the display shows that there is no path at all. */
const OPEN_OHMS = 5e5
/** More than this between the two contacts comes from a battery and spoils the measurement. */
const DISTURBING_VOLTS = 0.001

// The color of an LED decides which voltage it needs. The resistance of the chip and its legs comes on top.
const LED_NVT = 0.05
const LED_SERIES_OHMS = 8
// Every bar of a number display is a red LED behind a resistor of its own, inside the case.
const BAR_OHMS = 130
// A silicon diode for up to 1 A: 0.7 V for a little current, and about 0.85 V for a lamp.
const DIODE_OHMS = 0.1
// The electronics inside a buzzer need about 2 V to start, and current gets in only from the + side. That is close enough to an LED.
const BUZZER_OHMS = 130
// Far below anything visible, yet large enough next to the wires to stay above rounding noise.
const LED_LEAK = 1e-6

// A small NPN transistor (Ebers-Moll model): about 0.7 V at the base, and up to 200 times the base current through the collector.
const BJT_VT = 0.026
const BJT_IS = 2e-13
const GAIN = 200
/** Connected the wrong way round it does not amplify at all, like the common 2N3904. */
const REVERSE_GAIN = 0.7
const BASE_OHMS = 10
// A base without a wire must stay off, so far less leaks in than out.
const BASE_LEAK = 1e-6
const COLLECTOR_LEAK = 1e-9

// A timer chip like the 555, which got its name from the three resistors of 5 kΩ inside. They divide the supply voltage into thirds.
const DIVIDER_OHMS = 5000
const RESET_OHMS = 100_000
/** Its two switches: `out` leads to + or to −, and `empty` leads to − while the chip is off. */
const CHIP_OHMS = 12
// The legs that only look at a voltage take almost nothing.
const LOOK_LEAK = 1e-7

/** Currents below this are rounding errors. */
const NOISE_AMPS = 1e-10

/** What the parts remember from one moment to the next. Without it, capacitors block and relays rest. */
export interface Memory {
  /** Length of the time step in seconds. */
  dt: number
  /** Voltage each capacitor is charged to. */
  charge: Record<string, number>
  /** Relays whose lever is held down by the coil, and timer chips that are on. */
  pulled: Record<string, boolean>
  /** Last junction voltages of diodes, LEDs, buzzers and transistors. They are a good first guess, and they decide which of two stable states goes on. */
  junction: Record<string, number>
}

export interface PartReading {
  /** Current from pin 0 to pin 1, in amperes. For a relay, the current through its coil. For a part with three legs, into the first one. */
  current: number
  volts: number
  /** Relays only: current from the lever into the contact it touches. */
  contact?: number
  /** Parts with three legs: current into the middle one. Together with the first current it leaves through the last leg. */
  middle?: number
  /** Parts with many legs: current into each of them. */
  pins?: number[]
  /** Timer chips: the voltage of each leg, seen from the − leg. */
  levels?: number[]
  /** Multimeters on Ω only: infinite without a path, not a number when something else pushes current. */
  ohms?: number
}

export interface Solution {
  /** False when no reliable operating point was found. Never show results from it. */
  ok: boolean
  parts: Record<string, PartReading>
  /** Current through each wire from a to b, in amperes. */
  wires: Record<string, number>
  junction: Record<string, number>
  /** The voltage of all metal that a battery or a charged capacitor reaches, seen from the lowest − there. */
  volts: () => Record<string, number>
}

interface Conductor {
  a: number
  b: number
  g: number
  /** Norton source pushing current from b to a, inside the element. */
  source: number
}

const batteryOf = (p: Part) => (p.fault ? { volts: EMPTY_VOLTS, ohms: EMPTY_OHMS } : { volts: BATTERY_VOLTS, ohms: BATTERY_OHMS })
const meterOhms = (p: Part) => (p.mode === 'A' ? AMMETER_OHMS : VOLTMETER_OHMS)
/** The two parts into which the contact of a potentiometer divides its resistor. */
function sidesOf({ ohms = DEFAULT_POTENTIOMETER_OHMS, knob = 0.5 }: Part): [first: number, last: number] {
  return [Math.max(END_OHMS, ohms * knob), Math.max(END_OHMS, ohms * (1 - knob))]
}
const seriesOhms = (p: Part) => (p.type === 'buzzer' ? BUZZER_OHMS : p.type === 'diode' ? DIODE_OHMS : LED_SERIES_OHMS)
export const faradsOf = (p: Part) => (p.uf ?? DEFAULT_UF) * 1e-6
const glows = (p: Part) => p.type === 'lamp' && !p.out && !p.fault
const joins = (c: Circuit, p: Part) => ((p.type === 'switch' || p.type === 'button') && p.closed) || (p.type === 'tilt' && ballIn(c, p) === 1)

/** Lets current through in one direction only, and more of it the higher the voltage. */
interface Diode {
  nvt: number
  is: number
  /** From here on the current rises so steeply that the search has to take small steps. */
  critical: number
}

const diode = (nvt: number, is: number): Diode => ({ nvt, is, critical: nvt * Math.log(nvt / (Math.SQRT2 * is)) })
const LED = Object.fromEntries(TINTS.map((tint) => [tint, diode(LED_NVT, 0.01 * Math.exp(-LED_VOLTS[tint] / LED_NVT))])) as Record<Tint, Diode>
const SILICON = diode(BJT_VT, BJT_IS)
const RECTIFIER = diode(0.045, 0.01 * Math.exp(-0.7 / 0.045))
// A small solar panel: in full sun it pushes up to 160 mA, however little it has to push against, and gives up at about 5 V.
// In the dark its cells are plain diodes that let some current back.
const SOLAR_AMPS = 0.16
const SOLAR_BACK_OHMS = 300
const PANEL = diode(0.3, SOLAR_AMPS * Math.exp(-5.3 / 0.3))

interface Junction {
  key: string
  a: number
  b: number
  diode: Diode
  /** Share of the diode current that really flows through this junction. */
  share: number
  leak: number
  v: number
}

/** Current and slope of a diode at a voltage. */
const diodeAt = ({ nvt, is }: Diode, v: number) => {
  const e = Math.exp(v / nvt)
  return { i: is * (e - 1), g: (is / nvt) * e }
}

/** Gaussian elimination in place. Circuit matrices are mostly zeros, so skipping them saves most of the work. Returns the sign of the determinant, or 0 without a solution. */
function solveLinear(m: Float64Array, rhs: Float64Array, n: number): number {
  let sign = 1
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r * n + col]) > Math.abs(m[pivot * n + col])) pivot = r
    if (Math.abs(m[pivot * n + col]) < 1e-15) return 0
    if (pivot !== col) {
      sign = -sign
      for (let c = col; c < n; c++) {
        const t = m[col * n + c]
        m[col * n + c] = m[pivot * n + c]
        m[pivot * n + c] = t
      }
      const t = rhs[col]
      rhs[col] = rhs[pivot]
      rhs[pivot] = t
    }
    if (m[col * n + col] < 0) sign = -sign
    for (let r = col + 1; r < n; r++) {
      const f = m[r * n + col] / m[col * n + col]
      if (f === 0) continue
      for (let c = col; c < n; c++) m[r * n + c] -= f * m[col * n + c]
      rhs[r] -= f * rhs[col]
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    for (let c = r + 1; c < n; c++) rhs[r] -= m[r * n + c] * rhs[c]
    rhs[r] /= m[r * n + r]
    if (!Number.isFinite(rhs[r])) return 0
  }
  return sign
}

/** SPICE-style step limiting keeps the exponential from overshooting. */
function limitJunction(next: number, previous: number, { nvt, critical }: Diode): number {
  if (next <= critical || Math.abs(next - previous) <= 2 * nvt) return next
  if (previous <= 0) return nvt * Math.log(next / nvt)
  const arg = 1 + (next - previous) / nvt
  return arg > 0 ? previous + nvt * Math.log(arg) : critical
}

/**
 * With a memory this computes the next moment, without one the state in which nothing changes any more.
 * A multimeter on Ω first looks for a voltage from a battery, and only sends its own current when there is none.
 */
export function solve(circuit: Circuit, memory?: Memory): Solution {
  const probes = circuit.parts.filter((p) => p.type === 'meter' && p.mode === 'Ω').map((p) => p.id)
  if (probes.length === 0) return analyse(circuit, memory)
  const quiet = analyse(circuit, memory && { ...memory, dt: Infinity })
  const sending = new Set(probes.filter((id) => Math.abs(quiet.parts[id].volts) < DISTURBING_VOLTS))
  const solution = analyse(circuit, memory, sending)
  for (const id of probes) solution.parts[id].ohms = sending.has(id) ? resistance(solution.parts[id]) : NaN
  return solution
}

function resistance({ volts, current }: PartReading): number {
  // A charged capacitor pushes back.
  if (volts < -1e-6 || current > 1e-6) return NaN
  return volts >= -current * OPEN_OHMS ? Infinity : Math.max(0, volts / -current)
}

function readDisplay(p: Part, at: (pin: number) => number, junction: Record<string, number>): PartReading {
  const minus = at(DISPLAY.common)
  const pins = Array<number>(8).fill(0)
  for (const bar of SEGMENTS) {
    const current = (at(DISPLAY[bar]) - minus - junction[`${p.id}.${bar}`]) / BAR_OHMS
    pins[DISPLAY[bar]] = current
    pins[DISPLAY.common] -= current
  }
  const across = SEGMENTS.map((bar) => at(DISPLAY[bar]) - minus)
  // A voltage the wrong way round says more than those of the other bars.
  const lowest = Math.min(...across)
  return { current: -pins[DISPLAY.common], volts: lowest < -0.5 ? lowest : Math.max(...across), pins }
}

/** The resistors and switches inside a timer chip, from leg to leg. */
const insideTimer = (on = false): [from: number, to: number, g: number][] => [
  [TIMER.plus, TIMER.tune, 1 / DIVIDER_OHMS],
  [TIMER.tune, TIMER.minus, 1 / (2 * DIVIDER_OHMS)],
  [TIMER.plus, TIMER.reset, 1 / RESET_OHMS],
  [TIMER.plus, TIMER.start, LOOK_LEAK],
  [TIMER.stop, TIMER.minus, LOOK_LEAK],
  [TIMER.out, on ? TIMER.plus : TIMER.minus, 1 / CHIP_OHMS],
  [TIMER.empty, TIMER.minus, on ? LOOK_LEAK : 1 / CHIP_OHMS],
]

function readTimer(at: (pin: number) => number, on?: boolean): PartReading {
  const pins = Array<number>(8).fill(0)
  for (const [from, to, g] of insideTimer(on)) {
    const current = (at(from) - at(to)) * g
    pins[from] += current
    pins[to] -= current
  }
  const levels = pins.map((_, i) => at(i) - at(TIMER.minus))
  return { current: pins[TIMER.plus], volts: levels[TIMER.plus], pins, levels }
}

/** Nodal analysis with Newton iteration for LEDs and transistors, and backward Euler for capacitors. */
function analyse(circuit: Circuit, memory?: Memory, sending?: Set<string>): Solution {
  const node = new Map<string, number>()
  const name = (id: string) => void (node.has(id) || node.set(id, node.size))
  for (const p of circuit.parts) for (const t of pinsOf(p)) name(pinNode(p, t.pin))
  for (const w of circuit.wires) for (const t of [w.a, w.b]) if (t.part === HOLE || t.part === COPPER) name(endNode(t))
  const pin = (p: Part, i: number) => node.get(pinNode(p, i))!

  const linear: Conductor[] = []
  const add = (a: number, b: number, g: number, source = 0) => linear.push({ a, b, g, source })
  /** Diodes, LEDs and buzzers. */
  const oneWay: { part: Part; a: number; mid: number }[] = []
  const transistors: { part: Part; inner: number; collector: number; emitter: number; be: Junction; bc: Junction }[] = []
  const junctions: Junction[] = []
  const junctionOf = (key: string, a: number, b: number, diode: Diode, share: number, leak: number) => {
    const j: Junction = { key, a, b, diode, share, leak, v: memory?.junction[key] ?? 0 }
    junctions.push(j)
    return j
  }
  let n = node.size

  // After an endless step every capacitor is full and blocks.
  const charging = (p: Part) => p.type === 'capacitor' && !!memory && memory.dt < Infinity
  const capacitance = (p: Part) => faradsOf(p) / memory!.dt
  const contactPin = (p: Part) => (memory?.pulled[p.id] ? RELAY.pulled : RELAY.resting)

  for (const p of circuit.parts) {
    const a = pin(p, 0)
    const b = pin(p, 1)
    if (p.type === 'battery') add(a, b, 1 / batteryOf(p).ohms, batteryOf(p).volts / batteryOf(p).ohms)
    else if (p.type === 'solar') {
      add(a, b, 1 / SOLAR_BACK_OHMS, SOLAR_AMPS * (p.shine ?? 1))
      junctionOf(p.id, a, b, PANEL, 1, 0)
    } else if (glows(p)) add(a, b, 1 / LAMP_OHMS)
    else if (sending?.has(p.id)) add(a, b, 1 / PROBE_OHMS, PROBE_VOLTS / PROBE_OHMS)
    else if (p.type === 'meter') add(a, b, 1 / meterOhms(p))
    else if (p.type === 'resistor') add(a, b, 1 / (p.ohms ?? DEFAULT_OHMS))
    else if (p.type === 'sensor') add(a, b, 1 / sensorOhms(p))
    else if (p.type === 'thermistor') add(a, b, 1 / thermistorOhms(p))
    else if (p.type === 'motor') add(a, b, 1 / MOTOR_OHMS)
    else if (p.type === 'speaker') add(a, b, 1 / SPEAKER_OHMS)
    else if (joins(circuit, p)) add(a, b, 1 / CONTACT_OHMS)
    else if (charging(p)) add(a, b, capacitance(p), capacitance(p) * (memory!.charge[p.id] ?? 0))
    else if (p.type === 'relay') {
      add(a, b, 1 / COIL_OHMS)
      add(pin(p, RELAY.lever), pin(p, contactPin(p)), 1 / CONTACT_OHMS)
    } else if (p.type === 'potentiometer') {
      const [first, last] = sidesOf(p)
      add(a, b, 1 / first)
      add(b, pin(p, POTENTIOMETER.last), 1 / last)
    } else if (p.type === 'display') {
      for (const bar of SEGMENTS) {
        const mid = n++
        add(pin(p, DISPLAY[bar]), mid, 1 / BAR_OHMS)
        junctionOf(`${p.id}.${bar}`, mid, pin(p, DISPLAY.common), LED.red, 1, LED_LEAK)
      }
    } else if (p.type === 'timer') {
      for (const [from, to, g] of insideTimer(memory?.pulled[p.id])) add(pin(p, from), pin(p, to), g)
    } else if (p.type === 'led' || p.type === 'buzzer' || p.type === 'diode') {
      const mid = n++
      add(a, mid, 1 / seriesOhms(p))
      oneWay.push({ part: p, a, mid })
      junctionOf(p.id, mid, b, p.type === 'diode' ? RECTIFIER : LED[p.tint ?? 'red'], 1, LED_LEAK)
    } else if (p.type === 'transistor') {
      const inner = n++
      const [collector, emitter] = [pin(p, TRANSISTOR.collector), pin(p, TRANSISTOR.emitter)]
      add(pin(p, TRANSISTOR.base), inner, 1 / BASE_OHMS)
      transistors.push({
        part: p, inner, collector, emitter,
        be: junctionOf(`${p.id}.be`, inner, emitter, SILICON, 1 / GAIN, BASE_LEAK),
        bc: junctionOf(`${p.id}.bc`, inner, collector, SILICON, 1 / REVERSE_GAIN, COLLECTOR_LEAK),
      })
    }
  }
  const wireEnds = circuit.wires.map((w) => ({ id: w.id, a: node.get(endNode(w.a))!, b: node.get(endNode(w.b))!, fault: w.fault }))
  const conducts = (w: (typeof wireEnds)[number]) => !w.fault && w.a !== undefined && w.b !== undefined && w.a !== w.b
  for (const w of wireEnds) if (conducts(w)) add(w.a, w.b, 1 / WIRE_OHMS)

  // One reference node per electrically separate island keeps the matrix regular.
  const root = Array.from({ length: n }, (_, i) => i)
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  for (const c of linear) root[find(c.a)] = find(c.b)
  for (const j of junctions) root[find(j.a)] = find(j.b)

  const stamp = (m: Float64Array, rhs: Float64Array, a: number, b: number, g: number, source: number) => {
    m[a * n + a] += g
    m[b * n + b] += g
    m[a * n + b] -= g
    m[b * n + a] -= g
    rhs[a] += source
    rhs[b] -= source
  }
  const baseM = new Float64Array(n * n)
  const baseRhs = new Float64Array(n)
  for (const c of linear) stamp(baseM, baseRhs, c.a, c.b, c.g, c.source)
  // A leg that hangs loose is a poor reference: everything else would be measured through its tiny leak.
  const best = new Map<number, number>()
  for (let i = 0; i < n; i++) {
    const other = best.get(find(i))
    if (other === undefined || baseM[i * n + i] > baseM[other * n + other]) best.set(find(i), i)
  }
  const grounds = [...best.values()]

  let volts = new Float64Array(n)
  /** Looks for a state in which all currents add up, starting from the present junction voltages. */
  const settle = (rounds: number): 'stable' | 'unstable' | null => {
    for (let round = 0; round < rounds; round++) {
      const m = baseM.slice()
      const rhs = baseRhs.slice()
      for (const j of junctions) {
        const { i, g } = diodeAt(j.diode, j.v)
        const slope = j.share * g + j.leak
        stamp(m, rhs, j.a, j.b, slope, slope * j.v - (j.share * i + j.leak * j.v))
      }
      // The base current opens the way from the collector to the emitter.
      for (const { inner, collector, emitter, be, bc } of transistors) {
        const [forward, backward] = [diodeAt(SILICON, be.v), diodeAt(SILICON, bc.v)]
        const rest = forward.i - forward.g * be.v - (backward.i - backward.g * bc.v)
        for (const [at, sign] of [[collector, 1], [emitter, -1]]) {
          m[at * n + inner] += sign * (forward.g - backward.g)
          m[at * n + emitter] -= sign * forward.g
          m[at * n + collector] += sign * backward.g
          rhs[at] -= sign * rest
        }
      }
      for (const i of grounds) {
        m.fill(0, i * n, (i + 1) * n)
        m[i * n + i] = 1
        rhs[i] = 0
      }
      const sign = solveLinear(m, rhs, n)
      if (sign === 0) return null
      volts = rhs
      let converged = true
      for (const j of junctions) {
        const v = limitJunction(volts[j.a] - volts[j.b], j.v, j.diode)
        const error = Math.abs(v - j.v)
        // On a loose leg even rounding noise moves the voltage, but it moves no current.
        if (error > 1e-6 && error * (diodeAt(j.diode, Math.max(v, j.v)).g + j.leak) > NOISE_AMPS) converged = false
        j.v = v
      }
      if (converged) return sign > 0 ? 'stable' : 'unstable'
    }
    return null
  }

  const pair = transistors.length > 1
  let state = settle(pair ? 60 : 300)
  if (pair && state !== 'stable') {
    // Two transistors can hold each other on or off. In between they only balance, like a pencil on its tip, and the
    // smallest push decides. So one after the other gets that push.
    const balance = state && { volts, at: junctions.map((j) => j.v) }
    for (let i = 0; i < transistors.length && state !== 'stable'; i++) {
      for (const j of junctions) if (j.diode === SILICON) j.v = j === transistors[i].be ? 0.75 : 0
      state = settle(300)
    }
    if (state !== 'stable' && balance) {
      state = 'unstable'
      volts = balance.volts
      junctions.forEach((j, i) => (j.v = balance.at[i]))
    }
  }

  const parts: Solution['parts'] = {}
  for (const p of circuit.parts) {
    const v = volts[pin(p, 0)] - volts[pin(p, 1)]
    const reading: PartReading = { current: 0, volts: v }
    if (p.type === 'battery') reading.current = (v - batteryOf(p).volts) / batteryOf(p).ohms
    else if (glows(p)) reading.current = v / LAMP_OHMS
    else if (sending?.has(p.id)) reading.current = (v - PROBE_VOLTS) / PROBE_OHMS
    else if (p.type === 'meter') reading.current = v / meterOhms(p)
    else if (p.type === 'resistor') reading.current = v / (p.ohms ?? DEFAULT_OHMS)
    else if (p.type === 'sensor') reading.current = v / sensorOhms(p)
    else if (p.type === 'thermistor') reading.current = v / thermistorOhms(p)
    else if (p.type === 'motor') reading.current = v / MOTOR_OHMS
    else if (p.type === 'speaker') reading.current = v / SPEAKER_OHMS
    else if (joins(circuit, p)) reading.current = v / CONTACT_OHMS
    else if (charging(p)) reading.current = capacitance(p) * (v - (memory!.charge[p.id] ?? 0))
    else if (p.type === 'relay') {
      reading.current = v / COIL_OHMS
      reading.contact = (volts[pin(p, RELAY.lever)] - volts[pin(p, contactPin(p))]) / CONTACT_OHMS
    } else if (p.type === 'potentiometer') {
      const [first, last] = sidesOf(p)
      const end = volts[pin(p, POTENTIOMETER.last)]
      reading.current = v / first
      reading.middle = (volts[pin(p, POTENTIOMETER.contact)] - end) / last - v / first
      reading.volts = volts[pin(p, POTENTIOMETER.first)] - end
    }
    parts[p.id] = reading
  }
  const junction: Solution['junction'] = {}
  for (const j of junctions) junction[j.key] = j.v
  for (const p of circuit.parts) if (p.type === 'timer') parts[p.id] = readTimer((i) => volts[pin(p, i)], memory?.pulled[p.id])
  for (const p of circuit.parts) if (p.type === 'display') parts[p.id] = readDisplay(p, (i) => volts[pin(p, i)], junction)
  for (const p of circuit.parts) if (p.type === 'solar') parts[p.id].current = parts[p.id].volts / SOLAR_BACK_OHMS + diodeAt(PANEL, junction[p.id]).i - SOLAR_AMPS * (p.shine ?? 1)
  for (const d of oneWay) parts[d.part.id].current = (volts[d.a] - volts[d.mid]) / seriesOhms(d.part)
  for (const { part: p, inner, collector, emitter, be, bc } of transistors) {
    const [forward, backward] = [diodeAt(SILICON, be.v).i, diodeAt(SILICON, bc.v).i]
    parts[p.id] = {
      volts: volts[collector] - volts[emitter],
      current: forward - backward - bc.share * backward - bc.leak * bc.v,
      middle: (volts[pin(p, TRANSISTOR.base)] - volts[inner]) / BASE_OHMS,
    }
  }

  const wires: Solution['wires'] = {}
  for (const w of wireEnds) {
    wires[w.id] = conducts(w) ? (volts[w.a] - volts[w.b]) / WIRE_OHMS : 0
  }
  const levels = () => {
    const zero = new Map<number, number>()
    const from = (island: number, v: number) => zero.set(island, Math.min(zero.get(island) ?? Infinity, v))
    for (const p of circuit.parts) if (p.type === 'battery') from(find(pin(p, 1)), volts[pin(p, 1)])
    const powered = new Set(zero.keys())
    for (const p of circuit.parts) {
      const island = find(pin(p, 0))
      if ((charging(p) || p.type === 'solar') && !powered.has(island) && Math.abs(volts[pin(p, 0)] - volts[pin(p, 1)]) > 0.05) from(island, Math.min(volts[pin(p, 0)], volts[pin(p, 1)]))
    }
    const known: Record<string, number> = {}
    const read = (id: string, i: number) => {
      const reference = zero.get(find(i))
      if (reference !== undefined) known[id] = volts[i] - reference
    }
    for (const [id, i] of node) read(id, i)
    // A schematic knows the legs, but not the holes or pads.
    for (const p of circuit.parts) for (const t of pinsOf(p)) read(`${p.id}.${t.pin}`, pin(p, t.pin))
    return known
  }
  return { ok: state !== null, parts, wires, junction, volts: levels }
}
