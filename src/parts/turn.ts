import { turnKnob } from '../circuit/edit'
import type { Circuit, Point } from '../circuit/types'
import type { View } from './art'
import { knobTowards } from './knob'

/** Turns the knob of a potentiometer towards a pointer. */
export const turnTowards = (c: Circuit, id: string, at: Point, view: View): Circuit =>
  turnKnob(c, id, knobTowards(at, view, c.parts.find((p) => p.id === id)?.knob ?? 0.5))
