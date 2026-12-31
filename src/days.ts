import { read, write } from './storage'

/** One circuit a day. Days are counted by the calendar on the wall, so a new one starts at midnight wherever somebody lives. */

const DAY = 864e5
/** Enough for a long row, and little enough to keep. */
const MOST = 400

export const dayOf = (date: Date) => Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY)
export const today = () => dayOf(new Date())

/** The seven days of the week that a day belongs to, from Monday on. The first day of all was a Thursday. */
export const weekOf = (day: number) => {
  const monday = day - ((day + 3) % 7)
  return Array.from({ length: 7 }, (_, i) => monday + i)
}

/** How many days in a row, up to today. As long as today is not over, yesterday is enough. */
export function rowOf(days: number[], day: number): number {
  const last = days.includes(day) ? day : day - 1
  let count = 0
  while (days.includes(last - count)) count++
  return count
}

export const loadDays = (): number[] => {
  const days = read('days')
  return Array.isArray(days) ? days.filter((d): d is number => Number.isInteger(d)) : []
}
export const saveDay = (day: number) => write('days', [...new Set([...loadDays(), day])].sort((a, b) => a - b).slice(-MOST))
