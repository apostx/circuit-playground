import { AIR, checkPcb, draw, etch, freeSpots, netsOf, pointsOf, turnOf, type Side, type Spot } from './pcb'
import type { Circuit, Part, Pcb } from './types'

/** Lays out a circuit board for any circuit, so that there is always a solution that hints can lead to. */

/** From small to large, always with a second side for lines that cross. The first one is the board of free play. */
const SIZES: [number, number][] = [[13, 11], [15, 12], [17, 14], [19, 16], [20, 18], [22, 18]]
/** Parts may cover this much of a board. The rest is for lines, and for people who place them less tightly. The largest board has to hold more. */
const MOST_COVERED = 0.42
const FULL = 0.62
/** Layouts to try for each size, and how many good ones to choose from. */
const TRIES = 14
const CHOICES = 4

/** Always the same numbers, so that everybody gets the same board for the same circuit. */
function dice(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

type Spots = (part: Part) => Spot[]

const apart = (p: Spot, q: Spot, gap: number) => Math.abs(p.x - q.x) >= p.w + q.w + gap || Math.abs(p.y - q.y) >= p.h + q.h + gap

/** Puts one part after the other where the lines to its neighbours are shortest. */
function place(b: Pcb, plan: Circuit, spots: Spots, random: () => number, air: number): { parts: Part[]; crowded: number } | null {
  const nets = netsOf(plan)
  const at = new Map<number, { x: number; y: number }[]>()
  const done: { part: Part; spot: Spot }[] = []
  const put = (part: Part, spot: Spot) => {
    done.push({ part, spot })
    spot.pads.forEach((pad, pin) => {
      const net = nets.get(`${part.id}.${pin}`)
      if (net !== undefined) at.set(net, [...(at.get(net) ?? []), { x: pad % b.cols, y: Math.floor(pad / b.cols) }])
    })
  }
  const pinsOf = (part: Part) => [...nets].filter(([pin]) => pin.slice(0, pin.lastIndexOf('.')) === part.id).map(([pin, net]) => ({ pin: Number(pin.slice(pin.lastIndexOf('.') + 1)), net }))
  const left = plan.parts.map((part) => ({ part, pins: pinsOf(part), luck: random() }))
  while (left.length > 0) {
    // The battery first, then whatever has the most connections to what is there.
    const rank = ({ part, pins, luck }: (typeof left)[number]) => (part.type === 'battery' ? 100 : pins.filter((p) => at.has(p.net)).length / pins.length + 0.12 * pins.length + luck)
    left.sort((p, q) => rank(q) - rank(p))
    const { part, pins } = left.shift()!
    let best: Spot | null = null
    let least = Infinity
    for (const spot of spots(part)) {
      // A tilt switch only does the same when it points the same way.
      if (part.type === 'tilt' && turnOf(b, spot.pads) !== part.rot) continue
      if (done.some((d) => !apart(spot, d.spot, 0))) continue
      let cost = 0.15 * (Math.abs(spot.x) + Math.abs(spot.y)) + random() * 1.5
      for (const { pin, net } of pins) {
        const [x, y] = [spot.pads[pin] % b.cols, Math.floor(spot.pads[pin] / b.cols)]
        let near = Infinity
        for (const p of at.get(net) ?? []) near = Math.min(near, Math.abs(p.x - x) + Math.abs(p.y - y))
        if (near < Infinity) cost += near
      }
      if (cost >= least) continue
      for (const d of done) if (!apart(spot, d.spot, air)) cost += 12
      if (cost >= least) continue
      least = cost
      best = spot
    }
    if (!best) return null
    put(part, best)
  }
  const crowded = done.reduce((sum, d, i) => sum + done.slice(0, i).filter((e) => !apart(d.spot, e.spot, AIR)).length, 0)
  return { parts: plan.parts.map((part) => ({ ...part, pads: done.find((d) => d.part === part)!.spot.pads })), crowded }
}

/** The state of the search with the lowest cost comes out first. */
class Queue {
  private items: { state: number; cost: number }[] = []

  add(state: number, cost: number) {
    const { items } = this
    let i = items.length
    items.push({ state, cost })
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (items[parent].cost <= cost) break
      items[i] = items[parent]
      i = parent
    }
    items[i] = { state, cost }
  }

  next(): { state: number; cost: number } | undefined {
    const { items } = this
    const first = items[0]
    const last = items.pop()
    if (!last || items.length === 0) return first
    let i = 0
    for (;;) {
      let child = 2 * i + 1
      if (child >= items.length) break
      if (child + 1 < items.length && items[child + 1].cost < items[child].cost) child++
      if (items[child].cost >= last.cost) break
      items[i] = items[child]
      i = child
    }
    items[i] = last
    return first
  }
}

const ROUNDS = 24
const TURN = 0.4
/** Lines stay on the side with the parts while they can: a board with copper on one side is easier to make. */
const BELOW = 1.6

interface Line {
  side: Side
  path: number[]
}

/**
 * Finds a line for every connection. At first lines may share a place, but every round makes crowded places more
 * expensive, until each belongs to one connection only.
 */
