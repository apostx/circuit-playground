import { FLOW_MIN, partSim, simulate, type Sim } from '../circuit/simulate'
import type { Circuit, PartType } from '../circuit/types'

/** `lit` accepts any visible light; `dim` and `bright` are the two halves worth telling apart by eye. */
export type Light = 'dark' | 'lit' | 'dim' | 'bright'

/** One line of the pictorial goal: put the circuit in this state and expect these lights. */
export interface Row {
  switches?: boolean[]
  /** Indexes of lamps whose bulb is unscrewed. */
  out?: number[]
  lamps?: (Light | null)[]
  leds?: (Light | null)[]
}

export type Verdict = 'pass' | 'fail' | 'unknown'
export type Reason =
  | 'missing' | 'short' | 'overload' | 'reversed' | 'gap' | 'bypass' | 'tooDim' | 'tooBright' | 'unknown'

export interface RowResult {
  verdict: Verdict
  reason?: Reason
}

/** Which real part plays each role. Learners may swap them: either switch can serve either lamp. */
export interface Roles {
  switches: string[]
  lamps: string[]
  leds: string[]
}

export interface Report {
  passed: boolean
  rows: RowResult[]
  /** No short circuit and no overloaded part in any tested state. */
  safe: Verdict
  /** The first state worth looking at when the goal is not met. */
  failure: { row: number; reason: Reason } | null
  roles: Roles
}

const DARK_BELOW = 0.02
const VISIBLE = 0.035
const DIM_BELOW = 0.55
const BRIGHT = 0.8

export function matches(expected: Light, light: number): boolean {
  switch (expected) {
    case 'dark':
      return light < DARK_BELOW
    case 'lit':
      return light >= VISIBLE
    case 'dim':
      return light >= VISIBLE && light < DIM_BELOW
    case 'bright':
      return light >= BRIGHT
  }
}

export const lightName = (light: number): 'dark' | 'dim' | 'bright' =>
  light < DARK_BELOW ? 'dark' : light < DIM_BELOW ? 'dim' : 'bright'

const idsOf = (c: Circuit, type: PartType) =>
  c.parts.filter((p) => p.type === type).map((p) => p.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))

export const naturalRoles = (c: Circuit): Roles => ({
  switches: idsOf(c, 'switch'),
  lamps: idsOf(c, 'lamp'),
  leds: idsOf(c, 'led'),
})

export function applyRow(c: Circuit, row: Row, roles: Roles): Circuit {
  return {
    ...c,
    parts: c.parts.map((p) => {
      if (p.type === 'switch') {
        const i = roles.switches.indexOf(p.id)
        return { ...p, closed: row.switches?.[i] ?? p.closed }
      }
      if (p.type === 'lamp') return { ...p, out: (row.out ?? []).includes(roles.lamps.indexOf(p.id)) }
      return p
    }),
  }
}

function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) return [items]
  return items.flatMap((item, i) => permutations(items.toSpliced(i, 1)).map((rest) => [item, ...rest]))
}

function explain(sim: Sim, id: string, expected: Light): Reason {
  const part = partSim(sim, id)
  if (sim.status === 'short') return 'short'
  if (part.over) return 'overload'
  if (expected === 'dark') return 'bypass'
  if (part.light < DARK_BELOW) {
    if (part.reversed) return 'reversed'
    return Math.abs(part.current) > FLOW_MIN ? 'tooDim' : 'gap'
  }
  return expected === 'dim' ? 'tooBright' : 'tooDim'
}

function checkRow(sim: Sim, row: Row, roles: Roles): RowResult {
  if (sim.status === 'unknown') return { verdict: 'unknown', reason: 'unknown' }
  const targets: [string | undefined, Light | null][] = [
    ...(row.lamps ?? []).map((l, i): [string | undefined, Light | null] => [roles.lamps[i], l]),
    ...(row.leds ?? []).map((l, i): [string | undefined, Light | null] => [roles.leds[i], l]),
  ]
  for (const [id, expected] of targets) {
    if (!id) return { verdict: 'fail', reason: 'missing' }
    if (expected && !matches(expected, partSim(sim, id).light)) return { verdict: 'fail', reason: explain(sim, id, expected) }
  }
  return { verdict: 'pass' }
}

function firstFailure(results: RowResult[], sims: Sim[]): Report['failure'] {
  const row = results.findIndex((r) => r.verdict !== 'pass')
  if (row >= 0) return { row, reason: results[row].reason ?? 'unknown' }
  const unsafe = sims.findIndex((s) => s.status === 'short' || s.status === 'overload')
  return unsafe >= 0 ? { row: unsafe, reason: sims[unsafe].status === 'short' ? 'short' : 'overload' } : null
}

/**
 * Judges what the circuit does, never what it looks like: every state of the goal is simulated and
 * only the lights and the safety of the parts count. Positions, wire order and views are irrelevant.
 */
export function evaluate(circuit: Circuit, rows: Row[]): Report {
  const natural = naturalRoles(circuit)
  const needed = Math.max(0, ...rows.map((r) => r.switches?.length ?? 0))
  if (natural.switches.length < needed) {
    return {
      passed: false,
      rows: rows.map(() => ({ verdict: 'fail', reason: 'missing' })),
      safe: 'pass',
      failure: { row: 0, reason: 'missing' },
      roles: natural,
    }
  }

  let best: Report | null = null
  let bestScore = -1
  for (const switches of permutations(natural.switches)) {
    for (const lamps of permutations(natural.lamps)) {
      const roles = { switches, lamps, leds: natural.leds }
      const sims = rows.map((row) => simulate(applyRow(circuit, row, roles)))
      const results = sims.map((sim, i) => checkRow(sim, rows[i], roles))
      const safe: Verdict = sims.some((s) => s.status === 'short' || s.status === 'overload')
        ? 'fail'
        : sims.some((s) => s.status === 'unknown') ? 'unknown' : 'pass'
      const score = results.filter((r) => r.verdict === 'pass').length
      if (score <= bestScore) continue
      bestScore = score
      best = {
        passed: score === rows.length && safe === 'pass',
        rows: results,
        safe,
        failure: firstFailure(results, sims),
        roles,
      }
    }
  }
  return best!
}
