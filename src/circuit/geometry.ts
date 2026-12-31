import type { Circuit, Part, PartType, Pin, Point, Rotation, Terminal } from './types'

export const GRID = 20

interface PinSpec extends Point {
  /** Direction in which a wire naturally leaves the pin. */
  out: Point
}

interface Shape {
  pins: PinSpec[]
  /** Half size of the body, along and across the part's own x axis. */
  body: Point
  /** Half size including the pins. */
  reach: Point
}

const LEFT: Point = { x: -1, y: 0 }
const RIGHT: Point = { x: 1, y: 0 }
const UP: Point = { x: 0, y: -1 }
const DOWN: Point = { x: 0, y: 1 }

/** A pin at each end of the part's own x axis. */
const TWO_PINS: Shape = {
  pins: [{ x: -60, y: 0, out: LEFT }, { x: 60, y: 0, out: RIGHT }],
  body: { x: 52, y: 44 },
  reach: { x: 60, y: 44 },
}

/** Two rows of four pins, numbered as on a chip: from the lower left corner around it. */
const CHIP_PINS = (y: number): PinSpec[] => [
  ...[-60, -20, 20, 60].map((x) => ({ x, y, out: DOWN })),
  ...[60, 20, -20, -60].map((x) => ({ x, y: -y, out: UP })),
]

const SHAPES: Record<PartType, Shape> = {
  battery: TWO_PINS,
  lamp: TWO_PINS,
  switch: TWO_PINS,
  button: TWO_PINS,
  tilt: TWO_PINS,
  resistor: TWO_PINS,
  // The resistor lies between the ends on both sides, and the contact that the knob moves leaves at the bottom.
  potentiometer: {
    pins: [{ x: -60, y: 0, out: LEFT }, { x: 0, y: 60, out: DOWN }, { x: 60, y: 0, out: RIGHT }],
    body: { x: 52, y: 52 },
    reach: { x: 60, y: 60 },
  },
  sensor: TWO_PINS,
  thermistor: TWO_PINS,
  diode: TWO_PINS,
  led: TWO_PINS,
  display: { pins: CHIP_PINS(80), body: { x: 72, y: 72 }, reach: { x: 72, y: 80 } },
  timer: { pins: CHIP_PINS(80), body: { x: 72, y: 72 }, reach: { x: 72, y: 80 } },
  buzzer: TWO_PINS,
  speaker: TWO_PINS,
  motor: TWO_PINS,
  solar: TWO_PINS,
  capacitor: TWO_PINS,
  relay: {
    pins: [
      { x: -80, y: 40, out: LEFT },
      { x: 80, y: 40, out: RIGHT },
      { x: -80, y: -40, out: LEFT },
      { x: 80, y: -40, out: RIGHT },
      { x: 80, y: 0, out: RIGHT },
    ],
    body: { x: 72, y: 60 },
    reach: { x: 80, y: 60 },
  },
  // As in a schematic: the base on the left, the path that it controls from top to bottom.
  transistor: {
    pins: [{ x: 20, y: -60, out: UP }, { x: -60, y: 0, out: LEFT }, { x: 20, y: 60, out: DOWN }],
    body: { x: 52, y: 52 },
    reach: { x: 60, y: 60 },
  },
  // Square, because its display always stands upright.
  meter: {
    pins: [{ x: -80, y: 0, out: LEFT }, { x: 80, y: 0, out: RIGHT }],
    body: { x: 64, y: 64 },
    reach: { x: 80, y: 64 },
  },
}

export const shapeOf = (type: PartType): Shape => SHAPES[type]
export const pinsOf = (part: Part): Terminal[] => SHAPES[part.type].pins.map((_, pin) => ({ part: part.id, pin }))

function rotate({ x, y }: Point, rot: Rotation): Point {
  switch (rot) {
    case 0: return { x, y }
    case 90: return { x: -y || 0, y: x }
    case 180: return { x: -x || 0, y: -y || 0 }
    case 270: return { x: y, y: -x || 0 }
  }
}

export const isVertical = (part: Part) => part.rot === 90 || part.rot === 270

/** Direction pointing out of the part at the given pin. */
export const outward = (part: Part, pin: Pin): Point => rotate(SHAPES[part.type].pins[pin].out, part.rot)

export function pinPosition(part: Part, pin: Pin): Point {
  const p = rotate(SHAPES[part.type].pins[pin], part.rot)
  return { x: part.x + p.x, y: part.y + p.y }
}

/** A place on the bench as seen from the middle of a part that has not been turned. */
export const toPart = (part: Part, p: Point): Point => rotate({ x: p.x - part.x, y: p.y - part.y }, ((360 - part.rot) % 360) as Rotation)

export function terminalPosition(circuit: Circuit, t: Terminal): Point | null {
  const part = circuit.parts.find((p) => p.id === t.part)
  return part ? pinPosition(part, t.pin) : null
}

export const snap = (v: number) => Math.round(v / GRID) * GRID

export function halfExtents(part: Part, withPins = false): Point {
  const half = withPins ? SHAPES[part.type].reach : SHAPES[part.type].body
  return isVertical(part) ? { x: half.y, y: half.x } : half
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
