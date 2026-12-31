import type { Circuit } from '../circuit/types'

/** Short sounds that answer what somebody does. */
export type Cue = 'connect' | 'place' | 'remove' | 'fail' | 'win' | 'badge'

/** Each note: when it starts, how high it is, how long it takes to fade, both in seconds, and how loud it is. */
export type Note = [at: number, hz: number, fade: number, loudness: number]

export const NOTES: Record<Cue, Note[]> = {
  connect: [[0, 587, 0.05, 0.6], [0.06, 880, 0.08, 0.7]],
  place: [[0, 294, 0.06, 0.8]],
  remove: [[0, 440, 0.05, 0.6], [0.06, 294, 0.08, 0.6]],
  fail: [[0, 262, 0.12, 0.6], [0.13, 233, 0.2, 0.6]],
  win: [[0, 523, 0.12, 0.7], [0.1, 659, 0.12, 0.7], [0.2, 784, 0.12, 0.7], [0.3, 1047, 0.35, 0.8]],
  badge: [[0, 523, 0.1, 0.7], [0.11, 523, 0.1, 0.7], [0.22, 523, 0.1, 0.7], [0.33, 784, 0.25, 0.8], [0.55, 659, 0.12, 0.7], [0.66, 784, 0.12, 0.7], [0.77, 1047, 0.6, 0.9]],
}

/** All metal that somebody has laid: wires, or steps of copper lines. */
const metal = (c: Circuit) => (c.pcb ? c.pcb.copper.length : c.wires.length)
/** Where the legs are plugged in. On the table a part has no such place, and moving it changes nothing. */
const seats = (c: Circuit) => c.parts.map((p) => (p.holes ?? p.pads ?? []).join()).join(' ') + (c.board ? c.wires.map((w) => `${w.a.pin}-${w.b.pin}`).join() : '')

/** The sound for a change of the circuit, or null when nothing was joined, put down or taken away. */
export function cueFor(before: Circuit, after: Circuit): Cue | null {
  const [parts, lines] = [after.parts.length - before.parts.length, metal(after) - metal(before)]
  if (parts > 0) return 'place'
  if (parts < 0) return 'remove'
  if (lines !== 0) return lines > 0 ? 'connect' : 'remove'
  return seats(before) !== seats(after) ? 'place' : null
}
