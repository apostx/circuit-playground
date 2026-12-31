import type { Circuit } from '../circuit/types'
import { applyRow, evaluate, type Row } from './evaluate'
import type { Level } from './levels'
import { sameCircuit } from './match'
import { solutions } from './solutions'
import { arrange } from './workshop'

/** Values and knobs aside: another resistor is not another way. */
const plain = (c: Circuit): Circuit => ({ ...c, parts: c.parts.map((p) => ({ ...p, ohms: undefined, uf: undefined, knob: undefined })) })

/** A design of the level that works in another way than the learner's circuit, or null when there is none. */
export function otherWay(level: Level, circuit: Circuit): Circuit | null {
  const designs = solutions[level.id]?.(level) ?? []
  const other = designs.find((d) => !sameCircuit(plain(d), plain(circuit)))
  return other && designs.length > 1 ? arrange(level, other) : null
}

const lit = (row: Row) => [...(row.lamps ?? []), ...(row.leds ?? [])].filter((l) => l !== null && l !== 'dark').length + (row.buzzers ?? []).filter((b) => b !== 'silent').length + (row.motors ?? []).filter((m) => m !== 'still').length

/** The circuit in the state of the level in which most is going on. */
export function atWork(level: Level, circuit: Circuit): Circuit {
  if (level.rows.length === 0) return circuit
  const row = level.rows.reduce((best, r) => (lit(r) > lit(best) ? r : best))
  return applyRow(circuit, row, evaluate(circuit, level.rows, level.plan).roles)
}
