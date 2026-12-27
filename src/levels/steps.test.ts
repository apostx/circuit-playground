import { describe, it } from 'vitest'
import { jump, plug, turnOnBoard } from '../circuit/board'
import { connect, flipPart, removePart, removeWire } from '../circuit/edit'
import { HOLES } from '../circuit/holes'
import { cut, draw, extend, moveOnPcb, takeOff, touch, turnOnPcb, type Side } from '../circuit/pcb'
import { PART_TYPES, type Circuit } from '../circuit/types'
import { follow, solve } from './follow'
import { levels, stockLeft, type Level } from './levels'
import { dice } from './workshop'

/** How often every level is messed up. */
const ROUNDS = 5

/** Some edit that a learner could make anywhere, whether it helps or not. */
function fumble(level: Level, c: Circuit, roll: (sides: number) => number): Circuit {
  const pick = <T>(items: T[]): T | undefined => items[roll(items.length)]
  const part = pick(c.parts)
  const wire = pick(c.wires)
  const pins = c.parts.flatMap((p) => Array.from({ length: p.type === 'relay' ? 5 : p.type === 'transistor' || p.type === 'potentiometer' ? 3 : 2 }, (_, pin) => ({ part: p.id, pin })))
  const what = roll(8)
  if (what === 0 && wire) return c.pcb ? cut(c, wire.id) : removeWire(c, wire.id)
  if (what === 1 && part) return c.pcb ? takeOff(c, part.id) : removePart(c, part.id)
  if (what === 2 && part) {
    const { type } = part
    return ['transistor', 'potentiometer', 'relay'].includes(type) ? (c.pcb ? turnOnPcb(c, part.id) : c.board ? turnOnBoard(c, part.id) : c) : c.pcb && type !== 'battery' && !part.tips ? turnOnPcb(c, part.id) : flipPart(c, part.id)
  }
  if (what === 3) {
    const type = pick(PART_TYPES.filter((t) => stockLeft(level, c, t) > 0))
    return type ? follow(level, c, { kind: 'take', type }) : c
  }
  if (c.pcb) {
    if (part?.tips) return touch(c, part.id, roll(2), pick(c.parts.flatMap((p) => p.pads ?? []))!)
    const side = roll(c.pcb.sides) as Side
    const pads = c.parts.flatMap((p) => p.pads ?? [])
    if (part && what === 4) return moveOnPcb(c, part.id, 20 * (roll(9) - 4), 20 * (roll(9) - 4))
    return pads.length > 1 ? draw(c, side, extend(c, side, [pick(pads)!], pick(pads)!, () => false, 60)) : c
  }
  if (c.board) return part && what < 6 ? plug(c, { part: part.id, pin: roll(part.holes!.length) }, roll(HOLES)) : jump(c, roll(HOLES), roll(HOLES))
  return pins.length > 1 ? connect(c, pick(pins)!, pick(pins)!) : c
}

describe('hints', () => {
  for (const level of levels) {
    it(`${level.id}: lead from the start, and from any mess, to a solution`, () => {
      solve(level, level.start, 20)
      const roll = dice(level.id.length + 7)
      for (let round = 0; round < ROUNDS; round++) {
        let c = level.start
        for (let i = 0; i < 2 + round * 2; i++) c = fumble(level, c, roll)
        solve(level, c, 60)
      }
    })
  }
})
