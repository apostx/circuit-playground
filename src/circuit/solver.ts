import { pinsOf } from './geometry'
import { COPPER, endNode, HOLE, pinNode } from './holes'
import { DEFAULT_OHMS, DEFAULT_UF, RELAY, type Circuit, type Part } from './types'

export const BATTERY_VOLTS = 4.5
export const BATTERY_OHMS = 0.1
export const LAMP_OHMS = 15
export const COIL_OHMS = 70
export const MOTOR_OHMS = 30
/** Wires keep a tiny resistance so the current in every single wire is defined. */
export const WIRE_OHMS = 0.001
const CONTACT_OHMS = 0.001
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
const OPEN_OHMS = 1e5
/** More than this between the two contacts comes from a battery and spoils the measurement. */
const DISTURBING_VOLTS = 0.001

// Red LED: about 1.9 V at 10 mA, plus the resistance of the chip and its legs.
const LED_NVT = 0.05
const LED_IS = 0.01 * Math.exp(-1.9 / LED_NVT)
const LED_SERIES_OHMS = 8
// Far below anything visible, yet large enough next to the wires to stay above rounding noise.
const LED_LEAK = 1e-6
const LED_VCRIT = LED_NVT * Math.log(LED_NVT / (Math.SQRT2 * LED_IS))

/** What the parts remember from one moment to the next. Without it, capacitors block and relays rest. */
export interface Memory {
  /** Length of the time step in seconds. */
  dt: number
  /** Voltage each capacitor is charged to. */
  charge: Record<string, number>
  /** Relays whose lever is held down by the coil. */
  pulled: Record<string, boolean>
  /** Last LED junction voltages, a good first guess for the next step. */
  junction: Record<string, number>
}

export interface PartReading {
  /** Current from pin 0 to pin 1, in amperes. For a relay, the current through its coil. */
  current: number
  volts: number
  /** Relays only: current from the lever into the contact it touches. */
  contact?: number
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
const glows = (p: Part) => p.type === 'lamp' && !p.out && !p.fault
const joins = (p: Part) => (p.type === 'switch' || p.type === 'button') && p.closed

/** Gaussian elimination in place. Circuit matrices are mostly zeros, so skipping them saves most of the work. */
function solveLinear(m: Float64Array, rhs: Float64Array, n: number): boolean {
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r * n + col]) > Math.abs(m[pivot * n + col])) pivot = r
    if (Math.abs(m[pivot * n + col]) < 1e-15) return false
    if (pivot !== col) {
      for (let c = col; c < n; c++) {
        const t = m[col * n + c]
        m[col * n + c] = m[pivot * n + c]
        m[pivot * n + c] = t
      }
      const t = rhs[col]
      rhs[col] = rhs[pivot]
      rhs[pivot] = t
    }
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
    if (!Number.isFinite(rhs[r])) return false
  }
  return true
}

