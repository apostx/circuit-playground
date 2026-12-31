import { home } from './board'
import { newPart, spare, updatePart } from './edit'
import { groups } from './groups'
import { COPPER } from './holes'
import { needed } from './simulate'
import { key, type Circuit, type Part, type PartType, type Pcb, type Point, type Rotation, type Terminal, type Wire } from './types'

/**
 * A printed circuit board. Pads and copper sit on a grid that is wide enough to keep neighbouring lines apart,
 * so two lines either touch or they do not. Lines run along the grid; the slanted corners are only drawn.
 */
export const PITCH = 20
export const MAX_POINTS = 400
/** Enough for every connection of the largest level. */
export const NET_COLORS = 6
const MIN_SIZE = 4

/** 0 is the top side with the parts, 1 the bottom side. The metal in every pad connects both. */
export type Side = 0 | 1

export const pointsOf = (b: Pcb) => b.cols * b.rows
export const pointAt = (b: Pcb, col: number, row: number) => row * b.cols + col
const colOf = (b: Pcb, point: number) => point % b.cols
const rowOf = (b: Pcb, point: number) => Math.floor(point / b.cols)
export const inside = (b: Pcb, col: number, row: number) => col >= 0 && row >= 0 && col < b.cols && row < b.rows

export const positionOf = (b: Pcb, point: number): Point => ({
  x: (colOf(b, point) - (b.cols - 1) / 2) * PITCH,
  y: (rowOf(b, point) - (b.rows - 1) / 2) * PITCH,
})

/** The grid point closest to a place, also for places beside the board. */
export function nearestPoint(b: Pcb, p: Point): number {
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)))
  return pointAt(b, clamp(p.x / PITCH + (b.cols - 1) / 2, b.cols - 1), clamp(p.y / PITCH + (b.rows - 1) / 2, b.rows - 1))
}

export function neighbour(b: Pcb, point: number, dx: number, dy: number): number | null {
  const [col, row] = [colOf(b, point) + dx, rowOf(b, point) + dy]
  return inside(b, col, row) ? pointAt(b, col, row) : null
}

// A piece of copper joins two neighbouring points. One number holds its side, its first point and its direction.
const pieceOf = (b: Pcb, side: Side, p: number, q: number) => side * 2 * pointsOf(b) + Math.min(p, q) * 2 + (Math.abs(p - q) === 1 ? 0 : 1)

function endsOf(b: Pcb, piece: number): { side: Side; p: number; q: number } {
  const side = piece >= 2 * pointsOf(b) ? 1 : 0
  const rest = piece - side * 2 * pointsOf(b)
  const p = rest >> 1
  return { side, p, q: p + (rest & 1 ? b.cols : 1) }
}

export function isPcb(value: unknown): value is Pcb {
  const b = value as Partial<Pcb> | null
  const size = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= MIN_SIZE
  if (typeof b !== 'object' || b === null || !size(b.cols) || !size(b.rows) || b.cols * b.rows > MAX_POINTS) return false
  if ((b.sides !== 1 && b.sides !== 2) || !Array.isArray(b.copper) || new Set(b.copper).size !== b.copper.length) return false
  const { cols, rows, sides, copper, cracks = [] } = b
  if (!Array.isArray(cracks) || !cracks.every((piece) => copper.includes(piece))) return false
  return b.copper.every((piece) => {
    if (!Number.isInteger(piece) || piece < 0 || piece >= sides * 2 * cols * rows) return false
    const { p } = endsOf(b as Pcb, piece)
    return piece & 1 ? p + cols < cols * rows : p % cols < cols - 1
  })
}

/** Copper from one pad, crossing or loose end to the next: the line one can point at and cut. */
export interface Run {
  id: string
  side: Side
  points: number[]
  pieces: number[]
}

const padsOf = (c: Circuit) => new Set(c.parts.flatMap((p) => p.pads ?? []))

const cache = new WeakMap<Circuit, Run[]>()

