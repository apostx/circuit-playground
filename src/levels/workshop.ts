import { canPlug, plug, turnOnBoard } from '../circuit/board'
import { canConnect, flipPart, removeWire, updatePart, valueOf } from '../circuit/edit'
import { GRID, pinPosition, tooClose } from '../circuit/geometry'
import { isHole, plugged, rowOf } from '../circuit/holes'
import { crack, draw, etch, hasMetal, neighbour, pointsOf, runsOf, type Side } from '../circuit/pcb'
import { shapeOf } from '../circuit/geometry'
import { isPolar, type Circuit, type Part } from '../circuit/types'
import { evaluate } from './evaluate'
import { levels, type Level } from './levels'
import { solutions } from './solutions'

/** A circuit that somebody broke: a solved level with something wrong in it. */
export interface Job {
  level: string
  start: Circuit
}

/** Gives a whole number from 0 to one less than `sides`. */
export type Roll = (sides: number) => number
/** Breaks something, or gives null when there is nothing of that kind to break. */
type Fault = (c: Circuit, roll: Roll) => Circuit | null

/** Until this many levels are solved, the first ones are used too. */
const FEW = 4
/** Circuits with fewer parts are only for beginners. */
const RICH = 4
/** How often to try before another circuit gets its turn. */
const TRIES = 40

const pick = <T>(items: T[], roll: Roll): T | undefined => (items.length > 0 ? items[roll(items.length)] : undefined)

const flipped: Fault = (c, roll) => {
  const part = pick(c.parts.filter((p) => (isPolar(p.type) || p.type === 'tilt') && p.type !== 'meter' && !(c.pcb && p.type === 'battery')), roll)
  return part ? flipPart(c, part.id) : null
}

const wrongValue: Fault = (c, roll) => {
  const part = pick(c.parts.filter(valueOf), roll)
  if (!part) return null
  const { value, values } = valueOf(part)!
  const other = pick(values.filter((v) => v !== value), roll)!
  return updatePart(c, part.id, (p) => (p.type === 'capacitor' ? { ...p, uf: other } : { ...p, ohms: other }))
}

const lostWire: Fault = (c, roll) => {
  const wire = pick(c.wires, roll)
  return wire ? removeWire(c, wire.id) : null
}

const wrongEnd: Fault = (c, roll) => {
  const wire = pick(c.wires, roll)
  const part = pick(c.parts, roll)
  if (!wire || !part) return null
  const end = roll(2) ? 'a' : 'b'
  const to = { part: part.id, pin: roll(shapeOf(part.type).pins.length) }
  return canConnect(removeWire(c, wire.id), wire[end === 'a' ? 'b' : 'a'], to) ? { ...c, wires: c.wires.map((w) => (w === wire ? { ...w, [end]: to } : w)) } : null
}

/** One leg or one end of a wire sits next to its hole. */
const wrongHole: Fault = (c, roll) => {
  const lead = pick([...plugged(c)], roll)
  if (!lead) return null
  const [from, what] = lead
  const to = from + (roll(2) ? 1 : -1)
  return isHole(to) && rowOf(to) === rowOf(from) && canPlug(c, what, to) ? plug(c, what, to) : null
}

const turnedAround: Fault = (c, roll) => {
  const part = pick(c.parts.filter((p) => p.type === 'transistor'), roll)
  return part ? turnOnBoard(c, part.id) : null
}

/** A short piece is missing from a line. */
const gap: Fault = (c, roll) => {
  const run = pick(runsOf(c), roll)
  if (!run) return null
  const at = roll(run.pieces.length)
  const lost = run.pieces.slice(at, at + 2)
  return etch(c.parts, { ...c.pcb!, copper: c.pcb!.copper.filter((piece) => !lost.includes(piece)) })
}

/** A drop of solder joins two lines that are close to each other. */
const bridge: Fault = (c, roll) => {
  const b = c.pcb!
  const side = roll(b.sides) as Side
  const from = roll(pointsOf(b))
  const [dx, dy] = [[1, 0], [0, 1], [1, 1], [1, -1]][roll(4)]
  if (!hasMetal(c, side, from)) return null
  const path = [from]
  while (path.length < 4) {
    const next = neighbour(b, path.at(-1)!, dx, dy)
    if (next === null) return null
    path.push(next)
    if (hasMetal(c, side, next)) return draw(c, side, path)
  }
  return null
}

const brokenInside: Fault = (c, roll) => {
  const wire = pick(c.wires, roll)
  return wire ? { ...c, wires: c.wires.map((w) => (w === wire ? { ...w, fault: true } : w)) } : null
}

const deadPart: Fault = (c, roll) => {
  const part = pick(c.parts.filter((p) => p.type === 'lamp' || p.type === 'battery'), roll)
  return part ? updatePart(c, part.id, (p) => ({ ...p, fault: true })) : null
}

const cracked: Fault = (c, roll) => {
  const run = pick(runsOf(c).filter((r) => r.pieces.length > 2), roll)
  if (!run) return null
  const at = 1 + roll(run.points.length - 2)
  return crack(c, run.side, run.points.slice(at - 1, at + 1))
}

/** The parts of the table to look for a place on, from the one that is always in view to one that takes everything. */
const TABLES = [{ x: 260, y: 160 }, { x: 340, y: 260 }, { x: 500, y: 400 }]

