import { isBeside, jump, middle, stiffSeats } from '../circuit/board'
import { COLS, holeAt, holePosition, holesUnder, isStiff, plugged, ROWS, STRIPS, stripOf } from '../circuit/holes'
import { groups } from '../circuit/groups'
import { netsOf } from '../circuit/pcb'
import { shapeOf } from '../circuit/geometry'
import { facingOf } from '../circuit/tilt'
import type { Circuit, Part, PartType, Point } from '../circuit/types'
import { sameCircuit } from './match'
import { dice } from './workshop'

/** Lays out a breadboard for any circuit, so that there is always a way to build it. */

/** Layouts to try, and how many good ones to choose from. */
const TRIES = 60
const CHOICES = 6
/** The rails, and the first row that parts go into. */
const [PLUS, MINUS, FIRST_ROW] = ['+', '-', 2]
/** What a wire is worth, compared with one hole of distance. */
const WIRE = 7
/** Bodies closer than this hide each other, and those closer than the second number do not fit. */
const [NEAR, TOUCHING] = [50, 30]

/** How many columns the legs of a part are apart when nobody bends them. */
const SPAN: Partial<Record<PartType, number>> = { led: 2, transistor: 1, potentiometer: 2, resistor: 4, diode: 4 }

/** Some parts stand upright, so what can be seen of them is above their legs. */
const LIFT: Partial<Record<PartType, number>> = { lamp: 29, led: 17, motor: 22, transistor: 27, potentiometer: 40 }

/** Where the body of a part is. A potentiometer turned around stands below its legs. */
function bodyOf(type: PartType, holes: number[]): Point {
  const { x, y } = middle(holes)
  const down = type === 'potentiometer' && holePosition(holes[0]).x > holePosition(holes[2]).x
  return { x, y: y - (down ? -1 : 1) * (LIFT[type] ?? 0) }
}

/** Nothing should cover the rails or stick out below. */
const outside = ({ y }: Point) => (y < -92 ? 8 : y > 124 ? 8 : 0)

/** A tilt switch only does the same when it points the same way. */
const liesAs = (part: Part, holes: number[]) => part.type !== 'tilt' || facingOf({}, { ...part, holes }) === part.rot

const far = (a: number, b: number) => {
  const [p, q] = [holePosition(a), holePosition(b)]
  return Math.hypot(p.x - q.x, p.y - q.y)
}

/** All holes that the legs of a part can go into, flat on the board or across the trench, with a price for bent legs. */
function seatsFor(type: PartType): { holes: number[]; price: number }[] {
  if (isStiff(type)) return stiffSeats(type).map((holes) => ({ holes, price: 0 }))
  const list: { holes: number[]; price: number }[] = []
  const span = SPAN[type] ?? 3
  for (let row = FIRST_ROW; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (shapeOf(type).pins.length === 3) {
        for (const d of [span, -span]) if (col + 2 * d >= 0 && col + 2 * d < COLS) list.push({ holes: [holeAt(row, col), holeAt(row, col + d), holeAt(row, col + 2 * d)], price: 0 })
        continue
      }
      for (const length of [span, span - 1, span + 1, span + 2]) {
        if (length < 2) continue
        const price = Math.abs(length - span)
        for (const d of [length, -length]) if (col + d >= 0 && col + d < COLS) list.push({ holes: [holeAt(row, col), holeAt(row, col + d)], price })
      }
      // Across the trench, a part can stand upright.
      if (row === 5 || row === 6) for (const to of [7, 8]) list.push({ holes: [holeAt(row, col), holeAt(to, col)], price: 1 }, { holes: [holeAt(to, col), holeAt(row, col)], price: 1 })
    }
  }
  return list
}

/** Tells which holes are not hidden under a part. */
export type Clear = (c: Circuit) => (hole: number) => boolean