export function runsOf(c: Circuit): Run[] {
  const known = cache.get(c)
  if (known) return known
  const b = c.pcb!
  const pads = padsOf(c)
  const runs: Run[] = []
  for (const side of [0, 1] as const) {
    const at = new Map<number, number[]>()
    for (const piece of b.copper) {
      const e = endsOf(b, piece)
      if (e.side !== side) continue
      for (const p of [e.p, e.q]) at.set(p, [...(at.get(p) ?? []), piece])
    }
    const used = new Set<number>()
    const stops = (p: number) => pads.has(p) || at.get(p)!.length !== 2
    const walk = (start: number, first: number) => {
      const points = [start]
      const pieces: number[] = []
      for (let piece: number | undefined = first; piece !== undefined; ) {
        used.add(piece)
        pieces.push(piece)
        const e = endsOf(b, piece)
        const here: number = e.p === points[points.length - 1] ? e.q : e.p
        points.push(here)
        piece = stops(here) ? undefined : at.get(here)!.find((x) => !used.has(x))
      }
      runs.push({ id: `t${Math.min(...pieces)}`, side, points, pieces })
    }
    for (const [p, pieces] of at) if (stops(p)) for (const piece of pieces) if (!used.has(piece)) walk(p, piece)
    // What is left are closed rings that touch nothing.
    for (const [p, pieces] of at) for (const piece of pieces) if (!used.has(piece)) walk(p, piece)
  }
  cache.set(c, runs)
  return runs
}

/** Name of the electrical node at a point: the two sides only meet in a pad. */
const nodeAt = (b: Pcb, pads: Set<number>, side: Side, point: number) => (side === 0 || pads.has(point) ? point : pointsOf(b) + point)

/** The wires of a board follow from its copper, so everything that understands wires understands boards. */
export function etch(parts: Part[], pcb: Pcb): Circuit {
  const c: Circuit = { parts, wires: [], pcb }
  const pads = padsOf(c)
  const runs = runsOf(c)
  const end = (run: Run, point: number) => ({ part: COPPER, pin: nodeAt(pcb, pads, run.side, point) })
  const wires = runs.map((r): Wire => ({
    id: r.id, a: end(r, r.points[0]), b: end(r, r.points[r.points.length - 1]), color: 0,
    ...(pcb.cracks?.some((piece) => r.pieces.includes(piece)) && { fault: true }),
  }))
  const etched = { ...c, wires }
  cache.set(etched, runs)
  return etched
}

/** Cracks go away with their copper. */
function withCopper({ cracks, ...b }: Pcb, copper: number[], healed: number[] = []): Pcb {
  const left = cracks?.filter((piece) => copper.includes(piece) && !healed.includes(piece)) ?? []
  return { ...b, copper, ...(left.length > 0 && { cracks: left }) }
}

const piecesOf = (b: Pcb, side: Side, path: number[]) => path.slice(1).map((p, i) => pieceOf(b, side, path[i], p))

/** Adds a line along neighbouring points. Drawing over a crack repairs it. */
export function draw(c: Circuit, side: Side, path: number[]): Circuit {
  const b = c.pcb!
  const pieces = piecesOf(b, side, path)
  const copper = [...new Set([...b.copper, ...pieces])]
  if (copper.length === b.copper.length && !b.cracks?.some((piece) => pieces.includes(piece))) return c
  return etch(c.parts, withCopper(b, copper, pieces))
}

/** Breaks the copper along neighbouring points without leaving a trace. */
export const crack = (c: Circuit, side: Side, path: number[]): Circuit => etch(c.parts, { ...c.pcb!, cracks: piecesOf(c.pcb!, side, path) })

export function cut(c: Circuit, runId: string): Circuit {
  const run = runsOf(c).find((r) => r.id === runId)
  return run ? etch(c.parts, withCopper(c.pcb!, c.pcb!.copper.filter((piece) => !run.pieces.includes(piece)))) : c
}

/** The line that has a point, but not as its end. */
export const runThrough = (c: Circuit, side: Side, point: number) => runsOf(c).find((r) => r.side === side && r.points.includes(point))

/** Whether there is a pad or copper at a point, seen from one side. */
export function hasMetal(c: Circuit, side: Side, point: number): boolean {
  return padsOf(c).has(point) || !!runThrough(c, side, point)
}

const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]]
const TURN = 0.1
const AGAIN = 2

/**
 * Continues a line to another point. Going back over the line takes it back. Metal in between is avoided when the
 * detour is shorter than `avoid`, so a quick movement does not touch it by accident, but a clear one can.
 */
