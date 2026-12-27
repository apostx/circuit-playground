import type { Circuit, Part, PartType, Point, Terminal } from './types'

/** A small breadboard: two rails along the top, then two halves of five rows with a trench between them. */
export const PITCH = 20
export const COLS = 14
const ROW_Y = [-130, -110, -70, -50, -30, -10, 10, 50, 70, 90, 110, 130]
export const ROWS = ROW_Y.length
const ROW_NAMES = '+-abcdefghij'

/** Holes are numbered row by row. Wire ends on a board use this name in place of a part. */
export const HOLE = '@'
/** The same for the ends of copper lines on a circuit board. */
export const COPPER = '#'
export const HOLES = ROWS * COLS

export const holeAt = (row: number, col: number) => row * COLS + col
export const rowOf = (hole: number) => Math.floor(hole / COLS)
export const colOf = (hole: number) => hole % COLS
export const isHole = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < HOLES
export const end = (hole: number): Terminal => ({ part: HOLE, pin: hole })

export const holePosition = (hole: number): Point => ({ x: (colOf(hole) - (COLS - 1) / 2) * PITCH, y: ROW_Y[rowOf(hole)] })

/** Names as printed on real boards: "+3" and "-3" on the rails, "a3" to "j14" on the halves. */
export const holeName = (hole: number) => `${ROW_NAMES[rowOf(hole)]}${colOf(hole) + 1}`
export const hole = (name: string) => holeAt(ROW_NAMES.indexOf(name[0]), Number(name.slice(1)) - 1)

/** Holes with the same strip name share one piece of metal under the plastic. */
export function stripOf(h: number): string {
  const row = rowOf(h)
  if (row < 2) return ROW_NAMES[row]
  return `${row < 7 ? 'top' : 'bottom'}${colOf(h)}`
}

export const STRIPS: ReadonlyMap<string, number[]> = (() => {
  const strips = new Map<string, number[]>()
  for (let h = 0; h < HOLES; h++) strips.set(stripOf(h), [...(strips.get(stripOf(h)) ?? []), h])
  return strips
})()

/** Parts with two rows of four stiff legs, and how many rows apart these are. They only fit across the trench. */
const STIFF: Partial<Record<PartType, number>> = { display: 5, timer: 1 }
export const isStiff = (type: PartType) => type in STIFF

/** Where every leg is as seen from the first one, in rows and columns. */
export type Offset = [rows: number, cols: number]
export const offsetsOf = ([first, ...rest]: number[]) => rest.map((h): Offset => [rowOf(h) - rowOf(first), colOf(h) - colOf(first)])
export const stiffOffsets = (type: PartType): Offset[] => {
  const rows = STIFF[type]!
  return [[0, 1], [0, 2], [0, 3], [-rows, 3], [-rows, 2], [-rows, 1], [-rows, 0]]
}

/** Whether stiff legs are in holes that they fit into, either way round. They stand in the middle, so on both sides equally many holes stay free. */
export function fitsStiff(type: PartType, holes: number[]): boolean {
  const rows = holes.map(rowOf)
  const [top, bottom] = [Math.min(...rows), Math.max(...rows)]
  const now = offsetsOf(holes)
  return top + bottom === ROWS + 1 && [1, -1].some((s) => stiffOffsets(type).every(([r, c], i) => now[i][0] === s * r && now[i][1] === s * c))
}

/** The holes under the case of a stiff part. Nothing else can go in there. */
export function holesUnder(type: PartType, holes: number[]): number[] {
  if (!isStiff(type)) return []
  const [rows, cols] = [holes.map(rowOf), holes.map(colOf)]
  const [top, bottom, left, right] = [Math.min(...rows), Math.max(...rows), Math.min(...cols), Math.max(...cols)]
  return Array.from({ length: Math.max(0, bottom - top - 1) * (right - left + 1) }, (_, i) =>
    holeAt(top + 1 + Math.floor(i / (right - left + 1)), left + (i % (right - left + 1))))
}
export const covered = (c: Circuit): Set<number> => new Set(c.parts.flatMap((p) => (p.holes ? holesUnder(p.type, p.holes) : [])))

/** Name of the electrical node a part's pin belongs to. */
export function pinNode(part: Part, pin: number): string {
  if (part.holes) return `${HOLE}${stripOf(part.holes[pin])}`
  const point = part.pads?.[pin] ?? part.tips?.[pin] ?? -1
  return point < 0 ? `${part.id}.${pin}` : `${COPPER}.${point}`
}
export const endNode = (t: Terminal) => (t.part === HOLE ? `${HOLE}${stripOf(t.pin)}` : `${t.part}.${t.pin}`)

/** Whatever is plugged into a hole: the leg of a part or one end of a jumper wire. */
export type Lead = { part: string; pin: number } | { wire: string; end: 'a' | 'b' }

export function plugged(c: Circuit): Map<number, Lead> {
  const map = new Map<number, Lead>()
  for (const p of c.parts) p.holes?.forEach((h, pin) => map.set(h, { part: p.id, pin }))
  for (const w of c.wires) {
    map.set(w.a.pin, { wire: w.id, end: 'a' })
    map.set(w.b.pin, { wire: w.id, end: 'b' })
  }
  return map
}
