import { schematicOf } from '../circuit/board'
import { designFor } from '../circuit/design'
import { etch, netsOf } from '../circuit/pcb'
import type { Sim } from '../circuit/simulate'
import type { Circuit, Part, PartType } from '../circuit/types'
import { boardFor } from './boarding'
import type { Level } from './levels'

/** Somebody's own circuit as a task: the same circuit has to be built on a breadboard or on a circuit board. */

/** The schematic with everything that belongs on the board: nothing that measures, lies around, or is broken. */
export function planFor(circuit: Circuit): Circuit {
  const drawn = circuit.board || circuit.pcb ? schematicOf(circuit) : circuit
  const measuring = new Set(drawn.parts.filter((p) => p.type === 'meter').map((p) => p.id))
  const wires = drawn.wires.filter((w) => !measuring.has(w.a.part) && !measuring.has(w.b.part)).map(({ fault: _, ...w }) => w)
  const used = new Set(wires.flatMap((w) => [w.a.part, w.b.part]))
  return { parts: drawn.parts.filter((p) => used.has(p.id)).map(({ fault: _, out: __, ...p }): Part => p), wires }
}

/** The two kinds of boards that a circuit can move to. */
export type Kind = 'plug' | 'pcb'

/** What keeps a circuit from moving to a board. */
export type Obstacle = 'loose' | 'noBattery' | 'batteries' | 'plugBatteries' | 'relay' | 'hot' | 'tooBig'

const layOut = (plan: Circuit, kind: Kind) => (kind === 'pcb' ? designFor(plan) : boardFor(plan))

export function obstacleFor(circuit: Circuit, sim: Sim, kind: Kind): Obstacle | null {
  const plan = planFor(circuit)
  const count = (type: PartType) => plan.parts.filter((p) => p.type === type).length
  if (plan.parts.length <= count('battery')) return 'loose'
  if (count('battery') === 0) return 'noBattery'
  if (kind === 'pcb' && count('battery') > 1) return 'batteries'
  if (kind === 'plug' && count('battery') > 2) return 'plugBatteries'
  if (kind === 'plug' && count('relay') > 0) return 'relay'
  if (sim.status === 'short' || Object.values(sim.parts).some((p) => p.over)) return 'hot'
  return layOut(plan, kind) ? null : 'tooBig'
}

/** The same for the same circuit, however it is drawn and wherever its switches stand. */
export function nameOf(plan: Circuit): string {
  const nets = new Map<number, string[]>()
  for (const [pin, net] of netsOf(plan)) nets.set(net, [...(nets.get(net) ?? []), pin])
  const parts = plan.parts.map(({ id, type, ohms, uf, tint }) => [id, type, ohms, uf, tint].join()).sort()
  const text = [...parts, ...[...nets.values()].map((pins) => pins.sort().join()).sort()].join(' ')
  let hash = 5381
  for (const letter of text) hash = (Math.imul(hash, 33) ^ letter.charCodeAt(0)) >>> 0
  return hash.toString(36)
}

export function ownLevel(circuit: Circuit, kind: Kind): Level | null {
  const plan = planFor(circuit)
  const batteries = plan.parts.filter((p) => p.type === 'battery').length
  const design = plan.parts.length > batteries && batteries > 0 && (kind === 'plug' || batteries === 1) ? layOut(plan, kind) : null
  if (!design) return null
  const stock: Level['stock'] = {}
  for (const { type } of plan.parts) stock[type] = (stock[type] ?? 0) + 1
  const shared = { stock, rows: [], plan, designs: [design], hint: { kind: 'tray' } as const }
  // The batteries stay where they are, outside the board.
  const ready = design.parts.filter((p) => p.type === 'battery')
  return kind === 'pcb' ? {
    id: `own-${nameOf(plan)}`, title: 'Your board', task: 'Build your own circuit on this board.', learned: 'The plan on paper shows how to make a real one.',
    start: etch(ready, { ...design.pcb!, copper: [] }), introduces: 'pcb', ...shared,
  } : {
    id: `plug-${nameOf(plan)}`, title: 'Your breadboard', task: 'Build your own circuit on the breadboard.', learned: 'The plan on paper shows which leg goes into which hole.',
    start: { parts: ready, wires: [], board: true }, introduces: 'board', ...shared,
  }
}
