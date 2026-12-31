import { holePosition } from './holes'
import type { Circuit, Part, Rotation } from './types'

/** Everything leans together: the table, the board, and every tilt switch on it. */

/** How far the goals make everything lean, as a share of a quarter turn. Negative is to the left. */
export const LEANS = { left: -0.8, level: 0, right: 0.8 } as const
export type Lean = keyof typeof LEANS

/** The ball rests on the contacts once they are this far down. That is 30° below the other end of the tube. */
const DOWN = 0.5

/** Which way a part with two legs points, from its first leg to its second one. Slanted legs count as the nearest straight way. */
export function facingOf({ pcb }: Pick<Circuit, 'pcb'>, { rot, holes, pads }: Part): Rotation {
  const spots = holes?.map(holePosition) ?? (pcb && pads?.map((p) => ({ x: p % pcb.cols, y: Math.floor(p / pcb.cols) })))
  if (!spots) return rot
  const [dx, dy] = [spots[1].x - spots[0].x, spots[1].y - spots[0].y]
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 180) : dy > 0 ? 90 : 270
}

/** Where the ball is in its tube, from −1 at the bare end to 1 at the contacts, which are at the second leg. */
export function ballIn(c: Pick<Circuit, 'pcb'>, part: Part): number {
  const lean = ((part.lean ?? 0) * Math.PI) / 2
  const facing = facingOf(c, part)
  // Seen from the picture, it is the way down that turns.
  const [across, down] = [Math.sin(lean), Math.cos(lean)]
  const pull = facing === 0 ? across : facing === 180 ? -across : facing === 90 ? down : -down
  return Math.max(-1, Math.min(1, pull / DOWN))
}

/** Leaning is not something one part does alone. */
export const setLean = (c: Circuit, to: number): Circuit => {
  const lean = Math.round(20 * Math.max(-1, Math.min(1, to))) / 20
  return c.parts.some((p) => p.type === 'tilt' && p.lean !== lean) ? { ...c, parts: c.parts.map((p) => (p.type === 'tilt' ? { ...p, lean } : p)) } : c
}

export const leanOf = (c: Circuit): number | undefined => c.parts.find((p) => p.type === 'tilt')?.lean

/** From level to the right, to the left, and back. */
export const nextLean = (lean: number) => (Math.abs(lean) < 0.3 ? LEANS.right : lean > 0 ? LEANS.left : LEANS.level)
