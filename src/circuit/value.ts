import { CAPACITOR_VALUES, DEFAULT_OHMS, DEFAULT_POTENTIOMETER_OHMS, DEFAULT_UF, POTENTIOMETER_VALUES, RESISTOR_VALUES, type Part } from './types'

/** The adjustable value of a part and the steps it can take, or null for parts without one. */
export function valueOf(part: Part): { value: number; values: number[] } | null {
  if (part.type === 'resistor') return part.unmarked ? null : { value: part.ohms ?? DEFAULT_OHMS, values: RESISTOR_VALUES }
  if (part.type === 'potentiometer') return { value: part.ohms ?? DEFAULT_POTENTIOMETER_OHMS, values: POTENTIOMETER_VALUES }
  if (part.type === 'capacitor') return { value: part.uf ?? DEFAULT_UF, values: CAPACITOR_VALUES }
  return null
}