export function extend(c: Circuit, side: Side, path: number[], to: number, isFriend: (point: number) => boolean, avoid = 3): number[] {
  const b = c.pcb!
  const back = path.indexOf(to)
  if (back >= 0) return path.slice(0, back + 1)
  const pads = padsOf(c)
  const metal = new Set([...pads, ...runsOf(c).filter((r) => r.side === side).flatMap((r) => r.points)])
  const start = path[path.length - 1]
  const cost = new Map<number, number>([[start * 4, 0], [start * 4 + 1, 0], [start * 4 + 2, 0], [start * 4 + 3, 0]])
  const from = new Map<number, number>()
  const open = new Set(cost.keys())
  let found: number | null = null
  while (open.size > 0) {
    let state = -1
    for (const s of open) if (state < 0 || cost.get(s)! < cost.get(state)!) state = s
    open.delete(state)
    const [point, heading] = [state >> 2, state & 3]
    if (point === to) {
      found = state
      break
    }
    STEPS.forEach(([dx, dy], direction) => {
      const next = neighbour(b, point, dx, dy)
      if (next === null) return
      const price = 1 + (direction === heading ? 0 : TURN) + (path.includes(next) ? AGAIN : 0) + (next !== to && metal.has(next) && !isFriend(next) ? avoid : 0)
      const total = cost.get(state)! + price
      const s = next * 4 + direction
      if (total >= (cost.get(s) ?? Infinity)) return
      cost.set(s, total)
      from.set(s, state)
      open.add(s)
    })
  }
  const added: number[] = []
  for (let s = found; s !== null && s >> 2 !== start; s = from.get(s) ?? null) added.unshift(s >> 2)
  let result = path
  for (const p of added) {
    const crossing = result.indexOf(p)
    result = crossing >= 0 ? result.slice(0, crossing + 1) : [...result, p]
  }
  return result
}

// Footprints

interface Footprint {
  /** Pads relative to the first one, in grid steps, for a part that has not been turned. */
  pads: [number, number][]
  /** Half the room a part takes up around its middle, in grid steps. Lamps and LEDs stand upright however they are turned. */
  room: [number, number]
  /** From the middle of the pads to the middle of the room, for a part that stands behind its pads. */
  shift?: [number, number]
}

/** How far a part may reach beyond the outermost grid points, in grid steps. That is just over the edge, and still clear of the battery. */
const EDGE = 1.4

const inLine = (steps: number, across: number): Footprint => ({ pads: [[0, 0], [steps, 0]], room: [steps / 2 + 0.45, across] })

/** Two rows of four pads, as many steps apart as given. */
const chip = (rows: number, along: number): Footprint => ({ pads: [[0, 0], [2, 0], [4, 0], [6, 0], [6, -rows], [4, -rows], [2, -rows], [0, -rows]], room: [along, rows / 2 + 0.45] })

const FOOTPRINTS: Partial<Record<PartType, Footprint>> = {
  battery: inLine(4, 0.45),
  lamp: inLine(4, 1.05),
  switch: inLine(4, 0.7),
  button: inLine(4, 0.95),
  tilt: inLine(4, 0.7),
  resistor: inLine(4, 0.7),
  sensor: inLine(4, 0.95),
  thermistor: inLine(4, 0.95),
  diode: inLine(4, 0.7),
  led: inLine(3, 0.8),
  display: chip(6, 3.6),
  timer: chip(4, 3.6),
  buzzer: inLine(4, 0.95),
  speaker: inLine(4, 1.1),
  motor: inLine(4, 1.15),
  solar: inLine(4, 1.15),
  capacitor: inLine(4, 0.7),
  // The leg in the middle, the base, is bent forward to make room for lines between the pads.
  transistor: { pads: [[0, 0], [2, 1], [4, 0]], room: [2.45, 1.3] },
  // The knob stands behind the ends of the resistor, so the pad of its contact stays free.
  potentiometer: { pads: [[0, 0], [2, 1], [4, 0]], room: [2.45, 1.9], shift: [0, -0.95] },
  relay: { pads: [[0, 0], [4, 0], [0, -4], [4, -4], [4, -2]], room: [2.45, 2.45] },
}

const quarter = ([x, y]: [number, number], turns: number): [number, number] => {
  let p: [number, number] = [x, y]
  for (let i = 0; i < turns; i++) p = [-p[1] || 0, p[0]]
  return p
}

