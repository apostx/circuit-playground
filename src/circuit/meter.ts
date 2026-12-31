import { type PartSim } from './simulate'
import { SHORT_AMPS } from './idle'
import type { Circuit, Part } from './types'

/** What a multimeter shows, exactly as on its display. Goals are written the same way. */
export type Reading = `${number} ${'V' | 'mA' | 'Ω' | 'kΩ'}`

/** The knob position in which a multimeter can show this. */
export const modeFor = (reading: Reading): Part['mode'] => (reading.endsWith('V') ? 'V' : reading.endsWith('A') ? 'A' : 'Ω')

/** The number behind a reading, in volts, milliamperes or ohms. */
export const amountOf = (reading: string): number => parseFloat(reading) * (reading.endsWith('kΩ') ? 1000 : 1)

/** The multimeters whose readings are worth a curve. A resistance does not change while the circuit runs, and more than two do not fit. */
export const recorded = (c: Circuit): Part[] => c.parts.filter((p) => p.type === 'meter' && p.mode !== 'Ω').slice(0, 2)

const round = (value: number, step: number) => Math.round(Math.round(value / step) * step * 100) / 100 || 0

/** What the display says. Two or three digits are enough for real parts, and they are easy to compare. */
export function display(part: Part, { volts, current, ohms }: PartSim): { digits: string; unit: string } {
  if (part.mode === 'Ω') {
    // Real multimeters show OL ("open line") too.
    if (!Number.isFinite(ohms)) return { digits: Number.isNaN(ohms) ? 'Err' : 'OL', unit: 'Ω' }
    return ohms >= 999.5 ? { digits: String(round(ohms / 1000, 0.01)), unit: 'kΩ' } : { digits: String(round(ohms, ohms >= 9.95 ? 1 : 0.1)), unit: 'Ω' }
  }
  if (part.mode !== 'A') return { digits: String(round(volts, 0.1)), unit: 'V' }
  if (Math.abs(current) > SHORT_AMPS) return { digits: 'MAX', unit: 'mA' }
  const milliamps = current * 1000
  const size = Math.abs(milliamps)
  return { digits: String(round(milliamps, size >= 99.5 ? 10 : size >= 9.95 ? 1 : 0.1)), unit: 'mA' }
}

export function readingOf(part: Part, sim: PartSim): string {
  const { digits, unit } = display(part, sim)
  return `${digits} ${unit}`
}
