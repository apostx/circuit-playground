import { parseCircuit } from './circuit/edit'
import type { Circuit } from './circuit/types'
import type { Lang } from './i18n'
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
export const wasIntroduced = (part: string) => readList('introduced').includes(part)
export const saveIntroduced = (part: string) => remember('introduced', part)

export const loadCircuit = (name: string): Circuit | null => parseCircuit(read(`circuit:${name}`))
export const saveCircuit = (name: string, circuit: Circuit) => write(`circuit:${name}`, circuit)

export function loadLang(): Lang {
  const saved = read('lang')
  if (saved === 'hu' || saved === 'en') return saved
  return navigator.language.toLowerCase().startsWith('hu') ? 'hu' : 'en'
}
export const saveLang = (lang: Lang) => write('lang', lang)

export const loadView = (): View => (read('view') === 'schematic' ? 'schematic' : 'picture')
export const saveView = (view: View) => write('view', view)

/** Breadboards start out see-through: what lies under the holes is the whole point. */
export const loadXray = () => read('xray') !== false
export const saveXray = (on: boolean) => write('xray', on)
