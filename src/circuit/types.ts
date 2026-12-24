export type PartType = 'battery' | 'lamp' | 'switch' | 'resistor' | 'led' | 'capacitor' | 'relay'
export type Rotation = 0 | 90 | 180 | 270
/** Index into the part's pins. Most parts have two. */
export type Pin = number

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
  /** Capacitors only, in microfarads. */
  uf?: number
  /** On a breadboard: the hole each leg is plugged into. `x`, `y` and `rot` then only place the part in the schematic. */
  holes?: number[]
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
  /** Built on a breadboard: parts have holes, and wires are jumpers from hole to hole. */
  board?: true
}

export interface Point {
  x: number
  y: number
}

export const PART_TYPES: PartType[] = ['battery', 'lamp', 'switch', 'resistor', 'led', 'capacitor', 'relay']
export const RESISTOR_VALUES = [10, 22, 47, 100, 220, 470, 1000]
export const DEFAULT_OHMS = 220
export const CAPACITOR_VALUES = [470, 1000, 2200, 4700, 10000]
export const DEFAULT_UF = 4700

/** Relay pins: the two ends of the coil, then the lever and the contacts it rests on and is pulled to. */
export const RELAY = { coilA: 0, coilB: 1, lever: 2, resting: 3, pulled: 4 }

export const EMPTY: Circuit = { parts: [], wires: [] }
export const EMPTY_BOARD: Circuit = { ...EMPTY, board: true }

/** Pin 0 is the + side of batteries, LEDs and capacitors. */
export const key = (t: Terminal) => `${t.part}.${t.pin}`
export const sameTerminal = (a: Terminal, b: Terminal) => a.part === b.part && a.pin === b.pin
