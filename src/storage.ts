import type { View } from './parts/art'

// Storage can be blocked or full. The page works without it, it just forgets.
const PREFIX = 'circuit-playground:'

export function read(name: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + name) ?? 'null')
  } catch {
    return null
  }
}

export function write(name: string, value: unknown) {
  try {
    if (value === undefined) localStorage.removeItem(PREFIX + name)
    else localStorage.setItem(PREFIX + name, JSON.stringify(value))
  } catch {
    // Nothing to do: progress lasts until the tab closes.
  }
}

export const readList = (name: string) => {
  const value = read(name)
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

const remember = (name: string, id: string) => {
  const list = readList(name)
  if (!list.includes(id)) write(name, [...list, id])
}

export const loadDone = () => readList('done')
/** Until the first chapter is done, only what it needs is on the screen. */
export const isNew = (done: string[]) => done.length < 4
export const saveDone = (id: string) => remember('done', id)
export const loadStars = () => readList('stars')
export const saveStar = (id: string) => remember('stars', id)
export const wasIntroduced = (part: string) => readList('introduced').includes(part)
export const saveIntroduced = (part: string) => remember('introduced', part)

/** How many circuits are repaired. The one on the workbench belongs to `circuits.ts`. */
export function loadRepaired(): number {
  const { count } = (read('repairs') ?? {}) as { count?: unknown }
  return Number.isInteger(count) && Number(count) > 0 ? Number(count) : 0
}
export const saveRepaired = (count: number) => write('repairs', { ...(read('repairs') ?? {}), count })

export const loadSound = () => read('sound') !== false
export const saveSound = (on: boolean) => write('sound', on)

export const loadVolts = () => read('volts') === true
export const saveVolts = (on: boolean) => write('volts', on)

/** For the certificate. It never leaves this device. */
export const NAME_LENGTH = 30
export const loadName = (): string => {
  const name = read('name')
  return typeof name === 'string' ? name.slice(0, NAME_LENGTH) : ''
}
export const saveName = (name: string) => write('name', name)

export const saveTheme = (theme: string) => write('theme', theme)

export const loadView = (): View => (read('view') === 'schematic' ? 'schematic' : 'picture')
export const saveView = (view: View) => write('view', view)

/** Breadboards start out see-through: what lies under the holes is the whole point. */
export const loadXray = () => read('xray') !== false
export const saveXray = (on: boolean) => write('xray', on)
