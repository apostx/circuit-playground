import { PART_TYPES, type Circuit } from '../circuit/types'
import { fromCode, toCode } from '../share'
import { evaluate } from './evaluate'
import { levels, type Level } from './levels'
import { NUMBERS } from './numbers'
import { breakable, type Job } from './workshop'

/** A puzzle is a level by its fixed number, and what somebody made of its circuit. */
export const toPuzzle = async (level: string, circuit: Circuit) => `${NUMBERS.indexOf(level)}.${await toCode(circuit)}`

/** Links come from anywhere: the circuit has to be one that can be built in this level. */
export async function fromPuzzle(code: string): Promise<Job | null> {
  const [, number, packed] = /^(\d{1,4})\.([\w-]+)$/.exec(code) ?? []
  const level = levels.find((l) => l.id === NUMBERS[Number(number)])
  const start = level ? await fromCode(packed) : null
  return level && start && belongs(level, start) ? { level: level.id, start } : null
}

/** The size of a circuit board, or nothing. */
const shape = ({ board, pcb }: Circuit) => (pcb ? `${pcb.cols} ${pcb.rows} ${pcb.sides}` : String(!!board))

function belongs({ start, stock }: Level, c: Circuit): boolean {
  const count = (type: string) => c.parts.filter((p) => p.type === type).length
  return shape(c) === shape(start) && PART_TYPES.every((type) => count(type) <= (stock[type] ?? 0))
}

/** What to break: the learner's own circuit if it works, otherwise a ready one. */
export const toBreak = (level: Level, own: Circuit | null): Circuit => (own && belongs(level, own) && evaluate(own, level.rows, level.plan).passed ? own : breakable(level))