/** The pads of a part whose first pad sits at a column and row, or null when one of them would miss the board. */
export function padsAt(b: Pcb, type: PartType, col: number, row: number, turn: Rotation): number[] | null {
  const spots = FOOTPRINTS[type]!.pads.map((p) => quarter(p, turn / 90)).map(([x, y]) => [col + x, row + y])
  return spots.every(([x, y]) => inside(b, x, y)) ? spots.map(([x, y]) => pointAt(b, x, y)) : null
}

/** How a part is turned on the board. In the schematic it keeps its own `rot`. */
export function turnOf(b: Pcb, pads: number[]): Rotation {
  const end = pads.length === 3 ? pads[2] : pads[1]
  const dx = colOf(b, end) - colOf(b, pads[0])
  const dy = rowOf(b, end) - rowOf(b, pads[0])
  return dx > 0 ? 0 : dy > 0 ? 90 : dx < 0 ? 180 : 270
}

/** The middle of the pads. Those of a relay form a square with an extra one on its edge, three pads a flat triangle. */
export function middleOf(b: Pcb, pads: number[]): Point {
  const spots = (pads.length === 3 ? [pads[0], pads[1], pads[1], pads[2]] : pads.length === 5 ? pads.slice(0, 4) : pads).map((p) => positionOf(b, p))
  return { x: spots.reduce((s, p) => s + p.x, 0) / spots.length, y: spots.reduce((s, p) => s + p.y, 0) / spots.length }
}

function roomOf(b: Pcb, type: PartType, pads: number[]) {
  const { room: [along, across], shift = [0, 0] } = FOOTPRINTS[type]!
  const turn = turnOf(b, pads)
  const upright = turn % 180 === 90
  const middle = middleOf(b, pads)
  const [dx, dy] = quarter(shift, turn / 90)
  return { x: middle.x + dx * PITCH, y: middle.y + dy * PITCH, w: (upright ? across : along) * PITCH, h: (upright ? along : across) * PITCH }
}

/** Enough for the value below a part. */
export const AIR = 0.8

function overlaps(b: Pcb, type: PartType, pads: number[], other: Part, air = 0): boolean {
  const [p, q] = [roomOf(b, type, pads), roomOf(b, other.type, other.pads!)]
  return Math.abs(p.x - q.x) < p.w + q.w && Math.abs(p.y - q.y) < p.h + q.h + air * PITCH
}

/** Whether a part would stand too far over the edge of the board. */
function overhangs(b: Pcb, type: PartType, pads: number[]): boolean {
  const { x, y, w, h } = roomOf(b, type, pads)
  return Math.abs(x) + w > ((b.cols - 1) / 2 + EDGE) * PITCH || Math.abs(y) + h > ((b.rows - 1) / 2 + EDGE) * PITCH
}

/** A place for a part: its pads, and the room it takes up, measured in grid steps from the middle of the board. */
export interface Spot {
  pads: number[]
  x: number
  y: number
  /** Half of its width and height. */
  w: number
  h: number
}

/** Every place on an empty board where a part of this type can stand. The cable of the battery ends at the upper edge. */
export function freeSpots(b: Pcb, type: PartType): Spot[] {
  const spots: Spot[] = []
  for (const turn of type === 'battery' ? ([0] as const) : ([0, 90, 180, 270] as const)) {
    for (let point = 0; point < (type === 'battery' ? b.cols : pointsOf(b)); point++) {
      const pads = padsAt(b, type, colOf(b, point), rowOf(b, point), turn)
      if (!pads || overhangs(b, type, pads)) continue
      const { x, y, w, h } = roomOf(b, type, pads)
      spots.push({ pads, x: x / PITCH, y: y / PITCH, w: w / PITCH, h: h / PITCH })
    }
  }
  return spots
}

/** Whether saved pads really form this part. */
export const validPads = (b: Pcb, part: Part): boolean => {
  const { pads } = part
  if (!Array.isArray(pads) || pads.length !== FOOTPRINTS[part.type]?.pads.length || !pads.every((p) => Number.isInteger(p) && p >= 0 && p < pointsOf(b))) return false
  // Batteries and other parts with two ends can also be flipped, which swaps their pads.
  return padsAt(b, part.type, colOf(b, pads[0]), rowOf(b, pads[0]), turnOf(b, pads))?.join() === pads.join()
}

