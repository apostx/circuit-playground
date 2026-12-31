export type PartType = 'battery' | 'solar' | 'lamp' | 'switch' | 'button' | 'tilt' | 'resistor' | 'potentiometer' | 'sensor' | 'thermistor' | 'diode' | 'led' | 'display' | 'buzzer' | 'speaker' | 'motor' | 'capacitor' | 'relay' | 'transistor' | 'timer' | 'meter'
/** The colors of LEDs. */
export type Tint = 'red' | 'yellow' | 'green' | 'blue'
export type Rotation = 0 | 90 | 180 | 270
/** Index into the part's pins. Most parts have two. */
export type Pin = number

export interface Part {
  id: string
  type: PartType
  x: number
  y: number
  rot: Rotation
  /** Switches, and push buttons while someone presses them. */
  closed?: boolean
  /** Lamps only: the bulb is unscrewed from its socket. */
  out?: boolean
  /** Resistors, and potentiometers from one end to the other. */
  ohms?: number
  /** Resistors only: the value is not printed on it and cannot be changed, so it has to be measured. */
  unmarked?: boolean
  /** Potentiometers only: where the knob points, from 0 at the first end to 1 at the other one. */
  knob?: number
  /** Light sensors and solar cells: how much light falls on it, from 0 in the dark to 1 in sunshine. */
  shine?: number
  /** Heat sensors only: how hot it is, from 0 at 0 °C to 1 at 100 °C. */
  heat?: number
  /** Tilt switches only: how far everything leans, from −1 for a quarter turn to the left to 1 for one to the right. */
  lean?: number
  /** LEDs only. Without a color they are red. */
  tint?: Tint
  /** Capacitors only, in microfarads. */
  uf?: number
  /** Multimeters only: whether the knob is set to voltage, current or resistance. */
  mode?: 'V' | 'A' | 'Ω'
  /** Faults that cannot be seen, only measured: an empty battery and a bulb with a broken wire inside. */
  fault?: boolean
  /** On a breadboard: the hole each leg is plugged into. `x`, `y` and `rot` then only place the part in the schematic. */
  holes?: number[]
  /** On a circuit board: the grid point of the pad under each pin. */
  pads?: number[]
  /** Multimeters on a circuit board: the pad that each probe touches, or -1 when it lies beside the board. */
  tips?: number[]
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
  /** The metal inside is broken. Like the faults of parts, this cannot be seen, only measured. */
  fault?: boolean
}

/** A printed circuit board: a grid of points with copper between some neighbours. See `pcb.ts`. */
export interface Pcb {
  cols: number
  rows: number
  /** With two sides, lines can cross each other. */
  sides: 1 | 2
  copper: number[]
  /** Copper that is cracked. It looks fine but conducts nothing until someone draws over it. */
  cracks?: number[]
}

export interface Circuit {
  parts: Part[]
  wires: Wire[]
  /** Built on a breadboard: parts have holes, and wires are jumpers from hole to hole. */
  board?: true
  /** Built on a circuit board: parts have pads, and the wires follow from the copper. */
  pcb?: Pcb
}

export interface Point {
  x: number
  y: number
}

export const PART_TYPES: PartType[] = ['battery', 'solar', 'lamp', 'switch', 'button', 'tilt', 'resistor', 'potentiometer', 'sensor', 'thermistor', 'diode', 'led', 'display', 'buzzer', 'speaker', 'motor', 'capacitor', 'relay', 'transistor', 'timer', 'meter']
/** Relays do not fit the holes of a breadboard. */
export const BOARD_PARTS: PartType[] = PART_TYPES.filter((t) => t !== 'relay')
export const RESISTOR_VALUES = [10, 22, 47, 100, 220, 470, 1000, 2200, 4700, 10000]
export const DEFAULT_OHMS = 220
export const POTENTIOMETER_VALUES = [50, 100, 1000, 10000]
export const DEFAULT_POTENTIOMETER_OHMS = 50
/** The resistance of a light sensor in the dark and in sunshine. */
export const SENSOR_OHMS = { dark: 100_000, bright: 100 }
/** The resistance of a heat sensor at 0 °C and at 100 °C. */
export const THERMISTOR_OHMS = { cold: 10_000, hot: 100 }
/** The voltage at which an LED of each color lets 10 mA through. */
export const LED_VOLTS: Record<Tint, number> = { red: 1.9, yellow: 2.1, green: 2.4, blue: 3.1 }
export const TINTS = Object.keys(LED_VOLTS) as Tint[]
export const CAPACITOR_VALUES = [1, 10, 100, 470, 1000, 2200, 4700, 10000]
export const DEFAULT_UF = 4700

/** Relay pins: the two ends of the coil, then the lever and the contacts it rests on and is pulled to. */
export const RELAY = { coilA: 0, coilB: 1, lever: 2, resting: 3, pulled: 4 }

/** Transistor pins, in the order of the legs of a real one. */
export const TRANSISTOR = { collector: 0, base: 1, emitter: 2 }

/** The light bars of a number display: a at the top, then clockwise, and g in the middle. */
export const SEGMENTS = [...'abcdefg']
/** The pins of a number display: as on a chip, from the lower left corner around it. All bars share the way out to −. */
export const DISPLAY: Record<string, number> = { e: 0, d: 1, common: 2, c: 3, b: 4, a: 5, f: 6, g: 7 }
/** What a number display can show, and the bars for it. */
export const SIGNS: Record<string, string> = {
  0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
  A: 'abcefg', C: 'adef', E: 'adefg', F: 'aefg', H: 'bcefg', L: 'def', P: 'abefg', U: 'bcdef', '-': 'g', '': '',
}

/** The pins of a timer chip, numbered as on a real one: from the lower left corner around it. */
export const TIMER = { minus: 0, start: 1, out: 2, reset: 3, tune: 4, stop: 5, empty: 6, plus: 7 }

/** Potentiometer pins: the two ends of the resistor, and between them the contact that the knob moves along it. */
export const POTENTIOMETER = { first: 0, contact: 1, last: 2 }

/**
 * Every step towards the light takes away the same share of the resistance, as in a real light sensor.
 * Two digits, because that is what the page shows, and the multimeter must agree with it.
 */
export const sensorOhms = ({ shine = 1 }: Part): number =>
  Number((SENSOR_OHMS.dark * (SENSOR_OHMS.bright / SENSOR_OHMS.dark) ** shine).toPrecision(2))

/** The same for every degree. A real one of this size has 10 kΩ at 0 °C, 1 kΩ at 50 °C and 200 Ω at 100 °C. */
export const thermistorOhms = ({ heat = 0 }: Part): number =>
  Number((THERMISTOR_OHMS.cold * (THERMISTOR_OHMS.hot / THERMISTOR_OHMS.cold) ** heat).toPrecision(2))

export const EMPTY: Circuit = { parts: [], wires: [] }
export const EMPTY_BOARD: Circuit = { ...EMPTY, board: true }
export const EMPTY_PCB: Circuit = { ...EMPTY, pcb: { cols: 13, rows: 11, sides: 2, copper: [] } }

/** Parts with a + side, which is always pin 0. Into a diode, the current can only enter there. A motor turns right when it enters there. */
export const isPolar = (type: PartType) => ['battery', 'solar', 'diode', 'led', 'buzzer', 'motor', 'capacitor', 'meter'].includes(type)

export const key = (t: Terminal) => `${t.part}.${t.pin}`
export const sameTerminal = (a: Terminal, b: Terminal) => a.part === b.part && a.pin === b.pin
