import { NUMBERS } from './levels/numbers'

/** What somebody can take along to another device. Links carry it behind the #, as a server would be needed otherwise. */
export interface Progress {
  done: string[]
  /** How many circuits are repaired in the workshop. */
  repairs: number
}

export const PROGRESS = 'progress-'

/** Six levels in each character, which keeps the picture of the link coarse and easy to scan. */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const MOST_REPAIRS = 99_999

function pack(ids: string[]): string {
  const sixes = new Array<number>(Math.ceil(NUMBERS.length / 6)).fill(0)
  NUMBERS.forEach((id, i) => {
    if (ids.includes(id)) sixes[Math.floor(i / 6)] |= 1 << (i % 6)
  })
  return sixes.map((six) => LETTERS[six]).join('').replace(/A+$/, '')
}

const unpack = (text: string) => NUMBERS.filter((_, i) => (LETTERS.indexOf(text[Math.floor(i / 6)] ?? 'A') >> (i % 6)) & 1)

export const toProgress = ({ done, repairs }: Progress) => `${pack(done)}.${repairs}`

/** Links come from anywhere. Levels that this version does not know are left out. */
export function fromProgress(code: string): Progress | null {
  const [, levels, repairs] = /^([\w-]{0,200})\.(\d{1,5})$/.exec(code) ?? []
  if (levels === undefined) return null
  return { done: unpack(levels), repairs: Math.min(Number(repairs), MOST_REPAIRS) }
}

/** What a device does not know yet, or null when there is nothing. */
export function news(from: Progress, here: Progress): Progress | null {
  const done = from.done.filter((id) => !here.done.includes(id))
  return done.length > 0 || from.repairs > here.repairs ? { done, repairs: Math.max(from.repairs, here.repairs) } : null
}