/** Whether a part can stand on these pads next to all others. */
export const canStand = (c: Circuit, type: PartType, pads: number[]) => !c.parts.some((p) => p.pads && overlaps(c.pcb!, type, pads, p))

/** The free place nearest to a point for the middle of a part. */
function nearestPads(c: Circuit, type: PartType, turn: Rotation, at: Point, self?: string, air = 0): number[] | null {
  const b = c.pcb!
  const others = c.parts.filter((p) => p.id !== self && p.pads)
  let best: number[] | null = null
  let bestDistance = Infinity
  // The cable of the battery ends at the upper edge of the board.
  const rows = type === 'battery' ? 1 : b.rows
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < b.cols; col++) {
      const pads = padsAt(b, type, col, row, turn)
      if (!pads || overhangs(b, type, pads) || others.some((p) => overlaps(b, type, pads, p, air))) continue
      const middle = middleOf(b, pads)
      const distance = Math.hypot(middle.x - at.x, middle.y - at.y)
      if (distance < bestDistance) {
        best = pads
        bestDistance = distance
      }
    }
  }
  return best
}

/** Takes a part off its copper: the lines that ended at its pads go with it. A line that runs straight on under a pad stays. */
function loosen(c: Circuit, id: string): Pcb {
  const b = c.pcb!
  const pads = padsUnder(c, id)
  const endsHere = ({ side, points }: Run) => [[points[0], points[1]], [points.at(-1)!, points.at(-2)!]].some(([pad, from]) => {
    if (!pads.includes(pad)) return false
    const beyond = neighbour(b, pad, colOf(b, pad) - colOf(b, from), rowOf(b, pad) - rowOf(b, from))
    return beyond === null || !b.copper.includes(pieceOf(b, side, pad, beyond))
  })
  const gone = new Set(runsOf(c).filter(endsHere).flatMap((r) => r.pieces))
  return withCopper(b, b.copper.filter((piece) => !gone.has(piece)))
}

const padsUnder = (c: Circuit, id: string) => c.parts.find((p) => p.id === id)?.pads ?? []

/** Probes stay on the pads of a part that moves. When it is taken away, they are put aside. */
const follow = (parts: Part[], from: number[], to: number[]) =>
  parts.map((p) => (p.tips ? { ...p, tips: p.tips.map((tip) => (from.includes(tip) ? to[from.indexOf(tip)] ?? -1 : tip)) } : p))

const reseat = (c: Circuit, id: string, pads: number[]): Circuit =>
  etch(follow(updatePart(c, id, (p) => ({ ...p, pads })).parts, padsUnder(c, id), pads), loosen(c, id))

export const takeOff = (c: Circuit, id: string): Circuit => etch(follow(c.parts.filter((p) => p.id !== id), padsUnder(c, id), []), loosen(c, id))

export function moveOnPcb(c: Circuit, id: string, dx: number, dy: number): Circuit {
  const part = c.parts.find((p) => p.id === id)
  if (!part?.pads || part.type === 'battery') return c
  const b = c.pcb!
  const from = middleOf(b, part.pads)
  const pads = nearestPads(c, part.type, turnOf(b, part.pads), { x: from.x + dx, y: from.y + dy }, id)
  return pads && pads[0] !== part.pads[0] ? reseat(c, id, pads) : c
}

/** A quarter turn, at the nearest place with room for it. */
export function turnOnPcb(c: Circuit, id: string): Circuit {
  const part = c.parts.find((p) => p.id === id)
  if (!part?.pads || part.type === 'battery') return c
  const b = c.pcb!
  for (let turns = 90; turns < 360; turns += 90) {
    const pads = nearestPads(c, part.type, ((turnOf(b, part.pads) + turns) % 360) as Rotation, middleOf(b, part.pads), id)
    if (pads) return reseat(c, id, pads)
  }
  return c
}

/**
 * Adds a part near a point, or in the middle of the board. With a plan it is one of the parts that are still missing.
 * There is room for one battery above the board and one multimeter beside it. A hint can name the pads.
 */
