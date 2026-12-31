/** For tests only: a learner who does nothing but follow the hints. */
import { expect } from 'vitest'
import { addToBoard, jump, plug, turnOnBoard } from '../circuit/board'
import { addPart, connect, flipPart, removePart, removeWire, rotatePart, setMode, stepValue, turnKnob } from '../circuit/edit'
import { addToPcb, cut, draw, moveOnPcb, takeOff, touch, turnOnPcb } from '../circuit/pcb'
import type { Circuit } from '../circuit/types'
import { clearHoles } from '../ui/advice'
import { evaluate } from './evaluate'
import { stockLeft, type Level } from './levels'
import { nextStep, type Step } from './steps'

const isSolved = (level: Level, c: Circuit) => evaluate(c, level.rows, level.plan, level.most).passed

/** Does what the hint shows, with the same functions that the benches use. */
export function follow(level: Level, c: Circuit, step: Step): Circuit {
  const kept = level.start.parts.filter((p) => p.unmarked || p.tint)
  switch (step.kind) {
    case 'take':
      expect(stockLeft(level, c, step.type), `${level.id}: ${step.type}`).toBeGreaterThan(0)
      return c.pcb ? addToPcb(c, step.type, undefined, level.plan, kept, step.holes) : c.board ? addToBoard(c, step.type, undefined, level.plan, step.holes) : addPart(c, step.type, 0, -140, undefined, kept)
    case 'remove':
      return c.pcb ? takeOff(c, step.part) : removePart(c, step.part)
    case 'flip':
      return flipPart(c, step.part)
    case 'turn':
      return c.pcb ? turnOnPcb(c, step.part) : c.board ? turnOnBoard(c, step.part) : rotatePart(c, step.part)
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
export function solve(level: Level, start: Circuit, limit: number) {
  const trail: string[] = []
  let c = start
  const next = () => nextStep(level, c, clearHoles)
  for (let step = next(); step; step = next()) {
    trail.push(JSON.stringify(step))
    const after = follow(level, c, step)
    if (after === c || trail.length > limit) throw new Error(`${level.id} gets stuck:\n${trail.join('\n')}\n${JSON.stringify(c)}`)
    c = after
  }
  expect(isSolved(level, c), `${level.id}:\n${trail.join('\n')}\n${JSON.stringify(c)}`).toBe(true)
  return trail.length
}
