export type PartType = 'battery' | 'lamp' | 'switch' | 'resistor' | 'led'
export type Rotation = 0 | 90 | 180 | 270
export type Pin = 0 | 1

export interface Part {
  id: string
  type: PartType
  x: number
  y: number
  rot: Rotation
  /** Switches only. */
  closed?: boolean
  /** Lamps only: the bulb is unscrewed from its socket. */
  out?: boolean
  /** Resistors only. */
  ohms?: number
}

export interface Terminal {
  part: string
  pin: Pin
}

export interface Wire {
  id: string
  a: Terminal
  b: Terminal
  color: number
}

export interface Circuit {
  parts: Part[]
  wires: Wire[]
}

export interface Point {
  x: number
  y: number
}

export const PART_TYPES: PartType[] = ['battery', 'lamp', 'switch', 'resistor', 'led']
export const RESISTOR_VALUES = [10, 22, 47, 100, 220, 470, 1000]
export const DEFAULT_OHMS = 220

export const EMPTY: Circuit = { parts: [], wires: [] }

/** Pin 0 is the battery's + side and the LED's anode. */
export const key = (t: Terminal) => `${t.part}.${t.pin}`
export const sameTerminal = (a: Terminal, b: Terminal) => a.part === b.part && a.pin === b.pin
