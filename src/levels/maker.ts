import { schematicOf } from '../circuit/board'
import { designFor } from '../circuit/design'
import { etch, netsOf } from '../circuit/pcb'
import type { Sim } from '../circuit/simulate'
import type { Circuit, Part } from '../circuit/types'
import type { Level } from './levels'

/** Somebody's own circuit as a task: the same circuit has to be built on a circuit board. */

/** The schematic with everything that belongs on the board: nothing that measures, lies around, or is broken. */
export function planFor(circuit: Circuit): Circuit {
  const drawn = circuit.board || circuit.pcb ? schematicOf(circuit) : circuit
  const measuring = new Set(drawn.parts.filter((p) => p.type === 'meter').map((p) => p.id))
  const wires = drawn.wires.filter((w) => !measuring.has(w.a.part) && !measuring.has(w.b.part)).map(({ fault: _, ...w }) => w)
  const used = new Set(wires.flatMap((w) => [w.a.part, w.b.part]))
  return { parts: drawn.parts.filter((p) => used.has(p.id)).map(({ fault: _, out: __, ...p }): Part => p), wires }
}

/** What keeps a circuit from becoming a circuit board. */
export type Obstacle = 'loose' | 'noBattery' | 'batteries' | 'hot' | 'tooBig'

export function obstacleFor(circuit: Circuit, sim: Sim): Obstacle | null {
  const plan = planFor(circuit)
  const batteries = plan.parts.filter((p) => p.type === 'battery').length
  if (plan.parts.length < 2) return 'loose'
  if (batteries !== 1) return batteries ? 'batteries' : 'noBattery'
  if (sim.status === 'short' || Object.values(sim.parts).some((p) => p.over)) return 'hot'
  return designFor(plan) ? null : 'tooBig'
}

/** The same for the same circuit, however it is drawn and wherever its switches stand. */
export function nameOf(plan: Circuit): string {
  const nets = new Map<number, string[]>()
  for (const [pin, net] of netsOf(plan)) nets.set(net, [...(nets.get(net) ?? []), pin])
  const parts = plan.parts.map(({ id, type, ohms, uf, tint }) => [id, type, ohms, uf, tint].join()).sort()
  const text = [...parts, ...[...nets.values()].map((pins) => pins.sort().join()).sort()].join(' ')
  let hash = 5381
  for (const letter of text) hash = (Math.imul(hash, 33) ^ letter.charCodeAt(0)) >>> 0
  return `own-${hash.toString(36)}`
}

export function ownLevel(circuit: Circuit): Level | null {
  const plan = planFor(circuit)
  const design = plan.parts.length > 1 && plan.parts.filter((p) => p.type === 'battery').length === 1 ? designFor(plan) : null
  if (!design) return null
  const stock: Level['stock'] = {}
  for (const { type } of plan.parts) stock[type] = (stock[type] ?? 0) + 1
  return {
    id: nameOf(plan), title: 'Your board', task: 'Build your own circuit on this board.', learned: 'The plan on paper shows how to make a real one.',
    // The battery stays where it is, above the board.
    start: etch(design.parts.filter((p) => p.type === 'battery'), { ...design.pcb!, copper: [] }),
    stock, rows: [], plan, designs: [design], introduces: 'pcb', hint: { kind: 'tray' },
  }
}
