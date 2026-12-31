import { holeName, holePosition } from '../circuit/holes'
import { runsOf, type Side } from '../circuit/pcb'
import type { Circuit, PartType } from '../circuit/types'
import type { Report } from '../levels/evaluate'
import type { Hint, Level } from '../levels/levels'
import { nextStep, type Step } from '../levels/steps'
import { stepText, ui } from '../texts'
import { placementOf } from './BoardView'

/** A hint as the page shows it: a short sentence, a hand on the bench, and the button to press after that. */
export interface Advice {
  text: string
  hand?: Hint
  tool?: string
  take?: PartType
  /** Where it belongs on somebody's own board. */
  holes?: number[]
  /** The side of the circuit board where it happens. */
  side?: Side
}

/** Nobody can grab a hole that lies under a part. */
export const clearHoles = (c: Circuit) => {
  const bodies = c.parts.map((p) => placementOf(p, c))
  return (hole: number) => {
    const at = holePosition(hole)
    return !bodies.some(({ body, half }) => Math.abs(at.x - body.x) <= half.x + 3 && Math.abs(at.y - body.y) <= half.y + 3)
  }
}

function show(c: Circuit, step: Step): Advice {
  const onPart = (id: string, text: string, tool: string): Advice => ({ text, tool, hand: { kind: 'part', id } })
  switch (step.kind) {
    case 'take':
      return { text: stepText.take, take: step.type, holes: step.holes }
    case 'remove':
      return onPart(step.part, stepText.remove, ui.remove)
    case 'flip':
      return onPart(step.part, stepText.flip, ui.flip)
    case 'turn':
      return onPart(step.part, stepText.turn, ui.rotate)
    case 'mode':
      return onPart(step.part, stepText.mode, ui.measure[step.mode])
    case 'value':
      return step.by > 0 ? onPart(step.part, stepText.larger, ui.more) : onPart(step.part, stepText.smaller, ui.less)
    case 'knob':
      return onPart(step.part, step.to < step.from ? stepText.left : stepText.right, ui.turnKnob)
    case 'cut':
      return {
        text: stepText.cut, tool: c.pcb ? ui.cutLine : c.board ? ui.pull : ui.cut, hand: { kind: 'wire', id: step.wire },
        ...(c.pcb && { side: runsOf(c).find((r) => r.id === step.wire)?.side }),
      }
    case 'connect':
      return { text: stepText.connect, hand: { kind: 'connect', from: [step.from.part, step.from.pin], to: [step.to.part, step.to.pin] } }
    case 'plug':
      return { text: step.lead ? stepText.leg : stepText.connect, hand: { kind: 'plug', from: holeName(step.from), to: holeName(step.to) } }
    case 'draw':
      return { text: step.again ? stepText.again : stepText.draw, hand: { kind: 'line', path: step.path }, side: step.side }
    case 'touch':
      return { text: stepText.touch, hand: { kind: 'touch', pin: step.pin, to: [step.to % c.pcb!.cols, Math.floor(step.to / c.pcb!.cols)] } }
    case 'move':
      return { text: stepText.move, hand: { kind: 'shift', id: step.part, by: step.by } }
  }
}

export function advise(level: Level, c: Circuit, { passed, failure, limit }: Pick<Report, 'passed' | 'failure' | 'limit'>): Advice {
  if (passed) return { text: stepText.test }
  // How to do it with less is the puzzle of a star, so there is only a thought to go on with.
  if (failure?.reason === 'tooMany' && limit?.what === 'wires') return { text: stepText.share }
  if (failure?.reason === 'tooMany' && limit?.what === 'copper') return { text: stepText.closer }
  const step = nextStep(level, c, clearHoles)
  return step ? show(c, step) : { text: stepText.restart, tool: ui.restart }
}
