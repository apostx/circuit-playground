import { GRID, halfExtents, outward, pinPosition } from './geometry'
import { key, type Circuit, type Part, type Point, type Terminal } from './types'

export interface Routes {
  paths: Record<string, Point[]>
  /** Points where three or more branches of the same connection meet. */
  junctions: Point[]
}

const DIRS: Point[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
]
const MARGIN = 5
const COST = { bend: 1.6, sideExit: 4, share: 40, touch: 40, cross: 3 }

class Heap {
  private items: number[] = []
  private costs: number[] = []
  get size() {
    return this.items.length
  }
  push(item: number, cost: number) {
    const { items, costs } = this
    let i = items.length
    items.push(item)
    costs.push(cost)
    while (i > 0) {
      const up = (i - 1) >> 1
      if (costs[up] <= cost) break
      items[i] = items[up]
      costs[i] = costs[up]
      i = up
    }
    items[i] = item
    costs[i] = cost
  }
  pop(): [number, number] {
    const { items, costs } = this
    const top: [number, number] = [items[0], costs[0]]
    const item = items.pop()!
    const cost = costs.pop()!
    const n = items.length
    if (n > 0) {
      let i = 0
      for (;;) {
        let child = 2 * i + 1
        if (child >= n) break
        if (child + 1 < n && costs[child + 1] < costs[child]) child++
        if (costs[child] >= cost) break
        items[i] = items[child]
        costs[i] = costs[child]
        i = child
      }
      items[i] = item
      costs[i] = cost
    }
    return top
  }
}

function simplify(points: Point[]): Point[] {
  return points.filter((p, i) => {
    const a = points[i - 1]
    const b = points[i + 1]
    return !a || !b || !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y))
  })
}

/**
 * Draws every wire as right-angled steps on the grid. Wires go around parts, avoid running on top of
 * each other and prefer to leave a pin in its natural direction. The result never affects the circuit.
 */
