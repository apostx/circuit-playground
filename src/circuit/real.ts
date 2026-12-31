import { partSim, simulate } from './simulate'
import type { Circuit, PartType } from './types'

/**
 * What the simulation does not show, but a real circuit needs:
 * `spike`: a coil that a transistor or a chip switches off hits back with a high voltage.
 * `weakTilt`: a small ball only carries a small current.
 * `hotResistor`: an ordinary resistor gets too hot from a quarter of a watt on.
 */
export type Caution = 'spike' | 'weakTilt' | 'hotResistor'

const ORDINARY_WATTS = 0.25

/** With everything switched on, resistors get as warm as they can. */
const busy = (c: Circuit): Circuit => ({ ...c, parts: c.parts.map((p) => (p.type === 'switch' || p.type === 'button' ? { ...p, closed: true } : p)) })

export function cautionsFor(c: Circuit): Caution[] {
  const has = (...types: PartType[]) => c.parts.some((p) => types.includes(p.type))
  const sims = [simulate(c), simulate(busy(c))]
  const hot = c.parts.some((p) => p.type === 'resistor' && sims.some((sim) => Math.abs(partSim(sim, p.id).current * partSim(sim, p.id).volts) > ORDINARY_WATTS))
  return [
    ...(has('motor', 'relay') && has('transistor', 'timer') ? (['spike'] as const) : []),
    ...(has('tilt') && has('lamp', 'motor', 'relay') ? (['weakTilt'] as const) : []),
    ...(hot ? (['hotResistor'] as const) : []),
  ]
}
