import { connect, newPart, updatePart } from './edit'
import { nearestFree, pinPosition, shapeOf } from './geometry'
import { groups } from './groups'
import {
  COLS, covered, end, endNode, fitsStiff, holeAt, holePosition, HOLES, holesUnder, isStiff, offsetsOf, PITCH, pinNode, plugged, ROWS, rowOf, stiffOffsets, STRIPS, stripOf, type Lead, type Offset,
} from './holes'
import { looseOnPcb } from './pcb'
import { intake, looseTerminals, needed, partSim, readWire, type Sim } from './simulate'
import { facingOf } from './tilt'
import { key, POTENTIOMETER, type Circuit, type Part, type PartType, type Point, type Rotation, type Terminal, type Wire } from './types'

/** Batteries and multimeters stand beside the board, where there is room for two of each. */
const MAX_BESIDE = 2
export const isBeside = (type: PartType) => type === 'battery' || type === 'meter'
export const noRoom = (c: Circuit, type: PartType) => isBeside(type) && c.parts.filter((p) => p.type === type).length >= MAX_BESIDE

/** How far apart the first and the last leg start, and how far legs can be bent, in holes. Batteries and multimeters have long cables. */
const LEGS: Partial<Record<PartType, { span: number; reach: number }>> = {
  lamp: { span: 3, reach: 7 },
  switch: { span: 3, reach: 6 },
  button: { span: 3, reach: 6 },
  tilt: { span: 3, reach: 6 },
  resistor: { span: 4, reach: 7 },
  potentiometer: { span: 4, reach: 5 },
  sensor: { span: 3, reach: 6 },
  thermistor: { span: 3, reach: 6 },
  diode: { span: 4, reach: 6 },
  led: { span: 2, reach: 6 },
  buzzer: { span: 3, reach: 6 },
  speaker: { span: 3, reach: 6 },
  motor: { span: 3, reach: 7 },
  solar: { span: 3, reach: 7 },
  capacitor: { span: 3, reach: 6 },
  transistor: { span: 2, reach: 4 },
  meter: { span: 3, reach: Infinity },
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function reaches(type: PartType, holes: number[]): boolean {
  if (isStiff(type)) return fitsStiff(type, holes)
  const reach = (LEGS[type]?.reach ?? Infinity) * PITCH
  return holes.every((a, i) => holes.slice(i + 1).every((b) => a !== b && distance(holePosition(a), holePosition(b)) <= reach))
}

const offsetsFor = (type: PartType): Offset[] => {
  if (isStiff(type)) return stiffOffsets(type)
  const { span } = LEGS[type]!
  return shapeOf(type).pins.length === 3 ? [[0, span / 2], [0, span]] : [[0, span]]
}

/** All places where a chip or a number display fits, either way round. */
export const stiffSeats = (type: PartType): number[][] =>
  [1, -1].flatMap((side) => [...seats({ parts: [], wires: [], board: true }, type, stiffOffsets(type).map(([rows, cols]): Offset => [side * rows, side * cols]))])

export const leadHole = (c: Circuit, lead: Lead): number | undefined => {
  if ('part' in lead) return c.parts.find((p) => p.id === lead.part)?.holes?.[lead.pin]
  return c.wires.find((w) => w.id === lead.wire)?.[lead.end].pin
}

/** Whether a lead can go into a hole: one lead per hole, and legs only bend so far. */
export function canPlug(c: Circuit, lead: Lead, hole: number): boolean {
  if ((plugged(c).has(hole) && leadHole(c, lead) !== hole) || covered(c).has(hole)) return false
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
  const used = new Set([...plugged(c).keys(), ...covered(c)])
  return a === b || used.has(a) || used.has(b) ? c : connect(c, end(a), end(b))
}

/** Every way to put legs with the given offsets into free holes. */
function* seats(c: Circuit, type: PartType, offsets: Offset[]): Generator<number[]> {
  const used = plugged(c)
  const taken = new Set([...used.keys(), ...covered(c)])
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const legs = [[row, col], ...offsets.map(([rows, cols]) => [row + rows, col + cols])]
      if (!legs.every(([r, k]) => r >= 0 && r < ROWS && k >= 0 && k < COLS)) continue
      const holes = legs.map(([r, k]) => holeAt(r, k))
      if (!holes.some((h) => taken.has(h)) && reaches(type, holes) && !holesUnder(type, holes).some((h) => used.has(h))) yield holes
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

export const middle = (holes: number[]): Point => {
  const spots = holes.map(holePosition)
  return { x: spots.reduce((sum, p) => sum + p.x, 0) / holes.length, y: spots.reduce((sum, p) => sum + p.y, 0) / holes.length }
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

/** Adds a part near a point, or without one at a place where it does not touch anything yet. With a plan, it is the next part of the plan. A hint can name the holes for it. */
export function addToBoard(c: Circuit, type: PartType, at?: Point, plan?: Circuit, wanted?: number[]): Circuit {
  if (noRoom(c, type)) return c
  const part = plan?.parts.find((p) => p.type === type && !c.parts.some((q) => q.id === p.id)) ?? newPart(c, type)
  const used = plugged(c)
  let holes: number[] | null
  const under = covered(c)
  if (wanted && !wanted.some((h) => used.has(h) || under.has(h)) && !holesUnder(type, wanted).some((h) => used.has(h))) holes = wanted
  else if (type === 'battery') {
    const free = (row: number) => Array.from({ length: COLS }, (_, col) => holeAt(row, col)).find((h) => !used.has(h))
    const pair = [free(0), free(1)]
    holes = pair.every((h) => h !== undefined) ? (pair as number[]) : null
  } else {
    const busy = new Set([...used.keys()].map(stripOf))
    const target = at ?? { x: 0, y: -30 }
    const bodies = c.parts.filter((p) => !isBeside(p.type)).map((p) => middle(p.holes!))
    holes = best(seats(c, type, offsetsFor(type)), (option) => {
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

/** Moves a part with all its legs, keeping their distance. What stands beside the board stays there. */
export function moveOnBoard(c: Circuit, id: string, dx: number, dy: number): Circuit {
  const part = c.parts.find((p) => p.id === id)
  if (!part?.holes || isBeside(part.type)) return c
  const [a] = part.holes
  const from = holePosition(a)
  const holes = best(seats(without(c, id), part.type, offsetsOf(part.holes)), ([h]) =>
    distance(holePosition(h), { x: from.x + dx, y: from.y + dy }))
  return holes && holes[0] !== a ? updatePart(c, id, (p) => ({ ...p, holes })) : c
}

/** A quarter turn, to the nearest place with room for it. Three legs below each other would share one strip, so parts with more than two make a half turn. */
export function turnOnBoard(c: Circuit, id: string): Circuit {
  const part = c.parts.find((p) => p.id === id)
  if (!part?.holes || isBeside(part.type)) return c
  const centre = middle(part.holes)
  let offsets = offsetsOf(part.holes)
  for (let turn = 0; turn < 3; turn++) {
    offsets = offsets.map(([rows, cols]) => (offsets.length > 1 ? [-rows, -cols] : [cols, -rows]))
    const holes = best(seats(without(c, id), part.type, offsets), (option) => distance(middle(option), centre))
    if (holes) return updatePart(c, id, (p) => ({ ...p, holes }))
  }
  return c
}

/** Parts whose legs share a strip: the metal connects them, so no current needs to go through the part. The middle leg of a potentiometer may be connected to one of the ends. */
export const selfShorted = (c: Circuit): string[] =>
  c.parts.filter((p) => {
    const legs = p.type === 'potentiometer' ? p.holes?.toSpliced(POTENTIOMETER.contact, 1) : p.holes
    return legs && new Set(legs.map(stripOf)).size < legs.length
  }).map((p) => p.id)

/** Holes of legs that touch nothing else. */
export function looseHoles(c: Circuit): number[] {
  const count = new Map<string, number>()
  for (const h of plugged(c).keys()) count.set(stripOf(h), (count.get(stripOf(h)) ?? 0) + 1)
  const loose = c.parts.flatMap((p) => (p.holes ?? []).flatMap((h, pin) => (count.get(stripOf(h)) === 1 ? [{ part: p.id, pin }] : [])))
  return needed(c, loose).map((lead) => leadHole(c, lead)!)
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
    const taken = intake(p, partSim(sim, p.id))
    p.holes?.forEach((h, pin) => inflow.set(h, -taken[pin]))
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

/** The shortest set of wires that joins the pins of every net. */
export function shortestWires(nets: Iterable<{ t: Terminal; at: Point }[]>): Wire[] {
  const wires: Wire[] = []
  for (const [first, ...rest] of nets) {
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
  return wires
}

/**
 * The same circuit as a schematic. Parts keep their own place in the drawing, and every group of joined
 * strips or copper lines becomes the shortest set of lines between its pins. A misplaced leg shows up as a wrong line.
 * A broken wire is drawn like a good one, just as it looks on the board.
 */
export function schematicOf(c: Circuit): Circuit {
  const { find, join } = groups<string>()
  for (const w of c.wires) join(endNode(w.a), endNode(w.b))

  // How a tilt switch lies on the board decides what it does, so the drawing shows it the same way.
  const parts = c.parts.map((part): Part => {
    const { holes: _, pads: __, tips: ___, ...p } = part
    return p.type === 'tilt' ? { ...p, rot: facingOf(c, part) } : p
  })
  const nets = new Map<string, { t: Terminal; at: Point }[]>()
  c.parts.forEach((p, i) => {
    for (const pin of (p.holes ?? p.pads ?? p.tips ?? []).keys()) {
      const net = find(pinNode(p, pin))
      nets.set(net, [...(nets.get(net) ?? []), { t: { part: p.id, pin }, at: pinPosition(parts[i], pin) }])
    }
  })

  return { parts, wires: shortestWires(nets.values()) }
}

/** Adds the currents of its wires to such a schematic: whatever enters the pins on one side of a wire crosses it. */
export function schematicSim(drawn: Circuit, sim: Sim): Sim {
  const inflow = new Map<string, number>()
  for (const p of drawn.parts) intake(p, partSim(sim, p.id)).forEach((taken, pin) => inflow.set(`${p.id}.${pin}`, -taken))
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
