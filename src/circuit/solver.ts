import { DEFAULT_OHMS, key, type Circuit, type Part } from './types'

export const BATTERY_VOLTS = 4.5
export const BATTERY_OHMS = 0.1
export const LAMP_OHMS = 15
/** Wires keep a tiny resistance so the current in every single wire is defined. */
export const WIRE_OHMS = 0.001
const SWITCH_OHMS = 0.001

// Red LED: about 1.9 V at 10 mA, plus the resistance of the chip and its legs.
const LED_NVT = 0.05
const LED_IS = 0.01 * Math.exp(-1.9 / LED_NVT)
const LED_SERIES_OHMS = 8
// Far below anything visible, yet large enough next to the wires to stay above rounding noise.
const LED_LEAK = 1e-6
const LED_VCRIT = LED_NVT * Math.log(LED_NVT / (Math.SQRT2 * LED_IS))

export interface Solution {
  /** False when no reliable operating point was found. Never show results from it. */
  ok: boolean
  /** Current through each part from pin 0 to pin 1, in amperes. */
  parts: Record<string, { current: number; volts: number }>
  /** Current through each wire from a to b, in amperes. */
  wires: Record<string, number>
}

interface Conductor {
  a: number
  b: number
  g: number
  /** Norton source pushing current from b to a, inside the element. */
  source?: number
}

function solveLinear(m: number[][], rhs: number[]): number[] | null {
  const n = rhs.length
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r
    if (Math.abs(m[pivot][col]) < 1e-15) return null
    if (pivot !== col) {
      ;[m[col], m[pivot]] = [m[pivot], m[col]]
      ;[rhs[col], rhs[pivot]] = [rhs[pivot], rhs[col]]
    }
    for (let r = col + 1; r < n; r++) {
      const f = m[r][col] / m[col][col]
      if (f === 0) continue
      for (let c = col; c < n; c++) m[r][c] -= f * m[col][c]
      rhs[r] -= f * rhs[col]
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    for (let c = r + 1; c < n; c++) rhs[r] -= m[r][c] * rhs[c]
    rhs[r] /= m[r][r]
  }
  return rhs.every(Number.isFinite) ? rhs : null
}

/** SPICE-style step limiting keeps the exponential from overshooting. */
function limitJunction(next: number, previous: number): number {
  if (next <= LED_VCRIT || Math.abs(next - previous) <= 2 * LED_NVT) return next
  if (previous <= 0) return LED_NVT * Math.log(next / LED_NVT)
  const arg = 1 + (next - previous) / LED_NVT
  return arg > 0 ? previous + LED_NVT * Math.log(arg) : LED_VCRIT
}

/** DC operating point by nodal analysis, with Newton iteration for LEDs. */
export function solve(circuit: Circuit): Solution {
  const node = new Map<string, number>()
  for (const p of circuit.parts) {
    node.set(`${p.id}.0`, node.size)
    node.set(`${p.id}.1`, node.size)
  }
  const pin = (p: Part, i: 0 | 1) => node.get(`${p.id}.${i}`)!

  const linear: Conductor[] = []
  const leds: { part: Part; a: number; mid: number; b: number; v: number }[] = []
  let count = node.size

  for (const p of circuit.parts) {
    const a = pin(p, 0)
    const b = pin(p, 1)
    if (p.type === 'battery') linear.push({ a, b, g: 1 / BATTERY_OHMS, source: BATTERY_VOLTS / BATTERY_OHMS })
    else if (p.type === 'lamp' && !p.out) linear.push({ a, b, g: 1 / LAMP_OHMS })
    else if (p.type === 'resistor') linear.push({ a, b, g: 1 / (p.ohms ?? DEFAULT_OHMS) })
    else if (p.type === 'switch' && p.closed) linear.push({ a, b, g: 1 / SWITCH_OHMS })
    else if (p.type === 'led') {
      const mid = count++
      linear.push({ a, b: mid, g: 1 / LED_SERIES_OHMS })
      leds.push({ part: p, a, mid, b, v: 0 })
    }
  }
  const wireEnds = circuit.wires.map((w) => ({ id: w.id, a: node.get(key(w.a)), b: node.get(key(w.b)) }))
  for (const w of wireEnds) {
    if (w.a !== undefined && w.b !== undefined && w.a !== w.b) linear.push({ a: w.a, b: w.b, g: 1 / WIRE_OHMS })
  }

  // One reference node per electrically separate island keeps the matrix regular.
  const root = Array.from({ length: count }, (_, i) => i)
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  for (const c of linear) root[find(c.a)] = find(c.b)
  for (const d of leds) root[find(d.mid)] = find(d.b)

  let volts: number[] = new Array(count).fill(0)
  let converged = false
  for (let step = 0; step < 300 && !converged; step++) {
    const m = Array.from({ length: count }, () => new Array<number>(count).fill(0))
    const rhs = new Array<number>(count).fill(0)
    const stamp = ({ a, b, g, source = 0 }: Conductor) => {
      m[a][a] += g
      m[b][b] += g
      m[a][b] -= g
      m[b][a] -= g
      rhs[a] += source
      rhs[b] -= source
    }
    linear.forEach(stamp)
    for (const d of leds) {
      const e = Math.exp(d.v / LED_NVT)
      const g = (LED_IS / LED_NVT) * e + LED_LEAK
      const i = LED_IS * (e - 1) + LED_LEAK * d.v
      stamp({ a: d.mid, b: d.b, g, source: g * d.v - i })
    }
    for (let i = 0; i < count; i++) {
      if (find(i) !== i) continue
      m[i].fill(0)
      m[i][i] = 1
      rhs[i] = 0
    }
    const next = solveLinear(m, rhs)
    if (!next) break
    volts = next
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
    let current = 0
    if (p.type === 'battery') current = (v - BATTERY_VOLTS) / BATTERY_OHMS
    else if (p.type === 'lamp' && !p.out) current = v / LAMP_OHMS
    else if (p.type === 'resistor') current = v / (p.ohms ?? DEFAULT_OHMS)
    else if (p.type === 'switch' && p.closed) current = v / SWITCH_OHMS
    parts[p.id] = { current, volts: v }
  }
  for (const d of leds) parts[d.part.id].current = (volts[d.a] - volts[d.mid]) / LED_SERIES_OHMS

  const wires: Solution['wires'] = {}
  for (const w of wireEnds) {
    wires[w.id] = w.a === undefined || w.b === undefined || w.a === w.b ? 0 : (volts[w.a] - volts[w.b]) / WIRE_OHMS
  }
  return { ok: converged, parts, wires }
}