export function addToPcb(c: Circuit, type: PartType, at?: Point, plan?: Circuit, kept?: Part[], wanted?: number[]): Circuit {
  if ((type === 'battery' || type === 'meter') && c.parts.some((p) => p.type === type)) return c
  const source = plan ?? (kept && { parts: kept, wires: [] })
  const planned = spare(c, type, source?.parts)
  if (type === 'meter') {
    const part = planned ?? newPart(c, type)
    return { ...c, parts: [...c.parts, { ...part, ...home(c, part, source), tips: [-1, -1] }] }
  }
  const place = at ?? { x: 0, y: 0 }
  const pads = (wanted && canStand(c, type, wanted) ? wanted : null) ?? (at ? null : nearestPads(c, type, 0, place, undefined, AIR)) ?? nearestPads(c, type, 0, place) ?? (type === 'battery' ? null : nearestPads(c, type, 90, place))
  if (!pads) return c
  const part = planned ?? newPart(c, type)
  return etch([...c.parts, { ...part, ...home(c, part, source), pads }], c.pcb!)
}

// Probes

/** Whether a probe can touch a point. A thin coat covers the lines, so only pads are bare metal, with room for one probe each. */
export const canTouch = (c: Circuit, id: string, pin: number, point: number): boolean =>
  padsOf(c).has(point) && !c.parts.some((p) => p.tips?.some((tip, i) => tip === point && !(p.id === id && i === pin)))

/** Puts a probe on a pad, or aside with -1. */
export function touch(c: Circuit, id: string, pin: number, point: number): Circuit {
  if (c.parts.find((p) => p.id === id)?.tips?.[pin] === point || (point >= 0 && !canTouch(c, id, pin, point))) return c
  return updatePart(c, id, (p) => ({ ...p, tips: p.tips!.with(pin, point) }))
}

/** The pad nearest to a place that a probe can touch, or -1 when none is close. */
export function padNear(c: Circuit, id: string, pin: number, at: Point, radius: number): number {
  let best = -1
  let bestDistance = radius
  for (const point of padsOf(c)) {
    const p = positionOf(c.pcb!, point)
    const distance = Math.hypot(p.x - at.x, p.y - at.y)
    if (distance >= bestDistance || !canTouch(c, id, pin, point)) continue
    best = point
    bestDistance = distance
  }
  return best
}

export const validTips = (part: Part, parts: Part[]): boolean => {
  const { tips } = part
  if (!Array.isArray(tips) || tips.length !== 2 || (tips[0] === tips[1] && tips[0] !== -1)) return false
  return tips.every((tip) => tip === -1 || parts.some((p) => Array.isArray(p?.pads) && p.pads.includes(tip)))
}

/** Pads without a line or a probe, and probes that touch nothing. */
export function looseOnPcb(c: Circuit): Terminal[] {
  const met = new Set([...runsOf(c).flatMap((r) => [r.points[0], r.points[r.points.length - 1]]), ...c.parts.flatMap((p) => p.tips ?? [])])
  return needed(c, c.parts.flatMap((p) =>
    (p.pads ?? p.tips ?? []).flatMap((point, pin) => ((p.tips ? point < 0 : !met.has(point)) ? [{ part: p.id, pin }] : []))))
}

// Comparing the board with its schematic

/** Number of the connection that each pin belongs to in a schematic, by `key`. */
export function netsOf(plan: Circuit): Map<string, number> {
  const { find, join } = groups<string>()
  for (const w of plan.wires) join(key(w.a), key(w.b))
  const numbers = new Map<string, number>()
  const nets = new Map<string, number>()
  for (const t of plan.wires.flatMap((w) => [w.a, w.b])) {
    const root = find(key(t))
    if (!numbers.has(root)) numbers.set(root, numbers.size)
    nets.set(key(t), numbers.get(root)!)
  }
  return nets
}

/** Gives the wires of a schematic the colours that their connections have on the board. */
export function inNetColors(drawn: Circuit, plan: Circuit): Circuit {
  const nets = netsOf(plan)
  return { ...drawn, wires: drawn.wires.map((w) => ({ ...w, color: (nets.get(key(w.a)) ?? 0) % NET_COLORS })) }
}

export interface Rat {
  net: number
  from: number
  to: number
}

export interface Check {
  /** Connection of every pad, by grid point. Pads that the plan does not use have negative numbers. */
  pads: Map<number, number>
  /** Connection of every line. Lines that reach no pad are missing. */
  runs: Map<string, number>
  /** What is still to connect, not counting wrong lines: the shortest straight lines that would do it. */
  rats: Rat[]
  /** Lines that join two connections which have to stay apart. */
  bridges: string[]
  /** Parts of the plan that are not on the board. */
  absent: string[]
}

