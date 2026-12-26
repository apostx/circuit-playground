import { turnKnob } from '../circuit/edit'
import type { Circuit, Point } from '../circuit/types'
import type { View } from './art'

/** On the picture of a potentiometer: the middle line of the resistor, a half ring from the left end over the top to the right end. */
export const TRACK = 37
/** Half the width of the ring. */
export const TRACK_HALF = 5
export const CAP = 25
/** On the symbol: how far the arrow moves to either side of the middle. */
export const SLIDE = 24

/** The place on the resistor that the knob points at. */
export function contactAt(knob: number, r = TRACK): Point {
  const angle = Math.PI * (1 - knob)
  return { x: r * Math.cos(angle), y: -r * Math.sin(angle) }
}

/**
 * Whether a pointer on a potentiometer means its knob. Below the knob and at the corners there is enough left to move the part.
 * Points are relative to the middle of the part, as if it had not been turned.
 */
export function onKnob({ x, y }: Point, view: View): boolean {
  if (view === 'schematic') return Math.abs(x) <= 40 && y >= -22 && y <= 34
  const distance = Math.hypot(x, y)
  return distance <= CAP + 2 || (y <= 8 && distance <= TRACK + TRACK_HALF + 3)
}

/** Where a pointer turns the knob to: the knob always looks at it. `now` is where the knob points already. */
export function knobTowards({ x, y }: Point, view: View, now: number): number {
  if (view === 'schematic') return Math.max(0, Math.min(1, 0.5 + x / (2 * SLIDE)))
  if (Math.hypot(x, y) < 6) return now
  if (y <= 0) return 1 - Math.atan2(-y, x) / Math.PI
  // Below the knob it stays at the end that it has reached, instead of jumping from one end to the other.
  const end = x < 0 ? 0 : 1
  return Math.abs(end - now) > 0.5 ? now : end
}

/** Turns the knob of a potentiometer towards a pointer. */
export const turnTowards = (c: Circuit, id: string, at: Point, view: View): Circuit =>
  turnKnob(c, id, knobTowards(at, view, c.parts.find((p) => p.id === id)?.knob ?? 0.5))
