import { parseCircuit } from './circuit/edit'
import type { Circuit } from './circuit/types'
import { levels } from './levels/levels'
import type { Job } from './levels/workshop'
import { loadRepaired, read, readList, write } from './storage'

/** Whatever circuits somebody has left on this device. The map can do without them. */

export const loadCircuit = (name: string): Circuit | null => parseCircuit(read(`circuit:${name}`))
export const saveCircuit = (name: string, circuit: Circuit) => write(`circuit:${name}`, circuit)

/** A circuit that somebody wants to keep. */
export interface Kept {
  id: string
  name: string
  circuit: Circuit
}

export const MOST_KEPT = 24

export function loadShelf(): Kept[] {
  const list = read('shelf')
  return (Array.isArray(list) ? list : []).flatMap((entry) => {
    const { id, name, circuit } = (entry ?? {}) as { id?: unknown; name?: unknown; circuit?: unknown }
    const parsed = parseCircuit(circuit)
    return parsed && typeof id === 'string' ? [{ id, name: typeof name === 'string' ? name.slice(0, 24) : '', circuit: parsed }] : []
  }).slice(0, MOST_KEPT)
}
export const saveShelf = (kept: Kept[]) => write('shelf', kept)

/** Boards made from somebody's own circuits: the last ones are kept, each under the name of its circuit. */
const MOST_BOARDS = 12

export function openOwn(name: string, start: Circuit) {
  const names = [name, ...readList('boards').filter((other) => other !== name)]
  write('boards', names.slice(0, MOST_BOARDS))
  for (const old of names.slice(MOST_BOARDS)) write(`circuit:${old}`, undefined)
  // A later version of the page may lay out the same circuit on another board.
  const { pcb } = loadCircuit(name) ?? {}
  if (pcb && (pcb.cols !== start.pcb!.cols || pcb.rows !== start.pcb!.rows)) saveCircuit(name, start)
}

/** Puts a circuit on a bench of its own, unless exactly this one is there already and somebody has worked on it. */
export function openBench(name: string, key: string, circuit: Circuit) {
  if (read(`bench:${name}`) === key && loadCircuit(name)) return
  write(`bench:${name}`, key)
  saveCircuit(name, circuit)
}

/** The broken circuit on the workbench, and how many are repaired. */
export interface Repairs {
  count: number
  job: Job | null
}

/** A broken circuit from an earlier visit, unless its level has changed too much. */
function parseJob(value: unknown): Job | null {
  const { level: id, start: saved } = (value ?? {}) as { level?: unknown; start?: unknown }
  const start = parseCircuit(saved)
  const level = levels.find((l) => l.id === id)
  // A level may have moved to another kind of board since then.
  return start && level && !start.board === !level.start.board && !start.pcb === !level.start.pcb ? { level: level.id, start } : null
}

export const loadRepairs = (): Repairs => ({ count: loadRepaired(), job: parseJob((read('repairs') as { job?: unknown } | null)?.job) })
export const saveRepairs = (repairs: Repairs) => write('repairs', repairs)

/** The circuit of the day. */
export interface Daily {
  day: number
  job: Job
}
export function loadDaily(): Daily | null {
  const { day, job } = (read('today') ?? {}) as { day?: unknown; job?: unknown }
  const parsed = parseJob(job)
  return parsed && Number.isInteger(day) ? { day: Number(day), job: parsed } : null
}
export const saveDaily = (daily: Daily) => write('today', daily)
