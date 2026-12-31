import { shortestWires } from './board'
import { WIRE_COLORS } from './edit'
import { halfExtents, outward, pinPosition, pinsOf, snap, tooClose } from './geometry'
import { netsOf } from './pcb'
import { route } from './router'
import { key, type Circuit, type Part, type PartType, type Point, type Rotation } from './types'

/** Finds better places for the parts of a circuit on the table, so that its wires are short and hardly cross. */

const STARTS = 5
/** How often something is moved, for each part. */
const MOVES = 700
/** At first almost any move is fine, in the end only a better one. */
const [HOT, COLD] = [160, 3]
/** What makes a drawing hard to read, compared with one step of wire. */
const [BEND, CROSSING, AWAY] = [35, 160, 50]
/** Large parts are easier to read upright, and how a tilt switch lies matters. */
const FIXED: PartType[] = ['battery', 'tilt', 'relay', 'timer', 'display']
/** Somebody's own order is worth more than a small gain. */
const WORTH = 0.85
/** From one part to the next at the start, so that any two of them fit. */
const ROOM = 200
/** Screens are wider than high. */
const WIDE = 1.5

type Random = () => number
/** The same circuit always gets the same places. */
function randomFrom(seed: number): Random {
  let state = seed
  return () => (state = (state * 48271) % 2147483647) / 2147483647
}

interface Pin {
  part: number
  pin: number
}

/** The pins that belong together, by the place of their parts in the list. */
function pinsByNet(c: Circuit): Pin[][] {
  const nets = netsOf(c)
  const list = new Map<number, Pin[]>()
  c.parts.forEach((p, part) => {
    for (const t of pinsOf(p)) {
      const net = nets.get(key(t))
      if (net !== undefined) list.set(net, [...(list.get(net) ?? []), { part, pin: t.pin }])
    }
  })
  return [...list.values()]
}

/** How far each net reaches, plus something for every pin that points away from the others. */
function reach(parts: Part[], net: Pin[]): number {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
  const spots = net.map(({ part, pin }) => pinPosition(parts[part], pin))
  for (const { x, y } of spots) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 }
  const away = net.filter(({ part, pin }, i) => {
    const out = outward(parts[part], pin)
    return out.x * (middle.x - spots[i].x) + out.y * (middle.y - spots[i].y) < 0
  }).length
  return (right - left + bottom - top) * (net.length > 3 ? 1.3 : 1) + AWAY * away
}

function sizeOf(parts: Part[]) {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const p of parts) {
    const h = halfExtents(p, true)
    left = Math.min(left, p.x - h.x)
    right = Math.max(right, p.x + h.x)
    top = Math.min(top, p.y - h.y)
    bottom = Math.max(bottom, p.y + h.y)
  }
  return { left, right, top, bottom, spread: (right - left) / WIDE + (bottom - top) }
}

function cool(start: Part[], nets: Pin[][], random: Random): Part[] {
  // Wherever things are now, the search starts from the same rows. So tidying up twice changes nothing.
  const cols = Math.ceil(Math.sqrt(start.length * WIDE))
  const parts = start.map((p, i): Part => ({
    ...p, x: (i % cols) * ROOM, y: Math.floor(i / cols) * ROOM, rot: p.type === 'battery' ? 90 : p.type === 'tilt' ? p.rot : 0,
  }))
  const touching = parts.map((_, i) => nets.filter((net) => net.some((p) => p.part === i)))
  const lengths = new Map(nets.map((net) => [net, reach(parts, net)]))
  let spread = sizeOf(parts).spread
  const any = <T,>(list: T[]) => list[Math.floor(random() * list.length)]
  const steps = MOVES * parts.length
  for (let step = 0; step < steps; step++) {
    const heat = HOT * (COLD / HOT) ** (step / steps)
    const i = Math.floor(random() * parts.length)
    const old = parts[i]
    // Next to something it is connected to, or a little to one side.
    const net = touching[i].length > 0 && random() < 0.4 ? any(touching[i]) : null
    const friend = net && any(net)
    const near: Point = friend && friend.part !== i ? pinPosition(parts[friend.part], friend.pin) : old
    const far = friend ? 160 : 40 + 4 * heat
    const turns = !FIXED.includes(old.type) && random() < 0.35
    const next: Part = {
      ...old, x: snap(near.x + (random() - 0.5) * 2 * far), y: snap(near.y + (random() - 0.5) * 2 * far),
      rot: turns ? any<Rotation>([0, 90, 180, 270]) : old.rot,
    }
    if (parts.some((p, k) => k !== i && tooClose(p, next))) continue
    parts[i] = next
    const after = touching[i].map((n) => reach(parts, n))
    const wide = sizeOf(parts).spread
    const change = after.reduce((sum, length, k) => sum + length - lengths.get(touching[i][k])!, 0) + (wide - spread) * 0.6
    if (change <= 0 || random() < Math.exp(-change / heat)) {
      touching[i].forEach((n, k) => lengths.set(n, after[k]))
      spread = wide
    } else parts[i] = old
  }
  return parts
}

/** How hard a finished drawing is to read. */
export function clutter(c: Circuit): number {
  const nets = netsOf(c)
  const { paths } = route(c)
  const lines: { a: Point; b: Point; net: number }[] = []
  let sum = 0
  for (const w of c.wires) {
    const path = paths[w.id]
    if (!path) return Infinity
    sum += BEND * Math.max(0, path.length - 2)
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]]
      sum += Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
      lines.push({ a, b, net: nets.get(key(w.a))! })
    }
  }
  const between = (v: number, p: number, q: number) => v > Math.min(p, q) && v < Math.max(p, q)
  for (const [i, m] of lines.entries()) {
    for (const n of lines.slice(0, i)) {
      if (m.net === n.net || (m.a.x === m.b.x) === (n.a.x === n.b.x)) continue
      const [up, flat] = m.a.x === m.b.x ? [m, n] : [n, m]
      if (between(up.a.x, flat.a.x, flat.b.x) && between(flat.a.y, up.a.y, up.b.y)) sum += CROSSING
    }
  }
  return sum
}

/** The same circuit with tidy wires, or the very same object when it cannot get any better. */
export function tidy(c: Circuit): Circuit {
  if (c.board || c.pcb || c.parts.length === 0) return c
  const nets = pinsByNet(c)
  let best = c
  let least = WORTH * clutter(c)
  for (let start = 0; start < STARTS; start++) {
    const placed = cool(c.parts, nets, randomFrom(1000 + 77 * start))
    const { left, right, top, bottom } = sizeOf(placed)
    const [dx, dy] = [snap((left + right) / 2), snap((top + bottom) / 2)]
    const parts = placed.map((p) => ({ ...p, x: p.x - dx, y: p.y - dy }))
    // Broken wires look like good ones, so nobody should notice that something is wrong with them.
    const wires = c.wires.some((w) => w.fault) ? c.wires
      // Whatever is joined gets the same color.
      : nets.flatMap((net, color) => shortestWires([net.map(({ part, pin }) => ({ t: { part: parts[part].id, pin }, at: pinPosition(parts[part], pin) }))]).map((w) => ({ ...w, color: color % WIRE_COLORS })))
        .map((w, i) => ({ ...w, id: `w${i + 1}` }))
    const next: Circuit = { ...c, parts, wires }
    const value = clutter(next)
    if (value >= least) continue
    best = next
    least = value
  }
  return best
}