export function route(circuit: Circuit): Routes {
  const paths: Routes['paths'] = {}
  if (circuit.wires.length === 0) return { paths, junctions: [] }

  const byId = new Map<string, Part>(circuit.parts.map((p) => [p.id, p]))
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of circuit.parts) {
    const h = halfExtents(p, true)
    minX = Math.min(minX, p.x - h.x)
    minY = Math.min(minY, p.y - h.y)
    maxX = Math.max(maxX, p.x + h.x)
    maxY = Math.max(maxY, p.y + h.y)
  }
  const originX = Math.floor(minX / GRID) - MARGIN
  const originY = Math.floor(minY / GRID) - MARGIN
  const cols = Math.ceil(maxX / GRID) + MARGIN - originX + 1
  const rows = Math.ceil(maxY / GRID) + MARGIN - originY + 1
  const cells = cols * rows
  const cellOf = (p: Point) => (Math.round(p.y / GRID) - originY) * cols + Math.round(p.x / GRID) - originX
  const pointOf = (cell: number): Point => ({
    x: ((cell % cols) + originX) * GRID,
    y: (Math.floor(cell / cols) + originY) * GRID,
  })

  const blocked = new Uint8Array(cells)
  for (const p of circuit.parts) {
    const h = halfExtents(p)
    for (let y = Math.ceil((p.y - h.y) / GRID); y * GRID <= p.y + h.y; y++) {
      for (let x = Math.ceil((p.x - h.x) / GRID); x * GRID <= p.x + h.x; x++) {
        blocked[(y - originY) * cols + x - originX] = 1
      }
    }
    blocked[cellOf(pinPosition(p, 0))] = 1
    blocked[cellOf(pinPosition(p, 1))] = 1
  }

  // Edges are stored on their left or upper cell: bit 1 = to the right, bit 2 = down.
  const usedEdges = new Uint8Array(cells)
  const usedCells = new Uint8Array(cells)
  const edgeOf = (from: number, dir: number): [number, number] =>
    dir === 0 ? [from, 1] : dir === 1 ? [from, 2] : dir === 2 ? [from - 1, 1] : [from - cols, 2]

  const best = new Float64Array(cells * 4)
  const previous = new Int32Array(cells * 4)
  const cellPaths = new Map<string, number[]>()

  for (const wire of circuit.wires) {
    const partA = byId.get(wire.a.part)
    const partB = byId.get(wire.b.part)
    if (!partA || !partB) continue
    const start = cellOf(pinPosition(partA, wire.a.pin))
    const goal = cellOf(pinPosition(partB, wire.b.pin))
    const exitDir = DIRS.findIndex((d) => {
      const o = outward(partA, wire.a.pin)
      return d.x === o.x && d.y === o.y
    })
    const entryDir = DIRS.findIndex((d) => {
      const o = outward(partB, wire.b.pin)
      return d.x === -o.x && d.y === -o.y
    })
    const goalX = goal % cols
    const goalY = Math.floor(goal / cols)
    const estimate = (cell: number) => Math.abs((cell % cols) - goalX) + Math.abs(Math.floor(cell / cols) - goalY)

    best.fill(Infinity)
    previous.fill(-1)
    const heap = new Heap()
    const relax = (from: number, cell: number, dir: number, cost: number) => {
      const x = (cell % cols) + DIRS[dir].x
      const y = Math.floor(cell / cols) + DIRS[dir].y
      if (x < 0 || y < 0 || x >= cols || y >= rows) return
      const next = y * cols + x
      if (blocked[next] && next !== goal) return
      const [edgeCell, bit] = edgeOf(cell, dir)
      let total = cost + 1
      if (usedEdges[edgeCell] & bit) total += COST.share
      if (next === goal) {
        if (dir !== entryDir) total += COST.sideExit
      } else if (usedCells[next]) total += COST.cross
      const state = next * 4 + dir
      if (total >= best[state]) return
      best[state] = total
      previous[state] = from
      heap.push(state, total + estimate(next))
    }
    for (let dir = 0; dir < 4; dir++) relax(-1, start, dir, dir === exitDir ? 0 : COST.sideExit)

    let end = -1
    while (heap.size > 0) {
      const [state, priority] = heap.pop()
      const cell = state >> 2
      const dir = state & 3
      if (priority > best[state] + estimate(cell) + 1e-9) continue
      if (cell === goal) {
        end = state
        break
      }
      for (let turn = 0; turn < 4; turn++) {
        if (turn === (dir + 2) % 4) continue
        const bend = turn === dir ? 0 : COST.bend + (usedCells[cell] ? COST.touch : 0)
        relax(state, cell, turn, best[state] + bend)
      }
    }

    let trail: number[]
    if (end >= 0) {
      trail = []
      for (let s = end; s >= 0; s = previous[s]) trail.push(s >> 2)
      trail.push(start)
      trail.reverse()
      for (let i = 1; i < trail.length; i++) {
        const step = trail[i] - trail[i - 1]
        const dir = step === 1 ? 0 : step === cols ? 1 : step === -1 ? 2 : 3
        const [edgeCell, bit] = edgeOf(trail[i - 1], dir)
        usedEdges[edgeCell] |= bit
        usedCells[trail[i]] = 1
      }
    } else {
      trail = [start, goal]
    }
    cellPaths.set(wire.id, trail)
    paths[wire.id] = simplify(trail.map(pointOf))
  }

  return { paths, junctions: findJunctions(circuit, cellPaths, pointOf) }
}

/** Connections made by wires alone. Two pins share a net when wires join them. */
export function nets(circuit: Circuit): (t: Terminal) => string {
  const parent = new Map<string, string>()
  const find = (k: string): string => {
    const up = parent.get(k)
    if (up === undefined || up === k) return k
    const top = find(up)
    parent.set(k, top)
    return top
  }
  for (const w of circuit.wires) parent.set(find(key(w.a)), find(key(w.b)))
  return (t) => find(key(t))
}

function findJunctions(circuit: Circuit, trails: Map<string, number[]>, pointOf: (c: number) => Point): Point[] {
  const netOf = nets(circuit)
  const branches = new Map<string, { cell: number; to: Set<number | string> }>()
  const add = (net: string, cell: number, to: number | string) => {
    const id = `${net}|${cell}`
    const entry = branches.get(id) ?? { cell, to: new Set() }
    entry.to.add(to)
    branches.set(id, entry)
  }
  for (const w of circuit.wires) {
    const trail = trails.get(w.id)
    if (!trail) continue
    const net = netOf(w.a)
    // The part's own lead counts as a branch at its pin.
    add(net, trail[0], 'part')
    add(net, trail[trail.length - 1], 'part')
    for (let i = 1; i < trail.length; i++) {
      add(net, trail[i - 1], trail[i])
      add(net, trail[i], trail[i - 1])
    }
  }
  return [...branches.values()].filter((b) => b.to.size >= 3).map((b) => pointOf(b.cell))
}