/** Solutions only say what is connected. On the table, the parts that the learner adds still need a place, close to where their wires go. */
export function arrange(level: Level, c: Circuit): Circuit {
  if (c.board || c.pcb) return c
  const isPlaced = (p: Part) => level.start.parts.some((q) => q.id === p.id)
  let parts = c.parts.filter(isPlaced)
  for (const part of c.parts.filter((p) => !isPlaced(p))) {
    const ends = c.wires.flatMap(({ a, b }) => [[a, b], [b, a]]).filter(([own]) => own.part === part.id)
      .flatMap(([own, other]) => parts.filter((p) => p.id === other.part).map((p) => ({ pin: own.pin, to: pinPosition(p, other.pin) })))
    let best = part
    let least = Infinity
    for (const table of TABLES) {
      for (let x = -table.x; x <= table.x; x += GRID) for (let y = -table.y; y <= table.y; y += GRID) for (const rot of part.type === 'tilt' ? [part.rot] : ([0, 90, 180, 270] as const)) {
        const here = { ...part, x, y, rot }
        const far = ends.reduce((sum, { pin, to }) => sum + (pinPosition(here, pin).x - to.x) ** 2 + (pinPosition(here, pin).y - to.y) ** 2, 0)
        if (far >= least || parts.some((p) => tooClose(here, p))) continue
        best = here
        least = far
      }
      if (least < Infinity) break
    }
    parts = [...parts, best]
  }
  return { ...c, parts: c.parts.map((p) => parts.find((q) => q.id === p.id)!) }
}

/** What can be seen on the bench, and what can only be measured. */
const faultsOf = (c: Circuit): { open: Fault[]; hidden: Fault[] } =>
  c.pcb ? { open: [gap, gap, bridge, bridge, flipped, wrongValue], hidden: [cracked] }
  : c.board ? { open: [lostWire, wrongHole, wrongHole, flipped, turnedAround, wrongValue], hidden: [brokenInside, deadPart] }
  : { open: [lostWire, wrongEnd, flipped, wrongValue], hidden: [brokenInside, deadPart] }

/** A working circuit of a level with a place for every part. */
export const breakable = (level: Level) => arrange(level, solutions[level.id](level)[0])

export const isHidden = (c: Circuit) => [...c.parts, ...c.wires].some((x) => x.fault)

/** Breaks the solution of a level in one or more ways, each of which is enough to stop it. */
export function breakIt(level: Level, faults: number, roll: Roll, hidden = false): Circuit | null {
  const works = breakable(level)
  const kinds = faultsOf(works)[hidden ? 'hidden' : 'open']
  const fails = (c: Circuit) => !evaluate(c, level.rows, level.plan).passed
  let broken = works
  let count = 0
  for (let i = 0; i < TRIES && count < faults; i++) {
    const seed = roll(1e6)
    // The same fault, once alone and once together with the others.
    const [alone, together] = [works, broken].map((c) => pick(kinds, dice(seed))!(c, dice(seed + 1)))
    if (!alone || !together || !fails(alone) || !fails(together)) continue
    broken = together
    count++
  }
  return count > 0 ? broken : null
}

/** The same numbers for the same seed. */
export function dice(seed: number): Roll {
  let state = seed + 1
  return (sides) => {
    state = (state * 48271) % 2147483647
    return Math.floor((state / 2147483647) * sides)
  }
}

const random: Roll = (sides) => Math.floor(Math.random() * sides)

/** Levels that show faults which only a multimeter can find. */
const aboutHidden = (l: Level) => isHidden(l.start)

/** The levels that somebody can work with: the solved ones, and for beginners the first few. */
export const known = (done: string[]) => {
  const few = levels.filter((l) => done.includes(l.id)).length < FEW
  return levels.filter((l, i) => (few && i < FEW) || done.includes(l.id))
}

/** The next circuit to repair, from the levels that are solved already. With more practice, more things are broken. */
export function newJob(done: string[], repaired: number, last?: string, roll: Roll = random): Job {
  const solved = levels.filter((l) => done.includes(l.id))
  const all = known(done)
  const rich = all.filter((l) => solutions[l.id](l)[0].parts.length >= RICH)
  const pool = (rich.length >= FEW ? rich : all).filter((l) => l.id !== last)
  for (;;) {
    const level = pick(pool, roll)!
    const hidden = solved.some(aboutHidden) && roll(5) === 0
    const start = breakIt(level, hidden ? 1 : 1 + roll(Math.min(3, 1 + Math.floor(repaired / 4))), roll, hidden)
    if (start) return { level: level.id, start }
  }
}

/** The level that a repair is: the same goal, but the learner starts with the broken circuit. */
export function levelOf({ level, start }: Job, id = 'repair', task = 'Something is broken. Repair it.'): { origin: Level; level: Level } {
  const origin = levels.find((l) => l.id === level)!
  const { title, learned, stock, rows, plan } = origin
  return {
    origin,
    level: {
      id, title, task, learned, start, rows, plan,
      stock: { ...stock, ...(isHidden(start) && !start.pcb && { meter: Math.max(1, stock.meter ?? 0) }) },
    },
  }
}
