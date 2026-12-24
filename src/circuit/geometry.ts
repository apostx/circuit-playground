import type { Circuit, Part, Pin, Point, Rotation, Terminal } from './types'

export const GRID = 20
/** Every part is drawn along its own x axis with a pin at each end. */
export const PIN_OFFSET = 60
export const BODY = { halfLength: 52, halfWidth: 44 }

const UNIT: Record<Rotation, Point> = {
  0: { x: 1, y: 0 },
  90: { x: 0, y: 1 },
  180: { x: -1, y: 0 },
  270: { x: 0, y: -1 },
}

export const isVertical = (part: Part) => part.rot === 90 || part.rot === 270

/** Direction pointing out of the part at the given pin. */
export function outward(part: Part, pin: Pin): Point {
  const u = UNIT[part.rot]
  return pin === 1 ? u : { x: -u.x || 0, y: -u.y || 0 }
}

export function pinPosition(part: Part, pin: Pin): Point {
  const o = outward(part, pin)
  return { x: part.x + o.x * PIN_OFFSET, y: part.y + o.y * PIN_OFFSET }
}

export function terminalPosition(circuit: Circuit, t: Terminal): Point | null {
  const part = circuit.parts.find((p) => p.id === t.part)
  return part ? pinPosition(part, t.pin) : null
}

export const snap = (v: number) => Math.round(v / GRID) * GRID

export function halfExtents(part: Part, withPins = false): Point {
  const along = withPins ? PIN_OFFSET : BODY.halfLength
  return isVertical(part) ? { x: BODY.halfWidth, y: along } : { x: along, y: BODY.halfWidth }
}

/** True when two parts are so close that no wire could pass between them. */
export function tooClose(a: Part, b: Part): boolean {
  const ha = halfExtents(a, true)
  const hb = halfExtents(b, true)
  return Math.abs(a.x - b.x) < ha.x + hb.x + GRID && Math.abs(a.y - b.y) < ha.y + hb.y + GRID
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Nearest grid position that leaves room for wires on every side, searching outwards in rings. */
export function nearestFree(part: Part, others: Part[], bounds?: Box): Part {
  const inside = (p: Part) => {
    if (!bounds) return true
    const h = halfExtents(p, true)
    return (
      p.x - h.x >= bounds.x && p.x + h.x <= bounds.x + bounds.width &&
      p.y - h.y >= bounds.y && p.y + h.y <= bounds.y + bounds.height
    )
  }
  const x0 = snap(part.x)
  const y0 = snap(part.y)
  for (const mustFit of bounds ? [true, false] : [false]) {
    for (let ring = 0; ring < 40; ring++) {
      let best: Part | null = null
      let bestDistance = Infinity
      for (let i = -ring; i <= ring; i++) {
        for (let j = -ring; j <= ring; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue
          const candidate = { ...part, x: x0 + i * GRID, y: y0 + j * GRID }
          if (mustFit && !inside(candidate)) continue
          if (others.some((o) => tooClose(candidate, o))) continue
          const distance = Math.hypot(candidate.x - part.x, candidate.y - part.y)
          if (distance < bestDistance) {
            best = candidate
            bestDistance = distance
          }
        }
      }
      if (best) return best
    }
  }
  return { ...part, x: x0, y: y0 }
}

export function distanceToPath(p: Point, path: Point[]): number {
  let best = Infinity
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]
    const b = path[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    best = Math.min(best, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy))
  }
  return best
}
