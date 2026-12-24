import { BATTERY_VOLTS, LAMP_OHMS, solve } from './solver'
import type { Circuit, Part, Terminal } from './types'

/** `blocked`: the loop may be complete, but an LED facing the wrong way stops the current. */
export type Status = 'empty' | 'open' | 'blocked' | 'closed' | 'short' | 'overload' | 'unknown'

export interface PartSim {
  current: number
  volts: number
  /** Light output relative to one lamp on one fresh battery. */
  light: number
  /** Too much current for this part: a smoking LED or lamp, or a shorted battery. */
  over: boolean
  /** LED facing the wrong way while a voltage pushes against it. */
  reversed: boolean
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
const SHORT_AMPS = 5
const LED_FULL_AMPS = 0.02
const LED_MAX_AMPS = 0.04
const LAMP_FULL_WATTS = BATTERY_VOLTS ** 2 / LAMP_OHMS
const LAMP_MAX_LIGHT = 6

const DARK_PART: PartSim = { current: 0, volts: 0, light: 0, over: false, reversed: false }

export const partSim = (sim: Sim, id: string): PartSim => sim.parts[id] ?? DARK_PART

function readPart(part: Part, current: number, volts: number): PartSim {
  const amps = Math.abs(current)
  if (part.type === 'lamp') {
    const light = (amps * amps * LAMP_OHMS) / LAMP_FULL_WATTS
    const over = light > LAMP_MAX_LIGHT
    return { current, volts, light: over ? 0 : light, over, reversed: false }
  }
  if (part.type === 'led') {
    const over = amps > LED_MAX_AMPS
    return { current, volts, light: over ? 0 : Math.max(0, current) / LED_FULL_AMPS, over, reversed: volts < -0.5 }
  }
  return { current, volts, light: 0, over: part.type === 'battery' && amps > SHORT_AMPS, reversed: false }
}

export function simulate(circuit: Circuit): Sim {
  const solution = solve(circuit)
  const sim: Sim = { status: 'open', parts: {}, wires: {} }
  if (!solution.ok) return { ...sim, status: 'unknown' }

  for (const p of circuit.parts) {
    const { current, volts } = solution.parts[p.id]
    sim.parts[p.id] = readPart(p, current, volts)
  }
  for (const w of circuit.wires) {
    const current = solution.wires[w.id] ?? 0
    sim.wires[w.id] = { current, hot: Math.abs(current) > SHORT_AMPS / 2 }
  }

  const batteries = circuit.parts.filter((p) => p.type === 'battery')
  if (batteries.length === 0) sim.status = 'empty'
  else if (batteries.some((b) => sim.parts[b.id].over)) sim.status = 'short'
  else if (circuit.parts.some((p) => sim.parts[p.id].over)) sim.status = 'overload'
  else if (batteries.some((b) => Math.abs(sim.parts[b.id].current) > FLOW_MIN)) sim.status = 'closed'
  else if (circuit.parts.some((p) => sim.parts[p.id].reversed)) sim.status = 'blocked'
  return sim
}

/** Pins with no wire attached: the places to look when the loop is broken. */
export function looseTerminals(circuit: Circuit): Terminal[] {
  const used = new Set(circuit.wires.flatMap((w) => [`${w.a.part}.${w.a.pin}`, `${w.b.part}.${w.b.pin}`]))
  return circuit.parts
    .flatMap((p): Terminal[] => [{ part: p.id, pin: 0 }, { part: p.id, pin: 1 }])
    .filter((t) => !used.has(`${t.part}.${t.pin}`))
}
