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
    localStorage.setItem(PREFIX + name, JSON.stringify(value))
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

export const saveTheme = (theme: string) => write('theme', theme)

export const loadView = (): View => (read('view') === 'schematic' ? 'schematic' : 'picture')
export const saveView = (view: View) => write('view', view)

/** Breadboards start out see-through: what lies under the holes is the whole point. */
export const loadXray = () => read('xray') !== false
export const saveXray = (on: boolean) => write('xray', on)