function connect(b: Pcb, parts: Part[], plan: Circuit): Line[] | null {
  const nets = netsOf(plan)
  const n = pointsOf(b)
  const owner = new Map<number, number>()
  const pads = new Map<number, number[]>()
  for (const p of parts) {
    p.pads!.forEach((pad, pin) => {
      const net = nets.get(`${p.id}.${pin}`) ?? -1
      owner.set(pad, net)
      if (net >= 0) pads.set(net, [...(pads.get(net) ?? []), pad])
    })
  }
  const users = new Int32Array(2 * n)
  const past = new Float64Array(2 * n)
  const taken = new Map<number, { spots: Set<number>; lines: Line[] }>()
  const steps = [1, b.cols, -1, -b.cols]

  const route = (net: number, crowd: number) => {
    const [first, ...rest] = pads.get(net)!
    const tree = new Set([first, n + first])
    const open = new Set(rest)
    const lines: Line[] = []
    while (open.size > 0) {
      // A state is a place on one side, and the direction of the last step.
      const cost = new Float64Array(8 * n).fill(Infinity)
      const from = new Int32Array(8 * n).fill(-1)
      const queue = new Queue()
      for (const spot of tree) {
        for (let d = 0; d < 4; d++) {
          cost[spot * 4 + d] = 0
          queue.add(spot * 4 + d, 0)
        }
      }
      let end = -1
      for (let item = queue.next(); item; item = queue.next()) {
        const { state } = item
        if (item.cost > cost[state]) continue
        const [spot, heading] = [state >> 2, state & 3]
        const [side, point] = [spot >= n ? 1 : 0, spot % n]
        if (open.has(point)) {
          end = state
          break
        }
        for (let d = 0; d < 4; d++) {
          if (d === 0 && point % b.cols === b.cols - 1) continue
          if (d === 2 && point % b.cols === 0) continue
          const next = point + steps[d]
          if (next < 0 || next >= n) continue
          const holder = owner.get(next)
          if (holder !== undefined && holder !== net) continue
          const there = side * n + next
          const price = (side ? BELOW : 1) * (1 + past[there]) * (1 + crowd * users[there]) + (d === heading ? 0 : TURN)
          const total = item.cost + price
          const s = there * 4 + d
          if (total >= cost[s]) continue
          cost[s] = total
          from[s] = state
          queue.add(s, total)
        }
      }
      if (end < 0) return null
      const path: number[] = []
      for (let s = end; s >= 0; s = from[s]) path.unshift(s >> 2)
      for (const spot of path) tree.add(spot)
      const pad = path.at(-1)! % n
      open.delete(pad)
      // The metal in a pad joins both sides.
      tree.add(pad).add(n + pad)
      lines.push({ side: path[0] >= n ? 1 : 0, path: path.map((spot) => spot % n) })
    }
    return { spots: tree, lines }
  }

  for (let round = 0; round < ROUNDS; round++) {
    for (const net of pads.keys()) {
      for (const spot of taken.get(net)?.spots ?? []) users[spot]--
      const way = route(net, 0.6 * round)
      if (!way) return null
      taken.set(net, way)
      for (const spot of way.spots) users[spot]++
    }
    const crowded = users.reduce((sum, u, spot) => {
      if (u > 1) past[spot] += 0.7 * (u - 1)
      return sum + Math.max(0, u - 1)
    }, 0)
    if (crowded === 0) return [...taken.values()].flatMap((way) => way.lines)
  }
  return null
}

/** A finished circuit board for a plan, or null when it does not fit on any. */
export function designFor(plan: Circuit): Circuit | null {
  const random = dice(7)
  for (const [i, [cols, rows]] of SIZES.entries()) {
    const bare: Pcb = { cols, rows, sides: 2, copper: [] }
    const known = new Map<string, Spot[]>()
    const spots: Spots = ({ type }) => known.get(type) ?? known.set(type, freeSpots(bare, type)).get(type)!
    const covered = plan.parts.reduce((sum, p) => sum + 4 * (spots(p)[0]?.w ?? Infinity) * (spots(p)[0]?.h ?? 0), 0)
    if (covered > (i === SIZES.length - 1 ? FULL : MOST_COVERED) * cols * rows) continue
    let best: { circuit: Circuit; effort: number } | null = null
    for (let n = 0, good = 0; n < TRIES && good < CHOICES; n++) {
      const layout = place(bare, plan, spots, random, AIR * (1 + (n % 3) / 2))
      const lines = layout && connect(bare, layout.parts, plan)
      if (!lines) continue
      good++
      const effort = lines.reduce((sum, { side, path }) => sum + path.length * (side ? 4 : 1), 12 * layout.crowded)
      if (best && best.effort <= effort) continue
      const circuit = lines.reduce((c, { side, path }) => draw(c, side, path), etch(layout.parts, bare))
      const { rats, bridges } = checkPcb(circuit, plan)
      if (rats.length === 0 && bridges.length === 0) best = { circuit, effort }
    }
    if (best) return best.circuit
  }
  return null
}
