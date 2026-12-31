import { parseCircuit } from './circuit/edit'
import type { Circuit } from './circuit/types'
import { levels } from './levels/levels'
import type { Job } from './levels/workshop'
import type { View } from './parts/art'

// Storage can be blocked or full. The page works without it, it just forgets.
const PREFIX = 'circuit-playground:'

function read(name: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + name) ?? 'null')
  } catch {
    return null
  }
}

function write(name: string, value: unknown) {
  try {
    if (value === undefined) localStorage.removeItem(PREFIX + name)
    else localStorage.setItem(PREFIX + name, JSON.stringify(value))
  } catch {
    // Nothing to do: progress lasts until the tab closes.
  }
}

const readList = (name: string) => {
  const value = read(name)
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

const remember = (name: string, id: string) => {
  const list = readList(name)
  if (!list.includes(id)) write(name, [...list, id])
}

export const loadDone = () => readList('done')
export const saveDone = (id: string) => remember('done', id)
export const loadStars = () => readList('stars')
export const saveStar = (id: string) => remember('stars', id)
export const wasIntroduced = (part: string) => readList('introduced').includes(part)
export const saveIntroduced = (part: string) => remember('introduced', part)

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

export function loadRepairs(): Repairs {
  const { count, job } = (read('repairs') ?? {}) as { count?: unknown; job?: { level?: unknown; start?: unknown } }
  const start = parseCircuit(job?.start)
  const level = levels.find((l) => l.id === job?.level)
  // A level may have moved to another kind of board since then.
  const fits = start && level && !start.board === !level.start.board && !start.pcb === !level.start.pcb
  return { count: Number.isInteger(count) && Number(count) > 0 ? Number(count) : 0, job: fits ? { level: level.id, start } : null }
}
export const saveRepairs = (repairs: Repairs) => write('repairs', repairs)

export const loadSound = () => read('sound') !== false
export const saveSound = (on: boolean) => write('sound', on)

export const loadVolts = () => read('volts') === true
export const saveVolts = (on: boolean) => write('volts', on)

export const saveTheme = (theme: string) => write('theme', theme)

export const loadView = (): View => (read('view') === 'schematic' ? 'schematic' : 'picture')
export const saveView = (view: View) => write('view', view)

/** Breadboards start out see-through: what lies under the holes is the whole point. */
export const loadXray = () => read('xray') !== false
export const saveXray = (on: boolean) => write('xray', on)
