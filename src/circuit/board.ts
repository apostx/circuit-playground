import { connect, newPart, updatePart } from './edit'
import { nearestFree, pinPosition } from './geometry'
import { groups } from './groups'
import {
  COLS, colOf, end, endNode, holeAt, holePosition, HOLES, PITCH, pinNode, plugged, ROWS, rowOf, STRIPS, stripOf, type Lead,
} from './holes'
import { looseOnPcb } from './pcb'
import { looseTerminals, partSim, readWire, type Sim } from './simulate'
import { key, RELAY, type Circuit, type Part, type PartType, type Point, type Rotation, type Terminal, type Wire } from './types'

/** Batteries and multimeters stand beside the board, where there is room for two of each. */
const MAX_BESIDE = 2
export const isBeside = (type: PartType) => type === 'battery' || type === 'meter'
export const noRoom = (c: Circuit, type: PartType) => isBeside(type) && c.parts.filter((p) => p.type === type).length >= MAX_BESIDE

/** How far apart the legs start, and how far they can be bent, in holes. Batteries and multimeters have long cables. */
const LEGS: Partial<Record<PartType, { span: number; reach: number }>> = {
  lamp: { span: 3, reach: 7 },
  switch: { span: 3, reach: 6 },
  button: { span: 3, reach: 6 },
  resistor: { span: 4, reach: 7 },
  led: { span: 2, reach: 6 },
  motor: { span: 3, reach: 7 },
  capacitor: { span: 3, reach: 6 },
  meter: { span: 3, reach: Infinity },
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function reaches(type: PartType, [a, b]: number[]): boolean {
  const legs = LEGS[type]
  return a !== b && (!legs || distance(holePosition(a), holePosition(b)) <= legs.reach * PITCH)
}

export const leadHole = (c: Circuit, lead: Lead): number | undefined => {
  if ('part' in lead) return c.parts.find((p) => p.id === lead.part)?.holes?.[lead.pin]
  return c.wires.find((w) => w.id === lead.wire)?.[lead.end].pin
}

/** Whether a lead can go into a hole: one lead per hole, and legs only bend so far. */
export function canPlug(c: Circuit, lead: Lead, hole: number): boolean {
  if (plugged(c).has(hole) && leadHole(c, lead) !== hole) return false
  if ('wire' in lead) return true
  const part = c.parts.find((p) => p.id === lead.part)
  return !!part?.holes && reaches(part.type, part.holes.with(lead.pin, hole))
}

export function plug(c: Circuit, lead: Lead, hole: number): Circuit {
  if (leadHole(c, lead) === hole || !canPlug(c, lead, hole)) return c
  if ('part' in lead) return updatePart(c, lead.part, (p) => ({ ...p, holes: p.holes!.with(lead.pin, hole) }))
  return { ...c, wires: c.wires.map((w) => (w.id === lead.wire ? { ...w, [lead.end]: end(hole) } : w)) }
}

export function nearestHole(p: Point, radius: number, accept: (hole: number) => boolean = () => true): number | null {
  let best: number | null = null
  let bestDistance = radius
  for (let h = 0; h < HOLES; h++) {
    const d = distance(p, holePosition(h))
    if (d < bestDistance && accept(h)) {
      best = h
      bestDistance = d
    }
  }
  return best
}

export function jump(c: Circuit, a: number, b: number): Circuit {
  const used = plugged(c)
  return a === b || used.has(a) || used.has(b) ? c : connect(c, end(a), end(b))
}

/** Every way to put two legs with the given offset into free holes. */
function* seats(c: Circuit, type: PartType, rows: number, cols: number): Generator<number[]> {
  const used = plugged(c)
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const [r, k] = [row + rows, col + cols]
      if (r < 0 || r >= ROWS || k < 0 || k >= COLS) continue
      const holes = [holeAt(row, col), holeAt(r, k)]
      if (!holes.some((h) => used.has(h)) && reaches(type, holes)) yield holes
    }
  }
}

function best(options: Iterable<number[]>, cost: (holes: number[]) => number): number[] | null {
  let result: number[] | null = null
  let lowest = Infinity
  for (const holes of options) {
    const value = cost(holes)
    if (value < lowest) {
      result = holes
      lowest = value
    }
  }
  return result
}

const middle = ([a, b]: number[]): Point => {
  const [p, q] = [holePosition(a), holePosition(b)]
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
}

const without = (c: Circuit, id: string): Circuit => ({ ...c, parts: c.parts.filter((p) => p.id !== id) })

/** Where parts go in the schematic of a board that has no plan of its own. */
const SPOTS: Point[] = [
  { x: 0, y: -140 }, { x: 200, y: 0 }, { x: 0, y: 0 }, { x: 160, y: -140 }, { x: 0, y: 140 }, { x: 200, y: 140 },
]

