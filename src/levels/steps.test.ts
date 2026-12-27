import { describe, expect, it } from 'vitest'
import { addToBoard, jump, plug, turnOnBoard } from '../circuit/board'
import { addPart, connect, flipPart, removePart, removeWire, setMode, stepValue, turnKnob } from '../circuit/edit'
import { HOLES } from '../circuit/holes'
import { addToPcb, cut, draw, extend, moveOnPcb, takeOff, touch, turnOnPcb, type Side } from '../circuit/pcb'
import { PART_TYPES, type Circuit } from '../circuit/types'
import { evaluate } from './evaluate'
import { levels, stockLeft, type Level } from './levels'
import { nextStep, type Step } from './steps'
import { clearHoles } from '../ui/advice'

/** How often every level is messed up. */
const ROUNDS = 5

const isSolved = (level: Level, c: Circuit) => evaluate(c, level.rows, level.plan).passed

/** Does what the hint shows, with the same functions that the benches use. */
function follow(level: Level, c: Circuit, step: Step): Circuit {
  const kept = level.start.parts.filter((p) => p.unmarked || p.tint)
  switch (step.kind) {
    case 'take':
      expect(stockLeft(level, c, step.type), `${level.id}: ${step.type}`).toBeGreaterThan(0)
      return c.pcb ? addToPcb(c, step.type, undefined, level.plan, kept) : c.board ? addToBoard(c, step.type, undefined, level.plan) : addPart(c, step.type, 0, -140, undefined, kept)
    case 'remove':
      return c.pcb ? takeOff(c, step.part) : removePart(c, step.part)
    case 'flip':
      return flipPart(c, step.part)
    case 'turn':
      return c.pcb ? turnOnPcb(c, step.part) : turnOnBoard(c, step.part)
    case 'cut':
      return c.pcb ? cut(c, step.wire) : removeWire(c, step.wire)
    case 'connect':
      return connect(c, step.from, step.to)
    case 'plug':
      if (!step.lead) expect(clearHoles(c)(step.from), `${level.id}: ${step.from}`).toBe(true)
      return step.lead ? plug(c, step.lead, step.to) : jump(c, step.from, step.to)
    case 'draw':
      return draw(c, step.side, step.path)
    case 'touch':
      return touch(c, step.part, step.pin, step.to)
    case 'move':
      return moveOnPcb(c, step.part, step.by.x, step.by.y)
    case 'mode':
      return setMode(c, step.part, step.mode)
    case 'value':
      return stepValue(c, step.part, step.by)
    case 'knob':
      return turnKnob(c, step.part, step.to)
  }
}

/** Follows the hints until there are none left. Then the circuit must do what the level asks for. */
function solve(level: Level, start: Circuit, limit: number) {
  const trail: string[] = []
  let c = start
  const next = () => nextStep(level, c, c.board && clearHoles(c))
  for (let step = next(); step; step = next()) {
    trail.push(JSON.stringify(step))
    const after = follow(level, c, step)
    if (after === c || trail.length > limit) throw new Error(`${level.id} gets stuck:\n${trail.join('\n')}\n${JSON.stringify(c)}`)
    c = after
  }
  expect(isSolved(level, c), `${level.id}:\n${trail.join('\n')}\n${JSON.stringify(c)}`).toBe(true)
}

/** The same numbers on every run. */
function dice(seed: number) {
  let state = seed
  return (sides: number) => {
    state = (state * 1103515245 + 12345) % 2147483648
    return Math.floor((state / 2147483648) * sides)
  }
}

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