/** SPICE-style step limiting keeps the exponential from overshooting. */
function limitJunction(next: number, previous: number): number {
  if (next <= LED_VCRIT || Math.abs(next - previous) <= 2 * LED_NVT) return next
  if (previous <= 0) return LED_NVT * Math.log(next / LED_NVT)
  const arg = 1 + (next - previous) / LED_NVT
  return arg > 0 ? previous + LED_NVT * Math.log(arg) : LED_VCRIT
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

/** Nodal analysis with Newton iteration for LEDs and backward Euler for capacitors. */
function analyse(circuit: Circuit, memory?: Memory, sending?: Set<string>): Solution {
  const node = new Map<string, number>()
  const name = (id: string) => void (node.has(id) || node.set(id, node.size))
  for (const p of circuit.parts) for (const t of pinsOf(p)) name(pinNode(p, t.pin))
  for (const w of circuit.wires) for (const t of [w.a, w.b]) if (t.part === HOLE || t.part === COPPER) name(endNode(t))
  const pin = (p: Part, i: number) => node.get(pinNode(p, i))!

  const linear: Conductor[] = []
  const add = (a: number, b: number, g: number, source = 0) => linear.push({ a, b, g, source })
  const leds: { part: Part; a: number; mid: number; b: number; v: number }[] = []
  let n = node.size

  // After an endless step every capacitor is full and blocks.
  const charging = (p: Part) => p.type === 'capacitor' && !!memory && memory.dt < Infinity
  const capacitance = (p: Part) => ((p.uf ?? DEFAULT_UF) * 1e-6) / memory!.dt
  const contactPin = (p: Part) => (memory?.pulled[p.id] ? RELAY.pulled : RELAY.resting)

  for (const p of circuit.parts) {
    const a = pin(p, 0)
    const b = pin(p, 1)
    if (p.type === 'battery') add(a, b, 1 / batteryOf(p).ohms, batteryOf(p).volts / batteryOf(p).ohms)
    else if (glows(p)) add(a, b, 1 / LAMP_OHMS)
    else if (sending?.has(p.id)) add(a, b, 1 / PROBE_OHMS, PROBE_VOLTS / PROBE_OHMS)
    else if (p.type === 'meter') add(a, b, 1 / meterOhms(p))
    else if (p.type === 'resistor') add(a, b, 1 / (p.ohms ?? DEFAULT_OHMS))
    else if (p.type === 'motor') add(a, b, 1 / MOTOR_OHMS)
    else if (joins(p)) add(a, b, 1 / CONTACT_OHMS)
    else if (charging(p)) add(a, b, capacitance(p), capacitance(p) * (memory!.charge[p.id] ?? 0))
    else if (p.type === 'relay') {
      add(a, b, 1 / COIL_OHMS)
      add(pin(p, RELAY.lever), pin(p, contactPin(p)), 1 / CONTACT_OHMS)
    } else if (p.type === 'led') {
      const mid = n++
      add(a, mid, 1 / LED_SERIES_OHMS)
      leds.push({ part: p, a, mid, b, v: memory?.junction[p.id] ?? 0 })
    }
  }
  const wireEnds = circuit.wires.map((w) => ({ id: w.id, a: node.get(endNode(w.a))!, b: node.get(endNode(w.b))!, fault: w.fault }))
  const conducts = (w: (typeof wireEnds)[number]) => !w.fault && w.a !== undefined && w.b !== undefined && w.a !== w.b
  for (const w of wireEnds) if (conducts(w)) add(w.a, w.b, 1 / WIRE_OHMS)

  // One reference node per electrically separate island keeps the matrix regular.
  const root = Array.from({ length: n }, (_, i) => i)
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  for (const c of linear) root[find(c.a)] = find(c.b)
  for (const d of leds) root[find(d.mid)] = find(d.b)
  const grounds: number[] = []
  for (let i = 0; i < n; i++) if (find(i) === i) grounds.push(i)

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

  let volts = new Float64Array(n)
  let converged = false
  for (let round = 0; round < 300 && !converged; round++) {
    const m = baseM.slice()
    const rhs = baseRhs.slice()
    for (const d of leds) {
      const e = Math.exp(d.v / LED_NVT)
      const g = (LED_IS / LED_NVT) * e + LED_LEAK
      const i = LED_IS * (e - 1) + LED_LEAK * d.v
      stamp(m, rhs, d.mid, d.b, g, g * d.v - i)
    }
    for (const i of grounds) {
      m.fill(0, i * n, (i + 1) * n)
      m[i * n + i] = 1
      rhs[i] = 0
    }
    if (!solveLinear(m, rhs, n)) break
    volts = rhs
    converged = true
    for (const d of leds) {
      const v = limitJunction(volts[d.mid] - volts[d.b], d.v)
      if (Math.abs(v - d.v) > 1e-6) converged = false
      d.v = v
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
    else if (p.type === 'motor') reading.current = v / MOTOR_OHMS
    else if (joins(p)) reading.current = v / CONTACT_OHMS
    else if (charging(p)) reading.current = capacitance(p) * (v - (memory!.charge[p.id] ?? 0))
    else if (p.type === 'relay') {
      reading.current = v / COIL_OHMS
      reading.contact = (volts[pin(p, RELAY.lever)] - volts[pin(p, contactPin(p))]) / CONTACT_OHMS
    }
    parts[p.id] = reading
  }
  const junction: Solution['junction'] = {}
  for (const d of leds) {
    parts[d.part.id].current = (volts[d.a] - volts[d.mid]) / LED_SERIES_OHMS
    junction[d.part.id] = d.v
  }

  const wires: Solution['wires'] = {}
  for (const w of wireEnds) {
    wires[w.id] = conducts(w) ? (volts[w.a] - volts[w.b]) / WIRE_OHMS : 0
  }
  return { ok: converged, parts, wires, junction }
}