/** The place of a new part in the schematic: the free one of the same kind in the plan, or the next open spot. */
export function home(c: Circuit, part: Part, plan?: Circuit): { x: number; y: number; rot: Rotation } {
  const planned = plan?.parts.find((p) => p.type === part.type && !c.parts.some((q) => q.x === p.x && q.y === p.y))
  if (planned) return planned
  const wanted = part.type === 'battery' ? { x: -200, y: 0 } : SPOTS.find((s) => !c.parts.some((p) => Math.hypot(p.x - s.x, p.y - s.y) < 120)) ?? { x: 0, y: 0 }
  return nearestFree({ ...part, ...wanted }, c.parts)
}

/** Adds a part near a point, or without one at a place where it does not touch anything yet. With a plan, it is the next part of the plan. */
export function addToBoard(c: Circuit, type: PartType, at?: Point, plan?: Circuit): Circuit {
  if (noRoom(c, type)) return c
  const part = plan?.parts.find((p) => p.type === type && !c.parts.some((q) => q.id === p.id)) ?? newPart(c, type)
  const used = plugged(c)
  let holes: number[] | null
  if (type === 'battery') {
    const free = (row: number) => Array.from({ length: COLS }, (_, col) => holeAt(row, col)).find((h) => !used.has(h))
    const pair = [free(0), free(1)]
    holes = pair.every((h) => h !== undefined) ? (pair as number[]) : null
  } else {
    const busy = new Set([...used.keys()].map(stripOf))
    const target = at ?? { x: 0, y: -30 }
    const bodies = c.parts.filter((p) => !isBeside(p.type)).map((p) => middle(p.holes!))
    holes = best(seats(c, type, 0, LEGS[type]!.span), (option) => {
      const crowded = at ? 0 : option.filter((h) => busy.has(stripOf(h)) || rowOf(h) < 2).length
      // A body must not hide other bodies, and a probe must not end up under one, where nobody can grab it.
      const covered = type === 'meter' ? (option.some((h) => bodies.some((p) => distance(p, holePosition(h)) < 45)) ? 0.5 : 0)
        : !at && bodies.some((p) => distance(p, middle(option)) < 75) ? 2 : 0
      return (crowded + covered) * 1000 + distance(middle(option), target)
    })
  }
  if (!holes) return c
  const { x, y, rot } = home(c, part, plan)
  return { ...c, parts: [...c.parts, { ...part, x, y, rot, holes }] }
}

/** Moves a part with both legs, keeping their distance. What stands beside the board stays there. */
export function moveOnBoard(c: Circuit, id: string, dx: number, dy: number): Circuit {
  const part = c.parts.find((p) => p.id === id)
  if (!part?.holes || isBeside(part.type)) return c
  const [a, b] = part.holes
  const from = holePosition(a)
  const holes = best(seats(without(c, id), part.type, rowOf(b) - rowOf(a), colOf(b) - colOf(a)), ([h]) =>
    distance(holePosition(h), { x: from.x + dx, y: from.y + dy }))
  return holes && holes[0] !== a ? updatePart(c, id, (p) => ({ ...p, holes })) : c
}

/** A quarter turn, to the nearest place with room for it. */
export function turnOnBoard(c: Circuit, id: string): Circuit {
  const part = c.parts.find((p) => p.id === id)
  if (!part?.holes || isBeside(part.type)) return c
  const centre = middle(part.holes)
  const [a, b] = part.holes
  let [rows, cols] = [rowOf(b) - rowOf(a), colOf(b) - colOf(a)]
  for (let turn = 0; turn < 3; turn++) {
    ;[rows, cols] = [cols, -rows]
    const holes = best(seats(without(c, id), part.type, rows, cols), (option) => distance(middle(option), centre))
    if (holes) return updatePart(c, id, (p) => ({ ...p, holes }))
  }
  return c
}

/** Parts whose legs share a strip: the metal connects them, so no current needs to go through the part. */
export const selfShorted = (c: Circuit): string[] =>
  c.parts.filter((p) => p.holes && stripOf(p.holes[0]) === stripOf(p.holes[1])).map((p) => p.id)

/** Holes of legs that touch nothing else. */
export function looseHoles(c: Circuit): number[] {
  const count = new Map<string, number>()
  for (const h of plugged(c).keys()) count.set(stripOf(h), (count.get(stripOf(h)) ?? 0) + 1)
  return c.parts.flatMap((p) => p.holes ?? []).filter((h) => count.get(stripOf(h)) === 1)
}

