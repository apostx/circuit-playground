import { SHORT_AMPS, type PartSim } from './simulate'
import type { Part } from './types'

/** What a multimeter shows, exactly as on its display. Goals are written the same way. */
export type Reading = `${number} V` | `${number} mA`

/** Two or three digits are enough for real parts, and they are easy to compare. */
function digits(part: Part, { volts, current }: PartSim): string {
  if (part.mode !== 'A') return String(Math.round(volts * 10) / 10 || 0)
  if (Math.abs(current) > SHORT_AMPS) return 'MAX'
  const milliamps = current * 1000
  const size = Math.abs(milliamps)
  const step = size >= 99.5 ? 10 : size >= 9.95 ? 1 : 0.1
  return String(Math.round(Math.round(milliamps / step) * step * 10) / 10 || 0)
}

export const display = (part: Part, sim: PartSim) => ({ digits: digits(part, sim), unit: part.mode === 'A' ? 'mA' : 'V' })

export function readingOf(part: Part, sim: PartSim): string {
  const { digits, unit } = display(part, sim)
  return `${digits} ${unit}`
}