function layOut(plan: Circuit, have: Circuit, clear: Clear, random: () => number, seats: (type: PartType) => { holes: number[]; price: number }[]): Circuit | null {
  const nets = netsOf(plan)
  const netOf = (part: Part, pin: number) => nets.get(`${part.id}.${pin}`) ?? `${part.id}.${pin}`
  const owner = new Map<string, number | string>()
  const homes = new Map<number | string, Set<string>>()
  /** Gives a strip to a connection. It must not have another one already. */
  const claim = (strip: string, net: number | string) => {
    if ((owner.get(strip) ?? net) !== net) return false
    owner.set(strip, net)
    homes.set(net, (homes.get(net) ?? new Set()).add(strip))
    return true
  }
  const used = new Set<number>()
  const placed: Part[] = []
  const stand = (part: Part, holes: number[]) => {
    for (const h of [...holes, ...holesUnder(part.type, holes)]) used.add(h)
    placed.push({ ...part, holes })
    return holes.every((h, pin) => claim(stripOf(h), netOf(part, pin)))
  }
  const room = (strip: string) => STRIPS.get(strip)!.filter((h) => !used.has(h)).length

  // What is there stays there, if it is right so far.
  for (const p of have.parts) {
    const part = plan.parts.find((q) => q.id === p.id)!
    if (!liesAs(part, p.holes!) || !stand(part, p.holes!)) return null
  }
  for (const w of have.wires) for (const { pin } of [w.a, w.b]) used.add(pin)
  for (let changed = true; changed; ) {
    changed = false
    for (const w of have.wires) {
      const [a, b] = [stripOf(w.a.pin), stripOf(w.b.pin)]
      const net = owner.get(a) ?? owner.get(b)
      if (net === undefined || (owner.has(a) && owner.has(b) && owner.get(a) === owner.get(b))) continue
      if (!claim(a, net) || !claim(b, net)) return null
      changed = true
    }
  }

  const batteries = plan.parts.filter((p) => p.type === 'battery')
  // Between two batteries in a row, the wire has no rail. So the rails belong to the ends.
  const [plus, minus] = [0, 1].map((pin) => batteries.find((b) => !batteries.some((o) => netOf(o, 1 - pin) === netOf(b, pin))) ?? batteries[0])
  if (!owner.has(PLUS)) claim(PLUS, netOf(plus, 0))
  if (!owner.has(MINUS) && owner.get(PLUS) !== netOf(minus, 1)) claim(MINUS, netOf(minus, 1))

  const reach = ({ part }: { part: Part }) => shapeOf(part.type).pins.filter((_, pin) => homes.has(netOf(part, pin))).length
  const left = plan.parts.filter((p) => p.type !== 'battery' && !placed.some((q) => q.id === p.id)).map((part) => ({ part, luck: random() }))
  const rank = (p: (typeof left)[number]) => (isStiff(p.part.type) ? 50 : 0) + reach(p) + p.luck
  while (left.length > 0) {
    left.sort((p, q) => rank(q) - rank(p))
    const { part } = left.shift()!
    let best: number[] | null = null
    let least = Infinity
    for (const { holes, price } of seats(part.type)) {
      if (!liesAs(part, holes)) continue
      let cost = price + random() * 2 + 0.2 * Math.abs(holePosition(holes[0]).x) / 20
      const strips = holes.map(stripOf)
      if (cost >= least || holes.some((h) => used.has(h)) || holesUnder(part.type, holes).some((h) => used.has(h))) continue
      for (let pin = 0; pin < holes.length && cost < Infinity; pin++) {
        const net = netOf(part, pin)
        const now = owner.get(strips[pin])
        const twin = strips.findIndex((s, i) => i < pin && s === strips[pin] && netOf(part, i) !== net)
        if (twin >= 0 || (now !== undefined && now !== net)) cost = Infinity
        else if (now === undefined && homes.has(net)) cost += WIRE
        else if (now === net && room(strips[pin]) < 2) cost += 4
      }
      const at = bodyOf(part.type, holes)
      cost += outside(at)
      for (const other of placed) {
        if (isBeside(other.type)) continue
        const away = bodyOf(other.type, other.holes!)
        const distance = Math.hypot(at.x - away.x, at.y - away.y)
        if (isStiff(part.type) || isStiff(other.type) ? Math.abs(at.x - away.x) < 60 && Math.abs(at.y - away.y) < 45 : distance < TOUCHING) cost = Infinity
        else if (distance < NEAR) cost += 4
      }
      if (cost >= least) continue
      least = cost
      best = holes
    }
    if (!best) return null
    stand(part, best)
  }

  // The cables of a battery reach everywhere.
  for (const battery of batteries) {
    if (placed.some((p) => p.id === battery.id)) continue
    const holes = [0, 1].map((pin) => {
      const net = netOf(battery, pin)
      if (!homes.has(net)) claim([...STRIPS.keys()].find((s) => s.length > 1 && !owner.has(s)) ?? '', net)
      for (const strip of homes.get(net) ?? []) {
        const free = STRIPS.get(strip)?.filter((h) => !used.has(h)) ?? []
        const hole = strip.length === 1 ? free[0] : free.at(-1)
        if (hole !== undefined) return used.add(hole), hole
      }
      return -1
    })
    if (holes.includes(-1)) return null
    placed.push({ ...battery, holes })
  }

  let c: Circuit = { parts: plan.parts.map((p) => placed.find((q) => q.id === p.id)!), wires: have.wires, board: true }
  const open = clear(c)
  const { find, join } = groups<string>()
  for (const w of have.wires) join(stripOf(w.a.pin), stripOf(w.b.pin))
  for (const strips of homes.values()) {
    const [first, ...rest] = strips
    const joined = [first, ...rest.filter((s) => find(s) === find(first))]
    const others = rest.filter((s) => !joined.includes(s))
    while (others.length > 0) {
      const taken = plugged(c)
      const free = (s: string) => STRIPS.get(s)!.filter((h) => !taken.has(h) && !used.has(h))
      let pick: { a: number; b: number; to: string } | null = null
      let least = Infinity
      for (const from of joined) for (const to of others) for (const a of free(from)) for (const b of free(to)) {
        if (!open(a) && !open(b)) continue
        const length = far(a, b) + (open(a) ? 0 : 100) + (open(b) ? 0 : 100)
        if (length < least) [pick, least] = [{ a, b, to }, length]
      }
      if (!pick) return null
      // Somebody has to be able to grab the first hole.
      c = open(pick.a) ? jump(c, pick.a, pick.b) : jump(c, pick.b, pick.a)
      join(pick.to, first)
      for (const s of others.filter((s) => find(s) === find(first))) joined.push(...others.splice(others.indexOf(s), 1))
    }
  }
  return c
}