export function checkPcb(c: Circuit, plan: Circuit): Check {
  const b = c.pcb!
  const nets = netsOf(plan)
  const pads = new Map<number, number>()
  for (const p of c.parts) p.pads?.forEach((point, pin) => pads.set(point, nets.get(`${p.id}.${pin}`) ?? -1 - point))

  const metal = new Set(pads.keys())
  const all = runsOf(c).map((r) => {
    const [a, z] = [r.points[0], r.points[r.points.length - 1]].map((p) => nodeAt(b, metal, r.side, p))
    return { id: r.id, a, z, length: r.pieces.length }
  })

  /** How many connections touch each other, and into how many pieces all of them fall. */
  const judge = (runs: typeof all) => {
    const { find, join } = groups<number>()
    for (const r of runs) join(r.a, r.z)
    const met = new Map<number, Set<number>>()
    for (const [point, net] of pads) met.set(find(point), (met.get(find(point)) ?? new Set()).add(net))
    const sizes = [...met.values()].map((nets) => nets.size)
    return { touching: sizes.reduce((sum, n) => sum + n - 1, 0), pieces: sizes.reduce((sum, n) => sum + n, 0) }
  }

  // A wrong line is one that separates two connections when it is gone, and that nothing else needs.
  const bridges: string[] = []
  let runs = all
  for (let now = judge(runs); now.touching > 0; ) {
    const [best] = runs.map((r) => {
      const rest = runs.filter((q) => q !== r)
      return { r, rest, then: judge(rest) }
    }).sort((p, q) => p.then.touching - q.then.touching || p.then.pieces - q.then.pieces)
    if (best.then.touching >= now.touching) break
    bridges.push(best.r.id)
    runs = best.rest
    now = best.then
  }

  // Every crossing belongs to the pad with the shortest way to it. When several lines are wrong together,
  // they are the ones between crossings of different connections.
  const owner = new Map([...pads].map(([point, net]) => [point, { net, far: 0 }]))
  for (let changed = true; changed; ) {
    changed = false
    for (const r of runs) {
      for (const [p, q] of [[r.a, r.z], [r.z, r.a]]) {
        const near = owner.get(p)
        if (!near || near.far + r.length >= (owner.get(q)?.far ?? Infinity)) continue
        owner.set(q, { net: near.net, far: near.far + r.length })
        changed = true
      }
    }
  }
  const { find, join } = groups<number>()
  const runNets = new Map<string, number>()
  for (const r of runs) {
    const [p, q] = [owner.get(r.a), owner.get(r.z)]
    if (p) runNets.set(r.id, p.net)
    if (p && q && p.net !== q.net) bridges.push(r.id)
    else join(r.a, r.z)
  }

  const rats: Rat[] = []
  const gridDistance = (p: number, q: number) => {
    const [s, t] = [positionOf(b, p % pointsOf(b)), positionOf(b, q % pointsOf(b))]
    return Math.hypot(s.x - t.x, s.y - t.y)
  }
  for (const net of new Set(nets.values())) {
    const islands = new Map<number, number[]>()
    for (const [node, o] of owner) if (o.net === net) islands.set(find(node), [...(islands.get(find(node)) ?? []), node])
    const [first = [], ...rest] = islands.values()
    const joined = [...first]
    while (rest.length > 0) {
      let pick = { from: 0, to: 0, index: 0, far: Infinity }
      rest.forEach((island, index) => {
        for (const from of joined) for (const to of island) {
          const far = gridDistance(from, to)
          if (far < pick.far) pick = { from, to, index, far }
        }
      })
      joined.push(...rest.splice(pick.index, 1)[0])
      rats.push({ net, from: pick.from % pointsOf(b), to: pick.to % pointsOf(b) })
    }
  }
  return { pads, runs: runNets, rats, bridges, absent: plan.parts.filter((p) => !c.parts.some((q) => q.id === p.id)).map((p) => p.id) }
}

/** The connection a point belongs to, or undefined where there is only bare board. */
export function netAt(c: Circuit, check: Check, side: Side, point: number): number | undefined {
  const run = runThrough(c, side, point)
  return check.pads.get(point) ?? (run && check.runs.get(run.id))
}