/** Parts with an end that touches nothing else, on the table or on a board. */
export function looseParts(c: Circuit): string[] {
  if (!c.board) return [...new Set((c.pcb ? looseOnPcb(c) : looseTerminals(c)).map((t) => t.part))]
  const loose = new Set(looseHoles(c))
  return c.parts.filter((p) => p.holes!.some((h) => loose.has(h))).map((p) => p.id)
}

export interface Segment {
  from: number
  to: number
  /** From `from` to `to`, in amperes. */
  current: number
}

/** The current inside the metal strips, between one plugged hole and the next. */
export function stripCurrents(c: Circuit, sim: Sim): Segment[] {
  const inflow = new Map<number, number>()
  for (const p of c.parts) {
    if (!p.holes) continue
    const { current } = partSim(sim, p.id)
    inflow.set(p.holes[0], -current)
    inflow.set(p.holes[1], current)
  }
  for (const w of c.wires) {
    const { current = 0 } = sim.wires[w.id] ?? {}
    inflow.set(w.a.pin, -current)
    inflow.set(w.b.pin, current)
  }
  const segments: Segment[] = []
  for (const holes of STRIPS.values()) {
    const used = holes.filter((h) => inflow.has(h))
    let current = 0
    for (let i = 0; i + 1 < used.length; i++) {
      current += inflow.get(used[i])!
      segments.push({ from: used[i], to: used[i + 1], current })
    }
  }
  return segments
}

/**
 * The same circuit as a schematic. Parts keep their own place in the drawing, and every group of joined
 * strips or copper lines becomes the shortest set of lines between its pins. A misplaced leg shows up as a wrong line.
 * A broken wire is drawn like a good one, just as it looks on the board.
 */
export function schematicOf(c: Circuit): Circuit {
  const { find, join } = groups<string>()
  for (const w of c.wires) join(endNode(w.a), endNode(w.b))

  const parts = c.parts.map(({ holes: _, pads: __, tips: ___, ...p }): Part => p)
  const nets = new Map<string, { t: Terminal; at: Point }[]>()
  c.parts.forEach((p, i) => {
    for (const pin of (p.holes ?? p.pads ?? p.tips ?? []).keys()) {
      const net = find(pinNode(p, pin))
      nets.set(net, [...(nets.get(net) ?? []), { t: { part: p.id, pin }, at: pinPosition(parts[i], pin) }])
    }
  })

  const wires: Wire[] = []
  for (const [first, ...rest] of nets.values()) {
    const joined = [first]
    while (rest.length > 0) {
      let pick = { from: joined[0], index: 0, length: Infinity }
      for (const from of joined) {
        rest.forEach((to, index) => {
          const length = Math.abs(from.at.x - to.at.x) + Math.abs(from.at.y - to.at.y)
          if (length < pick.length) pick = { from, index, length }
        })
      }
      const [to] = rest.splice(pick.index, 1)
      joined.push(to)
      const [a, b] = [pick.from.t, to.t]
      wires.push({ id: `${a.part}.${a.pin}-${b.part}.${b.pin}`, a, b, color: wires.length % 5 })
    }
  }
  return { parts, wires }
}

/** Adds the currents of its wires to such a schematic: whatever enters the pins on one side of a wire crosses it. */
export function schematicSim(drawn: Circuit, sim: Sim): Sim {
  const inflow = new Map<string, number>()
  for (const p of drawn.parts) {
    const { current, contact, pulled } = partSim(sim, p.id)
    inflow.set(`${p.id}.0`, -current)
    inflow.set(`${p.id}.1`, current)
    if (p.type !== 'relay') continue
    inflow.set(`${p.id}.${RELAY.lever}`, -contact)
    inflow.set(`${p.id}.${pulled ? RELAY.pulled : RELAY.resting}`, contact)
  }
  const wires: Sim['wires'] = {}
  const left = drawn.wires.map((w) => ({ id: w.id, a: key(w.a), b: key(w.b) }))
  const isEnd = (pin: string) => left.filter((w) => w.a === pin || w.b === pin).length === 1
  // Joined pins form trees without loops, so there is always a wire that leads to an end.
  while (left.length > 0) {
    const [w] = left.splice(left.findIndex((x) => isEnd(x.a) || isEnd(x.b)), 1)
    const forward = !left.some((x) => x.a === w.a || x.b === w.a)
    const [leaf, rest] = forward ? [w.a, w.b] : [w.b, w.a]
    const amount = inflow.get(leaf) ?? 0
    wires[w.id] = readWire(forward ? amount : -amount)
    inflow.set(rest, (inflow.get(rest) ?? 0) + amount)
  }
  return { ...sim, wires }
}