/** The price of a finished board: wires, their length, and parts that hide each other. */
function priceOf(c: Circuit): number {
  const bodies = c.parts.filter((p) => !isBeside(p.type)).map((p) => bodyOf(p.type, p.holes!))
  const close = bodies.reduce((sum, p, i) => sum + bodies.slice(0, i).filter((q) => Math.hypot(p.x - q.x, p.y - q.y) < NEAR).length, 0)
  return c.wires.reduce((sum, w) => sum + 8 + far(w.a.pin, w.b.pin) / 20, 0) + 5 * close
}

const known = new Map<PartType, { holes: number[]; price: number }[]>()
const seats = (type: PartType) => known.get(type) ?? known.set(type, seatsFor(type)).get(type)!

/**
 * A finished breadboard for a plan, or null when there is no room for it. What is there already stays where it is.
 * `clear` tells which holes are not hidden under a part. Without it, all of them are fine.
 */
export function boardFor(plan: Circuit, have: Circuit = { parts: [], wires: [], board: true }, clear: Clear = () => () => true): Circuit | null {
  if (plan.parts.some((p) => p.type === 'relay')) return null
  const random = dice(11)
  let best: Circuit | null = null
  for (let i = 0, good = 0; i < TRIES && good < CHOICES; i++) {
    const next = layOut(plan, have, clear, () => random(1000) / 1000, seats)
    if (!next || !sameCircuit(next, plan)) continue
    good++
    if (!best || priceOf(next) < priceOf(best)) best = next
  }
  return best
}
