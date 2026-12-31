import type { Circuit, Part, PartType, Pcb, Pin, Point, Rotation, Tint, Wire } from '../circuit/types'
import { end, hole } from '../circuit/holes'
import { crack, draw, etch, extend, padsAt, pointAt } from '../circuit/pcb'
import type { InfoTopic } from '../texts'
import type { Most, Row } from './evaluate'

export type Hint =
  | { kind: 'connect'; from: [string, Pin]; to: [string, Pin] }
  | { kind: 'tray' }
  | { kind: 'wire'; id: string }
  /** A part to press, and what to do with it then. */
  | { kind: 'part'; id: string }
  /** A part to move. */
  | { kind: 'shift'; id: string; by: Point }
  /** On a breadboard: from one hole to another, for a leg or a new wire. */
  | { kind: 'plug'; from: string; to: string }
  /** On a circuit board: from one grid point to another. */
  | { kind: 'draw'; from: [number, number]; to: [number, number] }
  /** The same with every point on the way. */
  | { kind: 'line'; path: number[] }
  /** On a circuit board: from where a probe lies to a pad. */
  | { kind: 'touch'; pin: Pin; to: [number, number] }

export interface Level {
  id: string
  title: string
  /** The problem to solve, in one short sentence. The goal itself is shown in pictures. */
  task: string
  /** Why the solution works, shown after success. */
  learned: string
  start: Circuit
  /** Everything the learner may use, including the parts already on the bench. */
  stock: Partial<Record<PartType, number>>
  rows: Row[]
  /** Schematic to build from. A circuit board must have exactly its connections. */
  plan?: Circuit
  /** For a star: the circuit must not have more than this. */
  most?: Most
  /** Part explained before the first try, because it appears here for the first time. */
  introduces?: InfoTopic
  hint?: Hint
  /** What comes out of the tray, when it is not the usual value. */
  tray?: Part[]
  /** A new gesture is needed here, so the hand shows it after a test that fails. */
  shows?: boolean
  /** Solutions of a level that is not among those of the map. */
  designs?: Circuit[]
}

export interface Chapter {
  title: string
  /** What the badge for all of its levels shows: a part, or a sign. */
  badge: string
  levels: Level[]
}

export const part = (id: string, type: PartType, x: number, y: number, rot: Rotation = 0, extra: Partial<Part> = {}): Part => ({
  id, type, x, y, rot, ...extra,
})

/** Wires written as "b1.0 l1.0": pin 0 of b1 to pin 0 of l1. */
export function wires(...list: string[]): Wire[] {
  return list.map((entry, i) => {
    const [a, b] = entry.split(' ').map((end) => {
      const [id, pin] = end.split('.')
      return { part: id, pin: Number(pin) as Pin }
    })
    return { id: `w${i + 1}`, a, b, color: i % 5 }
  })
}

/** Jumper wires on a breadboard, written as "+3 a5": from the plus rail in column 3 to row a in column 5. */
export function jumpers(...list: string[]): Wire[] {
  return list.map((entry, i) => {
    const [a, b] = entry.split(' ').map((name) => end(hole(name)))
    return { id: `w${i + 1}`, a, b, color: i % 5 }
  })
}

/** Plugs parts into a breadboard. Each entry names the holes of one part, in the order of the parts. */
export const board = (parts: Part[], holes: string[], ...list: string[]): Circuit => ({
  parts: parts.map((p, i) => ({ ...p, holes: holes[i].split(' ').map(hole) })),
  wires: jumpers(...list),
  board: true,
})

/** Breaks a wire on the inside, where only a multimeter finds it. */
const withFault = (id: string, c: Circuit): Circuit => ({ ...c, wires: c.wires.map((w) => (w.id === id ? { ...w, fault: true } : w)) })

/** A grid point written as "3,0", by column and row. */
export const spot = (b: Pcb, name: string): number => {
  const [col, row] = name.split(',').map(Number)
  return pointAt(b, col, row)
}

/** The points of a line written as "3,0 3,4 7,4". */
const pathOf = (c: Circuit, text: string): number[] => {
  const [first, ...corners] = text.replace('_', '').split(' ').map((corner) => spot(c.pcb!, corner))
  return corners.reduce((path, corner) => extend(c, 0, path, corner, () => true), [first])
}

/** Copper lines from corner to corner. With a leading "_" they are on the bottom side. */
export const lines = (c: Circuit, ...list: string[]): Circuit =>
  list.reduce((sofar, text) => draw(sofar, text.startsWith('_') ? 1 : 0, pathOf(c, text)), c)

/** Breaks a line on the inside. */
const withCrack = (at: string, c: Circuit): Circuit => crack(c, 0, pathOf(c, at))

/**
 * Puts parts on a circuit board, in the order of the parts: "2 0" is the place of the first pad, "2 0 90" also turns the part.
 * For a multimeter these are the pads that its probes touch, as in "3,0 7,4", or "-" for a probe that lies beside the board.
 */
export function pcb([cols, rows, sides = 1]: [number, number, (1 | 2)?], parts: Part[], spots: string[], ...copper: string[]): Circuit {
  const bare: Pcb = { cols, rows, sides, copper: [] }
  const placed = parts.map((p, i) => {
    if (p.type === 'meter') return { ...p, tips: spots[i].split(' ').map((tip) => (tip === '-' ? -1 : spot(bare, tip))) }
    const [col, row, turn = 0] = spots[i].split(' ').map(Number)
    return { ...p, pads: padsAt(bare, p.type, col, row, turn as Rotation)! }
  })
  return lines(etch(placed, bare), ...copper)
}

const battery = part('b1', 'battery', -200, 0, 90)
const lampRight = part('l1', 'lamp', 200, 0, 90)

/** Without this, a capacitor across the switch would pass: the battery lights the LED through it while it fills. */
const NOT_YET: Row = { switches: [false], leds: ['dark'] }

const onOff: Row[] = [
  { switches: [false], lamps: ['dark'] },
  { switches: [true], lamps: ['lit'] },
]

// Schematics that become circuit boards
const LOOP: Circuit = { parts: [battery, lampRight], wires: wires('b1.0 l1.0', 'l1.1 b1.1') }
const PAIR: Circuit = {
  parts: [battery, part('l1', 'lamp', 20, 0, 90), part('l2', 'lamp', 200, 0, 90)],
  wires: wires('b1.0 l1.0', 'l1.0 l2.0', 'l1.1 b1.1', 'l2.1 l1.1'),
}
const SWITCHED: Circuit = {
  parts: [battery, part('s1', 'switch', 0, -140, 0, { closed: false }), lampRight],
  wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
}
const INDICATOR: Circuit = {
  parts: [
    battery, part('s1', 'switch', -80, -140, 0, { closed: false }), part('r1', 'resistor', 100, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90),
  ],
  wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
}
const CROSSED: Circuit = {
  parts: [
    battery, part('s1', 'switch', 0, -120, 0, { closed: false }), part('s2', 'switch', 0, 0, 0, { closed: false }),
    part('l1', 'lamp', 200, -40, 90), part('l2', 'lamp', 320, 60, 90),
  ],
  wires: wires('b1.0 s1.0', 'b1.0 s2.0', 's1.1 l1.0', 's2.1 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
}
const BLINKER: Circuit = {
  parts: [
    battery, part('k1', 'relay', -40, -80), part('r1', 'resistor', 120, -80, 90, { ohms: 22 }), part('l1', 'lamp', 240, 20, 90),
    part('c1', 'capacitor', -40, 60, 180, { uf: 4700 }),
  ],
  wires: wires('b1.0 k1.2', 'k1.3 r1.0', 'r1.1 k1.1', 'k1.0 b1.1', 'k1.4 l1.0', 'l1.1 b1.1', 'k1.1 c1.0', 'c1.1 k1.0'),
}
const FADER: Circuit = {
  parts: [
    battery, part('v1', 'potentiometer', 40, -100, 180, { ohms: 50, knob: 0.5 }), part('l1', 'lamp', -60, 40, 90), part('l2', 'lamp', 140, 40, 90),
  ],
  wires: wires('b1.0 v1.1', 'v1.2 l1.0', 'v1.0 l2.0', 'l1.1 b1.1', 'l2.1 l1.1'),
}
const DRIVER: Circuit = {
  parts: [
    part('b1', 'battery', -240, 0, 90), part('p1', 'button', -100, -120), part('r1', 'resistor', -20, 20, 0, { ohms: 1000 }),
    part('t1', 'transistor', 140, 20), part('l1', 'lamp', 160, -120, 90),
  ],
  wires: wires('b1.0 p1.0', 'p1.1 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
}
const ALARM: Circuit = {
  parts: [
    part('b1', 'battery', -240, 0, 90), part('r1', 'resistor', -80, -40, 0, { ohms: 1000 }), part('s1', 'switch', 20, 40, 90, { closed: true }),
    part('t1', 'transistor', 140, -40), part('l1', 'lamp', 160, -180, 90),
  ],
  wires: wires('b1.0 r1.0', 'r1.1 t1.1', 'r1.1 s1.0', 's1.1 b1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 s1.1'),
}
/** A street light with a knob for how early it turns on. */
const DUSK: Circuit = {
  parts: [
    part('b1', 'battery', -260, 0, 90), part('v1', 'potentiometer', -80, -100, 270, { ohms: 10_000, knob: 0.85 }), part('o1', 'sensor', -20, 80, 90, { shine: 1 }),
    part('t1', 'transistor', 120, -40), part('l1', 'lamp', 140, -180, 90),
  ],
  wires: wires('b1.0 v1.2', 'v1.2 l1.0', 'v1.1 t1.1', 'v1.1 o1.0', 'o1.1 b1.1', 'l1.1 t1.0', 't1.2 o1.1'),
}
/** The sensor lies beside the LED and takes the current away from it in the light. */
const NIGHT: Circuit = {
  parts: [
    battery, part('r1', 'resistor', -40, -140, 0, { ohms: 220 }), part('o1', 'sensor', 80, 0, 90, { shine: 1 }), part('d1', 'led', 240, 0, 90),
  ],
  wires: wires('b1.0 r1.0', 'r1.1 o1.0', 'o1.0 d1.0', 'o1.1 b1.1', 'd1.1 o1.1'),
}
/** The part between + and B turns the transistor on, the part between B and − turns it off. */
const divided = (above: Part, below: Part, load: Part): Circuit => ({
  parts: [
    part('b1', 'battery', -240, 0, 90), { ...above, x: -60, y: -100, rot: 90 }, { ...below, x: -60, y: 100, rot: 90 },
    part('t1', 'transistor', 120, -40), { ...load, x: 140, y: -180, rot: 90 },
  ],
  wires: wires(
    `b1.0 ${above.id}.0`, `${above.id}.0 ${load.id}.0`, `${above.id}.1 t1.1`, `${above.id}.1 ${below.id}.0`, `${below.id}.1 b1.1`,
    `${load.id}.1 t1.0`, `t1.2 ${below.id}.1`,
  ),
})
const R1 = part('r1', 'resistor', 0, 0, 0, { ohms: 1000 })
const O1 = part('o1', 'sensor', 0, 0, 0, { shine: 1 })
const STREET = divided(R1, O1, part('l1', 'lamp', 0, 0))
const FAN = divided(O1, R1, part('e1', 'motor', 0, 0))
/** Once the light is gone, the relay bridges the transistor and holds itself. */
const BARRIER: Circuit = {
  parts: [
    part('b1', 'battery', -320, 0, 90), { ...R1, x: -180, y: -100, rot: 90 }, { ...O1, x: -180, y: 60, rot: 90 },
    part('t1', 'transistor', -40, -40), part('k1', 'relay', 140, -80, 90), part('l1', 'lamp', -20, -180, 90),
  ],
  wires: wires(
    'b1.0 r1.0', 'r1.1 t1.1', 'r1.1 o1.0', 'o1.1 b1.1', 'r1.0 l1.0', 'l1.1 t1.0', 'l1.0 k1.0', 'k1.1 t1.0', 't1.0 k1.2', 'k1.4 t1.2', 't1.2 o1.1',
  ),
}
/** The diode keeps the charge of the day in the capacitor. */
const SAVED: Circuit = {
  parts: [
    part('y1', 'solar', -300, 0, 90, { shine: 1 }), part('g1', 'diode', -160, -140), part('c1', 'capacitor', 0, 0, 90, { uf: 10_000 }),
    part('r1', 'resistor', 140, -140, 0, { ohms: 470 }), part('d1', 'led', 280, 0, 90),
  ],
  wires: wires('y1.0 g1.0', 'g1.1 c1.0', 'c1.0 r1.0', 'r1.1 d1.0', 'd1.1 c1.1', 'c1.1 y1.1'),
}
/** By day, the solar cell pulls the base below zero. */
const GARDEN: Circuit = {
  parts: [
    part('b1', 'battery', -300, 0, 90), part('r1', 'resistor', -140, -100, 90, { ohms: 1000 }), part('y1', 'solar', -140, 100, 270, { shine: 1 }),
    part('t1', 'transistor', 60, 40), part('r2', 'resistor', 80, -240, 90, { ohms: 100 }), part('d1', 'led', 80, -100, 90),
  ],
  wires: wires('b1.0 r1.0', 'r1.1 t1.1', 't1.1 y1.1', 'y1.0 b1.1', 'b1.0 r2.0', 'r2.1 d1.0', 'd1.1 t1.0', 't1.2 b1.1'),
}
/** Two sources for one fan, and a diode for each of them. */
const BACKUP: Circuit = {
  parts: [
    part('b1', 'battery', -240, 0, 90), part('g1', 'diode', -120, -240), part('y1', 'solar', 0, 0, 90, { shine: 1 }), part('g2', 'diode', 120, -140), part('e1', 'motor', 260, 0, 90),
  ],
  wires: wires('b1.0 g1.0', 'g1.1 e1.0', 'y1.0 g2.0', 'g2.1 e1.0', 'e1.1 y1.1', 'y1.1 b1.1'),
}
/** Heat opens the transistor. From then on the relay takes the buzzer to − by itself. */
const FIRE: Circuit = {
  parts: [
    part('b1', 'battery', -320, 0, 90), part('h1', 'thermistor', -180, -100, 90, { heat: 0 }), { ...R1, x: -180, y: 60, rot: 90, ohms: 220 },
    part('t1', 'transistor', -40, -40), part('k1', 'relay', 140, -80, 90), part('z1', 'buzzer', -20, -180, 90),
  ],
  wires: wires(
    'b1.0 h1.0', 'h1.1 t1.1', 'h1.1 r1.0', 'r1.1 b1.1', 'h1.0 z1.0', 'z1.1 t1.0', 'z1.0 k1.0', 'k1.1 t1.0', 't1.0 k1.2', 'k1.4 t1.2', 't1.2 r1.1',
  ),
}
/** The timer chip fills and empties the capacitor through its own out leg. */
const BEEPER: Circuit = {
  parts: [
    part('b1', 'battery', -280, 0, 90), part('u1', 'timer', -80, 0), part('r1', 'resistor', 80, 0, 90, { ohms: 220 }),
    part('c1', 'capacitor', 180, 0, 90, { uf: 2200 }), part('z1', 'buzzer', 280, 0, 90),
  ],
  wires: wires('b1.0 u1.7', 'u1.7 u1.3', 'b1.1 u1.0', 'u1.5 u1.1', 'u1.5 r1.0', 'r1.0 c1.0', 'u1.2 r1.1', 'r1.1 z1.0', 'c1.1 z1.1', 'z1.1 b1.1'),
}
/** C and H share two bars. The contacts of the relay give the current to the other ones. */
const C_OR_H: Circuit = {
  parts: [
    part('b1', 'battery', -300, 60, 90), part('k1', 'relay', -120, -100), part('s1', 'switch', -120, 80, 180, { closed: false }), part('n1', 'display', 180, 0),
  ],
  wires: wires(
    'b1.0 k1.0', 'b1.0 k1.2', 'k1.1 s1.0', 's1.1 b1.1', 'b1.1 n1.2', 'b1.0 n1.0', 'b1.0 n1.6',
    'k1.3 n1.5', 'k1.3 n1.1', 'k1.4 n1.7', 'k1.4 n1.4', 'k1.4 n1.3',
  ),
}
/** While the capacitor fills up, no current flows into the transistor. */
const FRIDGE: Circuit = {
  parts: [
    part('b1', 'battery', -280, 40, 90), part('o1', 'sensor', -160, -100, 0, { shine: 0 }), part('r1', 'resistor', -20, -40, 0, { ohms: 1000 }),
    part('c1', 'capacitor', 40, 60, 90, { uf: 10_000 }), part('r2', 'resistor', 120, 60, 90, { ohms: 1000 }),
    part('t1', 'transistor', 220, -40), part('z1', 'buzzer', 240, -180, 90),
  ],
  wires: wires(
    'b1.0 o1.0', 'o1.1 r1.0', 'r1.1 t1.1', 'r1.1 c1.0', 'c1.0 r2.0', 'c1.1 b1.1', 'r2.1 c1.1', 'o1.0 z1.0', 'z1.1 t1.0', 't1.2 r2.1',
  ),
}
/** One press closes the relay. From then on, the relay holds itself. */
const BURGLAR: Circuit = {
  parts: [
    part('b1', 'battery', -300, 0, 90), part('s1', 'switch', -200, -140, 0, { closed: true }), part('p1', 'button', -60, -20, 90),
    part('k1', 'relay', 100, -20, 90), part('z1', 'buzzer', 260, 60, 90),
  ],
  wires: wires('b1.0 s1.0', 's1.1 p1.0', 'p1.0 k1.2', 'p1.1 k1.0', 'k1.4 k1.0', 'k1.0 z1.0', 'k1.1 b1.1', 'z1.1 k1.1'),
}
/** Two transistors that switch each other off, over and over. */
const TURNS: Circuit = {
  parts: [
    part('b1', 'battery', -360, 0, 90), part('r1', 'resistor', -220, -140, 90, { ohms: 1000 }), part('l1', 'lamp', -120, -140, 90),
    part('r2', 'resistor', 60, -140, 90, { ohms: 1000 }), part('l2', 'lamp', 160, -140, 90),
    part('c1', 'capacitor', -40, -20, 0, { uf: 470 }), part('c2', 'capacitor', -40, 60, 180, { uf: 470 }),
    part('t1', 'transistor', -140, 140), part('t2', 'transistor', 140, 140),
  ],
  wires: wires(
    'b1.0 r1.0', 'r1.0 l1.0', 'l1.0 r2.0', 'r2.0 l2.0', 'r1.1 t1.1', 'l1.1 t1.0', 'r2.1 t2.1', 'l2.1 t2.0',
    't1.0 c1.0', 'c1.1 t2.1', 't2.0 c2.0', 'c2.1 t1.1', 't1.2 b1.1', 't2.2 t1.2',
  ),
}

/** The same pair of transistors with a buzzer in place of the second lamp. */
const TRUCK: Circuit = {
  parts: [
    part('b1', 'battery', -380, 0, 90), part('r1', 'resistor', -240, -140, 90, { ohms: 1000 }), part('l1', 'lamp', -120, -140, 90),
    part('r2', 'resistor', 40, -140, 90, { ohms: 1000 }), part('z1', 'buzzer', 160, -140, 90),
    part('c1', 'capacitor', -40, -20, 0, { uf: 1000 }), part('c2', 'capacitor', -40, 80, 180, { uf: 1000 }),
    part('t1', 'transistor', -140, 180), part('t2', 'transistor', 140, 180),
  ],
  wires: TURNS.wires.map((w) => ({ ...w, a: w.a.part === 'l2' ? { ...w.a, part: 'z1' } : w.a, b: w.b.part === 'l2' ? { ...w.b, part: 'z1' } : w.b })),
}

export const chapters: Chapter[] = [
  {
    title: 'First circuits',
    badge: 'battery',
    levels: [
      {
        id: 'first-light',
        title: 'Light the lamp',
        task: 'Connect the second wire.',
        learned: 'Current only flows when the circuit is closed all the way around.',
        start: { parts: [battery, lampRight], wires: wires('b1.0 l1.0') },
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
        hint: { kind: 'connect', from: ['b1', 1], to: ['l1', 1] },
      },
      {
        id: 'full-loop',
        title: 'Two wires',
        task: 'Connect the lamp to both ends of the battery.',
        learned: 'Current leaves the battery at + and comes back at −.',
        start: { parts: [battery, part('l1', 'lamp', 100, -140)], wires: [] },
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
      },
      {
        id: 'wrong-end',
        title: 'Wrong connection',
        task: 'Repair the circuit so the lamp lights up.',
        learned: 'Both wires were connected to +. The current also needs a way back to −.',
        start: { parts: [battery, lampRight], wires: wires('b1.0 l1.0', 'l1.1 b1.0') },
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
        hint: { kind: 'wire', id: 'w2' },
      },
      {
        id: 'short-circuit',
        title: 'Hot battery',
        task: 'Remove the wire that overheats the battery.',
        learned: 'That was a short circuit: the current flowed through the extra wire, not through the lamp.',
        start: { parts: [battery, lampRight], wires: wires('b1.0 l1.0', 'l1.1 b1.1', 'l1.0 l1.1') },
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
      },
    ],
  },
  {
    title: 'Switches',
    badge: 'switch',
    levels: [
      {
        id: 'switch',
        title: 'On and off',
        task: 'Add a switch that turns the lamp on and off.',
        learned: 'An open switch is a gap in the circuit, so the current stops.',
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, switch: 1 },
        rows: onOff,
        introduces: 'switch',
        hint: { kind: 'tray' },
      },
      {
        id: 'bypass',
        title: 'Always on',
        task: 'Make the switch turn this lamp off.',
        learned: 'The current bypassed the open switch through the extra wire.',
        start: {
          parts: [battery, part('s1', 'switch', 0, -140, 0, { closed: false }), lampRight],
          wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1', 's1.0 s1.1'),
        },
        stock: { battery: 1, lamp: 1, switch: 1 },
        rows: onOff,
      },
      {
        id: 'both',
        title: 'Two switches',
        task: 'Light the lamp only if both switches are closed.',
        learned: 'The switches are in one path, so each of them can stop the current.',
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, switch: 2 },
        rows: [
          { switches: [true, false], lamps: ['dark'] },
          { switches: [false, true], lamps: ['dark'] },
          { switches: [true, true], lamps: ['lit'] },
        ],
      },
      {
        id: 'either',
        title: 'Either switch',
        task: 'Each switch must light the lamp on its own.',
        learned: 'The switches are in two separate paths, so one closed switch is enough.',
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, switch: 2 },
        rows: [
          { switches: [false, false], lamps: ['dark'] },
          { switches: [true, false], lamps: ['lit'] },
          { switches: [false, true], lamps: ['lit'] },
        ],
      },
    ],
  },
  {
    title: 'Two lamps',
    badge: 'lamp',
    levels: [
      {
        id: 'series',
        title: 'Only together',
        task: 'Unscrew one bulb, and the other must go out, too.',
        learned: 'Both lamps are connected in one path. A gap at one lamp stops the current for both.',
        start: { parts: [battery, part('l1', 'lamp', 20, -140), part('l2', 'lamp', 200, 0, 90)], wires: [] },
        stock: { battery: 1, lamp: 2 },
        rows: [
          { lamps: ['dim', 'dim'] },
          { out: [0], lamps: [null, 'dark'] },
          { out: [1], lamps: ['dark', null] },
        ],
      },
      {
        id: 'parallel',
        title: 'Two bright lamps',
        task: 'Unscrew one bulb, and the other must stay bright.',
        learned: 'Each lamp now has its own path from + to −.',
        start: { parts: [battery, part('l1', 'lamp', 20, 0, 90), part('l2', 'lamp', 200, 0, 90)], wires: [] },
        stock: { battery: 1, lamp: 2 },
        rows: [
          { lamps: ['bright', 'bright'] },
          { out: [0], lamps: [null, 'bright'] },
          { out: [1], lamps: ['bright', null] },
        ],
      },
      {
        id: 'own-switch',
        title: 'Two lamp switches',
        task: 'Give each lamp its own switch.',
        learned: 'A switch only controls the path it is in.',
        start: { parts: [battery, part('l1', 'lamp', 200, -120), part('l2', 'lamp', 200, 20)], wires: wires('l1.1 b1.1', 'l2.1 b1.1') },
        stock: { battery: 1, lamp: 2, switch: 2 },
        rows: [
          { switches: [true, false], lamps: ['lit', 'dark'] },
          { switches: [false, true], lamps: ['dark', 'lit'] },
          { switches: [true, true], lamps: ['lit', 'lit'] },
        ],
      },
      {
        id: 'main-switch',
        title: 'Main switch',
        task: 'One of the switches must turn off both lamps.',
        learned: 'A switch in the shared path controls everything behind it.',
        start: { parts: [battery, part('l1', 'lamp', 200, -120), part('l2', 'lamp', 200, 20)], wires: wires('l1.1 b1.1', 'l2.1 b1.1') },
        stock: { battery: 1, lamp: 2, switch: 2 },
        rows: [
          { switches: [true, false], lamps: ['lit', 'dark'] },
          { switches: [false, true], lamps: ['dark', 'dark'] },
          { switches: [true, true], lamps: ['lit', 'lit'] },
        ],
      },
    ],
  },
  {
    title: 'Resistors and LEDs',
    badge: 'resistor',
    levels: [
      {
        id: 'dimmer',
        title: 'Dim light',
        task: 'Make the lamp glow, but only dimly.',
        learned: 'A resistor reduces the current, so the lamp gives less light.',
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, resistor: 1 },
        rows: [{ lamps: ['dim'] }],
        introduces: 'resistor',
        hint: { kind: 'tray' },
        tray: [part('r1', 'resistor', 0, -140, 0, { ohms: 22 })],
      },
      {
        id: 'one-way',
        title: 'Dark LED',
        task: 'Make the LED light up.',
        learned: 'Current passes through an LED in only one direction: from + to −.',
        start: {
          parts: [battery, part('r1', 'resistor', 0, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 270)],
          wires: wires('b1.0 r1.0', 'r1.1 d1.1', 'd1.0 b1.1'),
        },
        stock: { battery: 1, resistor: 1, led: 1 },
        rows: [{ leds: ['lit'] }],
        introduces: 'led',
        shows: true,
      },
      {
        id: 'save-led',
        title: 'Too much current',
        task: 'Protect the LED. It gets too much current.',
        learned: 'The resistor limits the current, so the LED is not damaged.',
        start: {
          parts: [battery, part('d1', 'led', 200, 0, 90)],
          wires: wires('b1.0 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, resistor: 1, led: 1 },
        rows: [{ leds: ['lit'] }],
        hint: { kind: 'tray' },
      },
      {
        id: 'night-light',
        title: 'Dim and bright',
        task: 'Switch the lamp between dim and bright.',
        learned: 'Through the closed switch, the current bypasses the resistor.',
        start: { parts: [battery, part('r1', 'resistor', 0, -140, 0, { ohms: 22 }), lampRight], wires: wires('b1.0 r1.0', 'r1.1 l1.0', 'l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, switch: 1, resistor: 1 },
        rows: [
          { switches: [false], lamps: ['dim'] },
          { switches: [true], lamps: ['bright'] },
        ],
      },
    ],
  },
  {
    title: 'Voltage',
    badge: 'V',
    levels: [
      {
        id: 'measure-battery',
        title: 'Measure the battery',
        task: 'Measure the voltage of the battery.',
        learned: 'This battery has a voltage of 4.5 volts. That is how hard it pushes the current.',
        start: { parts: [part('b1', 'battery', -140, 0, 90), part('m1', 'meter', 120, 0, 90, { mode: 'V' })], wires: wires('b1.0 m1.0') },
        stock: { battery: 1, meter: 1 },
        rows: [{ meters: ['4.5 V'] }],
        introduces: 'meter',
        hint: { kind: 'connect', from: ['m1', 1], to: ['b1', 1] },
      },
      {
        id: 'nine-volts',
        title: 'Nine volts',
        task: 'One battery is empty. Make the multimeter show 9 V.',
        learned: 'Batteries in a row add up their voltages. The empty battery adds almost nothing.',
        start: {
          parts: [
            part('b1', 'battery', -220, 0, 90), part('b2', 'battery', -100, 0, 90, { fault: true }), part('b3', 'battery', 20, 0, 90),
            part('m1', 'meter', 180, 0, 90, { mode: 'V' }),
          ],
          wires: [],
        },
        stock: { battery: 3, meter: 1 },
        rows: [{ meters: ['9 V'] }],
      },
      {
        id: 'broken-bulb',
        title: 'Broken bulb',
        task: 'Find the broken bulb and replace that lamp.',
        learned: 'The broken bulb is a gap in the circuit. The multimeter shows 4.5 V there and 0 V at the other lamps.',
        start: {
          parts: [
            part('b1', 'battery', -260, 20, 90), part('l1', 'lamp', -120, -100), part('l2', 'lamp', 40, -100, 0, { fault: true }), part('l3', 'lamp', 200, -100),
            part('m1', 'meter', 40, 80, 0, { mode: 'V' }),
          ],
          wires: wires('b1.0 l1.0', 'l1.1 l2.0', 'l2.1 l3.0', 'l3.1 b1.1'),
        },
        stock: { battery: 1, lamp: 4, meter: 1 },
        rows: [{ lamps: ['lit', 'lit', 'lit'] }],
      },
      {
        id: 'share-voltage',
        title: 'Shared voltage',
        task: 'Make the multimeter show 1.5 V.',
        learned: 'Resistors in a row share the voltage. Equal resistors get equal parts.',
        start: {
          parts: [
            part('b1', 'battery', -220, 20, 90), part('r1', 'resistor', -60, -120, 0, { ohms: 220 }), part('r2', 'resistor', 140, -120, 0, { ohms: 220 }),
            part('m1', 'meter', 140, 20, 0, { mode: 'V' }),
          ],
          wires: wires('b1.0 r1.0', 'r1.1 r2.0', 'r2.1 b1.1', 'r2.0 m1.0', 'r2.1 m1.1'),
        },
        stock: { battery: 1, resistor: 3, meter: 1 },
        rows: [{ meters: ['1.5 V'] }],
      },
    ],
  },
  {
    title: 'Current',
    badge: 'A',
    levels: [
      {
        id: 'measure-current',
        title: 'Part of the path',
        task: 'Measure the current through the lamp.',
        learned: 'The current must flow through the multimeter, so the multimeter becomes a part of the path.',
        start: {
          parts: [battery, part('m1', 'meter', 0, 0, 0, { mode: 'A' }), lampRight],
          wires: wires('b1.0 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, lamp: 1, meter: 1 },
        rows: [{ lamps: ['lit'], meters: ['300 mA'] }],
        hint: { kind: 'wire', id: 'w1' },
        shows: true,
      },
      {
        id: 'wrong-setting',
        title: 'Wrong setting',
        task: 'Find out why the lamp stays dark.',
        learned: 'On V, a multimeter lets almost no current through. On A, it is like a wire.',
        start: {
          parts: [part('b1', 'battery', -200, 20, 90), part('m1', 'meter', 0, -100, 0, { mode: 'V' }), part('l1', 'lamp', 200, 20, 90)],
          wires: wires('b1.0 m1.0', 'm1.1 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, lamp: 1, meter: 1 },
        rows: [{ lamps: ['lit'], meters: ['300 mA'] }],
        hint: { kind: 'part', id: 'm1' },
        shows: true,
      },
      {
        id: 'set-current',
        title: 'The right resistor',
        task: 'Choose a resistor so the multimeter shows 45 mA.',
        learned: 'Half the resistance lets twice as much current through.',
        start: { parts: [battery, part('m1', 'meter', 160, 0, 90, { mode: 'A' })], wires: wires('m1.1 b1.1') },
        stock: { battery: 1, resistor: 1, meter: 1 },
        rows: [{ meters: ['45 mA'] }],
        shows: true,
      },
      {
        id: 'double-current',
        title: 'Twice the current',
        task: 'Make the multimeter show 90 mA.',
        learned: 'Each path carries 45 mA. The multimeter is in the shared path, so it shows the sum.',
        start: {
          parts: [part('b1', 'battery', -200, 20, 90), part('m1', 'meter', 0, -100, 0, { mode: 'A' }), part('r1', 'resistor', 200, 20, 90, { ohms: 100 })],
          wires: wires('b1.0 m1.0', 'm1.1 r1.0', 'r1.1 b1.1'),
        },
        stock: { battery: 1, resistor: 2, meter: 1 },
        rows: [{ meters: ['90 mA'] }],
        tray: [part('r2', 'resistor', 0, 0, 0, { ohms: 100 })],
      },
    ],
  },
  {
    title: 'Resistance',
    badge: 'Ω',
    levels: [
      {
        id: 'measure-ohms',
        title: 'Unknown resistors',
        task: 'Find the resistor with 220 Ω.',
        learned: 'On Ω, the multimeter shows the resistance. It sends its own small current, so no battery is needed.',
        start: {
          parts: [
            part('m1', 'meter', 0, 80, 0, { mode: 'Ω' }),
            ...[1000, 47, 220].map((ohms, i) => part(`r${i + 1}`, 'resistor', -180 + 180 * i, -100, 0, { ohms, unmarked: true })),
          ],
          wires: [],
        },
        stock: { resistor: 3, meter: 1 },
        rows: [{ meters: ['220 Ω'] }],
        hint: { kind: 'connect', from: ['m1', 0], to: ['r1', 0] },
      },
      {
        id: 'free-end',
        title: 'Only the resistor',
        task: 'Measure the resistor alone.',
        learned: 'The multimeter must be the only thing that pushes current. Free one end of the part, and nothing else can disturb it.',
        start: {
          parts: [
            part('b1', 'battery', -220, 0, 90), part('l1', 'lamp', -80, 0, 90), part('r1', 'resistor', 60, 0, 90, { ohms: 47, unmarked: true }),
            part('m1', 'meter', 210, 0, 90, { mode: 'Ω' }),
          ],
          wires: wires('b1.0 l1.0', 'l1.1 b1.1', 'l1.0 r1.0', 'r1.1 l1.1', 'r1.0 m1.0', 'r1.1 m1.1'),
        },
        stock: { battery: 1, lamp: 1, resistor: 1, meter: 1 },
        rows: [{ meters: ['47 Ω'] }],
      },
      {
        id: 'add-ohms',
        title: 'Add them up',
        task: 'Make the multimeter show 570 Ω.',
        learned: 'The current must pass through one resistor after the other, so their resistances add up.',
        start: {
          parts: [part('r1', 'resistor', -140, -80, 0, { ohms: 100 }), part('m1', 'meter', 0, 80, 0, { mode: 'Ω' })],
          wires: wires('m1.0 r1.0'),
        },
        stock: { resistor: 2, meter: 1 },
        rows: [{ meters: ['570 Ω'] }],
      },
      {
        id: 'half-ohms',
        title: 'Less resistance',
        task: 'Make the multimeter show 50 Ω.',
        learned: 'Two equal paths let twice as much current through. That is half the resistance.',
        start: {
          parts: [part('r1', 'resistor', 0, -120, 0, { ohms: 100 }), part('m1', 'meter', 0, 80, 0, { mode: 'Ω' })],
          wires: wires('m1.0 r1.0', 'm1.1 r1.1'),
        },
        stock: { resistor: 2, meter: 1 },
        rows: [{ meters: ['50 Ω'] }],
        // The third one is for the star.
        tray: [part('r2', 'resistor', 0, 0, 0, { ohms: 100 }), part('r3', 'resistor', 0, 0, 0, { ohms: 100 })],
      },
    ],
  },
  {
    title: 'Capacitors',
    badge: 'capacitor',
    levels: [
      {
        id: 'afterglow',
        title: 'Afterglow',
        task: 'Keep the LED glowing after you switch it off.',
        learned: 'The capacitor stored charge. Then it powered the LED on its own.',
        start: {
          parts: [
            battery, part('s1', 'switch', -80, -140, 0, { closed: true }),
            part('r1', 'resistor', 100, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90),
          ],
          wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, resistor: 1, led: 1, capacitor: 1 },
        rows: [
          NOT_YET,
          { switches: [true], leds: ['lit'], seconds: 1.6 },
          { switches: [false], leds: ['fading'] },
        ],
        introduces: 'capacitor',
        hint: { kind: 'tray' },
      },
      {
        id: 'longer',
        title: 'Longer light',
        task: 'The LED must glow for 2 seconds after switch-off.',
        learned: 'A larger capacitor stores more charge, so the light lasts longer.',
        start: {
          parts: [
            battery, part('s1', 'switch', -80, -140, 0, { closed: true }), part('c1', 'capacitor', 0, 0, 90, { uf: 470 }),
            part('r1', 'resistor', 100, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90),
          ],
          wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 's1.1 c1.0', 'c1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, resistor: 1, led: 1, capacitor: 1 },
        rows: [
          NOT_YET,
          { switches: [true], leds: ['lit'], seconds: 1.6 },
          { switches: [false], leds: ['fading'], glow: 2 },
        ],
        shows: true,
      },
      {
        id: 'one-flash',
        title: 'One flash',
        task: 'The lamp must flash once, then stay dark.',
        learned: 'The capacitor was full after a moment. Then no more current could flow.',
        start: {
          parts: [battery, part('s1', 'switch', -80, -140, 0, { closed: false }), lampRight],
          wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, lamp: 1, capacitor: 1 },
        rows: [
          { switches: [false], lamps: ['dark'] },
          { switches: [true], lamps: ['flash'] },
        ],
      },
      {
        id: 'camera-flash',
        title: 'Camera flash',
        task: 'One switch charges the capacitor, one flashes the lamp.',
        learned: 'A capacitor can store charge until you need it.',
        start: { parts: [battery, part('c1', 'capacitor', 0, 0, 90, { uf: 10000 }), lampRight], wires: wires('c1.1 b1.1', 'l1.1 c1.1') },
        stock: { battery: 1, lamp: 1, switch: 2, capacitor: 1 },
        rows: [
          { switches: [true, false], lamps: ['dark'] },
          { switches: [false, true], lamps: ['flash'] },
          { switches: [true, false], lamps: ['dark'] },
          { switches: [false, true], lamps: ['flash'] },
        ],
      },
    ],
  },
  {
    title: 'Relays',
    badge: 'relay',
    levels: [
      {
        id: 'inverse',
        title: 'Reversed switch',
        task: 'The lamp must go dark when the switch closes.',
        learned: 'The magnet pulled the lever away from the contact of the lamp.',
        start: {
          parts: [battery, part('s1', 'switch', -60, 120, 180, { closed: false }), part('k1', 'relay', 0, -60), lampRight],
          wires: wires('b1.1 s1.1', 's1.0 k1.1', 'b1.0 k1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, relay: 1, lamp: 1 },
        rows: [
          { switches: [false], lamps: ['bright'] },
          { switches: [true], lamps: ['dark'] },
        ],
        introduces: 'relay',
      },
      {
        id: 'changeover',
        title: 'One or the other',
        task: 'The switch must choose which lamp is lit.',
        learned: 'The lever always touches one of two contacts.',
        start: {
          parts: [
            battery, part('s1', 'switch', -60, 120, 180, { closed: false }), part('k1', 'relay', 0, -60),
            part('l1', 'lamp', 220, -120), part('l2', 'lamp', 220, 20),
          ],
          wires: wires('b1.1 s1.1', 's1.0 k1.1', 'b1.0 k1.0'),
        },
        stock: { battery: 1, switch: 1, relay: 1, lamp: 2 },
        rows: [
          { switches: [false], lamps: ['bright', 'dark'] },
          { switches: [true], lamps: ['dark', 'bright'] },
        ],
      },
      {
        id: 'blinker',
        title: 'Blinking lamp',
        task: 'The relay moves too fast. Slow it down.',
        learned: 'The capacitor keeps the magnet on for a little longer.',
        start: {
          parts: [battery, part('k1', 'relay', -40, -80), part('r1', 'resistor', 120, -80, 90, { ohms: 22 }), part('l1', 'lamp', 240, 20, 90)],
          wires: wires('b1.0 k1.2', 'k1.3 r1.0', 'r1.1 k1.1', 'k1.0 b1.1', 'k1.4 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, relay: 1, resistor: 1, lamp: 1, capacitor: 1 },
        rows: [{ lamps: ['blink'] }],
        hint: { kind: 'tray' },
      },
      {
        id: 'crossing',
        title: 'Railway lights',
        task: 'Make the two lamps blink in turn.',
        learned: 'You built a circuit that works on its own!',
        start: {
          parts: [
            battery, part('k1', 'relay', -40, -80), part('r1', 'resistor', 120, -80, 90, { ohms: 22 }),
            part('c1', 'capacitor', -40, 60, 180, { uf: 10000 }), part('l1', 'lamp', 260, -100, 90), part('l2', 'lamp', 260, 60, 90),
          ],
          wires: wires('b1.0 k1.2', 'k1.3 r1.0', 'r1.1 k1.1', 'k1.0 b1.1', 'k1.1 c1.0', 'c1.1 b1.1'),
        },
        stock: { battery: 1, relay: 1, resistor: 1, lamp: 2, capacitor: 1 },
        rows: [{ lamps: ['blink', 'blink'], alternate: true }],
      },
    ],
  },
  {
    title: 'Push buttons',
    badge: 'button',
    levels: [
      {
        id: 'doorbell',
        title: 'Doorbell',
        task: 'Light the lamp only while someone presses the button.',
        learned: 'A push button opens again as soon as you let go of it.',
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, button: 1, lamp: 1 },
        rows: [
          { buttons: [false], lamps: ['dark'] },
          { buttons: [true], lamps: ['lit'] },
        ],
        introduces: 'button',
        hint: { kind: 'tray' },
      },
      {
        id: 'fridge',
        title: 'Fridge light',
        task: 'The door presses the button. Then it must be dark.',
        learned: 'The pressed button is the easier path, so the current goes around the LED. The resistor still limits it.',
        start: {
          parts: [battery, part('r1', 'resistor', 0, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90)],
          wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, button: 1, resistor: 1, led: 1 },
        rows: [
          { buttons: [false], leds: ['lit'] },
          { buttons: [true], leds: ['dark'] },
        ],
      },
      {
        id: 'latch',
        title: 'One press',
        task: 'After one press, the lamp must stay on.',
        learned: 'The relay now feeds its own coil through the lower contact, so it holds itself.',
        start: {
          parts: [
            part('b1', 'battery', -260, 0, 90), part('p1', 'button', -120, -60), part('k1', 'relay', 100, -100), part('l1', 'lamp', -20, 80, 90),
          ],
          wires: wires('b1.0 p1.0', 'p1.1 k1.0', 'k1.1 l1.1', 'p1.1 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, button: 1, relay: 1, lamp: 1 },
        rows: [
          { buttons: [false], lamps: ['dark'] },
          { buttons: [true], lamps: ['lit'] },
          { buttons: [false], lamps: ['lit'] },
        ],
      },
      {
        id: 'start-stop',
        title: 'Start and stop',
        task: 'Add a second button that turns the lamp off.',
        learned: 'The second button leads the current around the coil. The magnet lets go, and the relay no longer holds itself.',
        start: {
          parts: [
            part('b1', 'battery', -280, 0, 90), part('p1', 'button', 0, -200), part('k1', 'relay', 0, -60), part('r1', 'resistor', 180, -20, 180, { ohms: 22 }),
            part('l1', 'lamp', 320, 60, 90),
          ],
          wires: wires('b1.0 p1.0', 'p1.1 r1.0', 'b1.0 k1.2', 'k1.4 r1.0', 'k1.1 r1.1', 'k1.0 b1.1', 'r1.0 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, button: 2, relay: 1, resistor: 1, lamp: 1 },
        rows: [
          { buttons: [true, false], lamps: ['lit'] },
          { buttons: [false, false], lamps: ['lit'] },
          { buttons: [false, true], lamps: ['dark'] },
          { buttons: [false, false], lamps: ['dark'] },
        ],
      },
    ],
  },
  {
    title: 'Motors',
    badge: 'motor',
    levels: [
      {
        id: 'motor-turn',
        title: 'The other way',
        task: 'Make the motor turn the other way.',
        learned: 'The direction of the current decides which way a motor turns.',
        start: { parts: [battery, part('e1', 'motor', 200, 0, 90)], wires: wires('b1.0 e1.0', 'e1.1 b1.1') },
        stock: { battery: 1, motor: 1 },
        rows: [{ motors: ['left'] }],
        introduces: 'motor',
      },
      {
        id: 'two-ways',
        title: 'Forward and back',
        task: 'Give the motor one button for each direction.',
        learned: 'Each button connects its own battery, and the two batteries push in opposite directions.',
        start: {
          // This leaves room for the second battery on the right.
          parts: [part('b1', 'battery', -220, 0, 90), part('p1', 'button', -60, -140), part('e1', 'motor', 80, 0, 90)],
          wires: wires('b1.0 p1.0', 'p1.1 e1.0', 'e1.1 b1.1'),
        },
        stock: { battery: 2, button: 2, motor: 1 },
        rows: [
          { buttons: [false, false], motors: ['still'] },
          { buttons: [true, false], motors: ['right'] },
          { buttons: [false, true], motors: ['left'] },
        ],
      },
      {
        id: 'direction-light',
        title: 'Direction light',
        task: 'Light the LED only when the motor turns right.',
        learned: 'An LED lets current through in only one direction, so it shows which way the motor turns.',
        start: {
          parts: [
            battery, part('p1', 'button', -80, -140), part('e1', 'motor', 20, 0, 90), part('p2', 'button', 140, -140, 180), part('b2', 'battery', 260, 0, 270),
          ],
          wires: wires('b1.0 p1.0', 'p1.1 e1.0', 'e1.1 b1.1', 'b2.1 p2.0', 'p2.1 e1.0', 'e1.1 b2.0'),
        },
        stock: { battery: 2, button: 2, motor: 1, led: 1, resistor: 1 },
        rows: [
          { buttons: [true, false], motors: ['right'], leds: ['lit'] },
          { buttons: [false, true], motors: ['left'], leds: ['dark'] },
        ],
      },
      {
        id: 'reverser',
        title: 'Change direction',
        task: 'The switch must choose which way the motor turns.',
        learned: 'The lever connects the motor to + of one battery or to − of the other. That turns the current around.',
        start: {
          parts: [
            part('b1', 'battery', -220, -80, 90), part('b2', 'battery', -220, 80, 90), part('s1', 'switch', -40, 120, 0, { closed: false }),
            part('k1', 'relay', 0, -60), part('e1', 'motor', 220, 20, 90),
          ],
          wires: wires('b1.1 b2.0', 'b1.0 k1.0', 'k1.1 s1.1', 's1.0 b1.1'),
        },
        stock: { battery: 2, switch: 1, relay: 1, motor: 1 },
        rows: [
          { switches: [false], motors: ['left'] },
          { switches: [true], motors: ['right'] },
        ],
      },
    ],
  },
  {
    title: 'Potentiometers',
    badge: 'potentiometer',
    levels: [
      {
        id: 'brightness',
        title: 'Brightness knob',
        task: 'Connect the lamp so that the knob controls its light.',
        learned: 'The knob decides how much of the resistor the current has to pass.',
        start: {
          parts: [part('l1', 'lamp', -200, 0, 90), part('v1', 'potentiometer', 0, -80, 0, { ohms: 50, knob: 0 }), part('b1', 'battery', 200, 0, 90)],
          wires: wires('b1.0 v1.2', 'l1.1 b1.1'),
        },
        stock: { battery: 1, potentiometer: 1, lamp: 1 },
        rows: [
          { knobs: [0], lamps: ['dim'] },
          { knobs: [1], lamps: ['bright'] },
        ],
        introduces: 'potentiometer',
        hint: { kind: 'connect', from: ['v1', 1], to: ['l1', 0] },
      },
      {
        id: 'full-turn',
        title: 'Full turn',
        task: 'The LED must survive a full turn of the knob.',
        learned: 'On the right, the potentiometer has almost no resistance left. The resistor still protects the LED there.',
        start: {
          parts: [part('d1', 'led', -200, 0, 90), part('v1', 'potentiometer', 0, -80, 0, { ohms: 1000, knob: 0 }), part('b1', 'battery', 200, 0, 90)],
          wires: wires('b1.0 v1.2', 'v1.1 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, potentiometer: 1, resistor: 1, led: 1 },
        rows: [
          { knobs: [0], leds: ['dim'] },
          { knobs: [1], leds: ['bright'] },
        ],
        tray: [part('r1', 'resistor', 0, 0, 0, { ohms: 100 })],
      },
      {
        id: 'crossfade',
        title: 'From lamp to lamp',
        task: 'The knob must move the light from one lamp to the other.',
        learned: 'The contact divides the resistor into two parts. When one part gets shorter, the other one gets longer.',
        start: {
          parts: [part('b1', 'battery', 0, 100), part('v1', 'potentiometer', 0, -60, 0, { ohms: 50, knob: 0 }), part('l1', 'lamp', -200, 20, 90), part('l2', 'lamp', 200, 20, 90)],
          wires: [],
        },
        stock: { battery: 1, potentiometer: 1, lamp: 2 },
        rows: [
          { knobs: [0], lamps: ['bright', 'dim'] },
          { knobs: [0.5], lamps: ['dim', 'dim'] },
          { knobs: [1], lamps: ['dim', 'bright'] },
        ],
      },
      {
        id: 'motor-speed',
        title: 'Motor speed',
        task: 'The knob must also be able to stop the motor.',
        learned: 'On the left, both sides of the motor are now connected to −, so no current flows through it.',
        start: {
          parts: [part('e1', 'motor', -200, 0, 90), part('v1', 'potentiometer', 0, -80, 0, { ohms: 50, knob: 0.5 }), part('b1', 'battery', 200, 0, 90)],
          wires: wires('b1.0 v1.2', 'v1.1 e1.0', 'e1.1 b1.1'),
        },
        stock: { battery: 1, potentiometer: 1, motor: 1 },
        rows: [
          { knobs: [0], motors: ['still'] },
          { knobs: [1], motors: ['right'] },
        ],
      },
    ],
  },
  {
    title: 'Colored LEDs',
    badge: 'led',
    levels: [
      {
        id: 'weak-blue',
        title: 'Weak blue light',
        task: 'The blue LED must be as bright as the red one.',
        learned: 'A blue LED needs about 3 V, a red one only 2 V. So the blue one needs a smaller resistor.',
        start: {
          parts: [
            part('b1', 'battery', -260, 20, 90), part('r1', 'resistor', -40, -140, 0, { ohms: 100 }), part('d1', 'led', 80, 20, 90, { tint: 'red' }),
            part('r2', 'resistor', 140, -200, 0, { ohms: 220 }), part('d2', 'led', 260, 20, 90, { tint: 'blue' }),
          ],
          wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 'b1.0 r2.0', 'r2.1 d2.0', 'd2.1 d1.1'),
        },
        stock: { battery: 1, resistor: 2, led: 2 },
        rows: [{ leds: ['bright', 'bright'] }],
      },
      {
        id: 'own-resistor',
        title: 'Not for two',
        task: 'The blue LED stays dark. Make both LEDs light up.',
        learned: 'The red LED held the voltage at 2 V, and that is too little for blue. So each LED needs its own resistor.',
        start: {
          parts: [
            part('b1', 'battery', -260, 20, 90), part('r1', 'resistor', -80, -140, 0, { ohms: 100 }),
            part('d1', 'led', 80, 20, 90, { tint: 'red' }), part('d2', 'led', 260, 20, 90, { tint: 'blue' }),
          ],
          wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 'd1.0 d2.0', 'd2.1 d1.1'),
        },
        stock: { battery: 1, resistor: 2, led: 2 },
        rows: [{ leds: ['lit', 'lit'] }],
      },
      {
        id: 'stop-and-go',
        title: 'Stop and go',
        task: 'Press the button for red. Let it go for green.',
        learned: 'The red LED needs less voltage than the green one. So it takes the whole current, and the green one goes out.',
        start: {
          parts: [
            part('b1', 'battery', -260, 20, 90), part('r1', 'resistor', -80, -140, 0, { ohms: 100 }),
            part('d1', 'led', 80, 60, 90, { tint: 'red' }), part('d2', 'led', 260, 20, 90, { tint: 'green' }),
          ],
          wires: wires('b1.0 r1.0', 'r1.1 d2.0', 'd2.1 b1.1'),
        },
        stock: { battery: 1, button: 1, resistor: 1, led: 2 },
        rows: [
          { buttons: [false], leds: ['dark', 'lit'] },
          { buttons: [true], leds: ['lit', 'dark'] },
        ],
      },
      {
        id: 'rising-lights',
        title: 'Rising lights',
        task: 'Turn the knob. The LEDs must light up one by one.',
        learned: 'The knob sets the voltage. Red lights up at 2 V, green follows, and blue comes last.',
        start: {
          parts: [
            part('b1', 'battery', -280, 40, 90), part('v1', 'potentiometer', -140, -40, 270, { ohms: 100, knob: 0 }), part('r1', 'resistor', 20, -120, 0, { ohms: 100 }), part('r2', 'resistor', 20, 0, 0, { ohms: 100 }),
            part('d1', 'led', 180, -120, 0, { tint: 'red' }), part('d2', 'led', 180, 0, 0, { tint: 'green' }), part('d3', 'led', 180, 120, 0, { tint: 'blue' }),
          ],
          wires: wires('b1.0 v1.2', 'v1.0 b1.1', 'v1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 'r2.1 d2.0'),
        },
        stock: { battery: 1, potentiometer: 1, resistor: 3, led: 3 },
        rows: [
          { knobs: [0.5], leds: ['lit', 'dark', 'dark'] },
          { knobs: [0.7], leds: ['lit', 'lit', 'dark'] },
          { knobs: [1], leds: ['lit', 'lit', 'lit'] },
        ],
      },
    ],
  },
  {
    title: 'Transistors',
    badge: 'transistor',
    levels: [
      {
        id: 'small-current',
        title: 'Small current',
        task: 'Use the small current to turn on the lamp.',
        learned: 'A small current into B opens the way for the large current from C to E.',
        start: {
          parts: [
            part('b1', 'battery', -240, 0, 90), part('p1', 'button', -100, -120), part('r1', 'resistor', -20, 20, 0, { ohms: 1000 }),
            part('t1', 'transistor', 140, 20), part('l1', 'lamp', 160, -120, 90),
          ],
          wires: wires('b1.0 p1.0', 'p1.1 r1.0', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
        },
        stock: { battery: 1, button: 1, resistor: 1, transistor: 1, lamp: 1 },
        rows: [
          { buttons: [false], lamps: ['dark'] },
          { buttons: [true], lamps: ['bright'] },
        ],
        introduces: 'transistor',
        hint: { kind: 'connect', from: ['r1', 1], to: ['t1', 1] },
      },
      {
        id: 'door-alarm',
        title: 'Door alarm',
        task: 'Each switch is a door. Light the lamp when one opens.',
        learned: 'While both doors are closed, the small current goes around B, so the transistor stays off.',
        start: {
          parts: [
            part('b1', 'battery', -240, 0, 90), part('r1', 'resistor', 0, -20, 0, { ohms: 1000 }), part('t1', 'transistor', 140, -20), part('l1', 'lamp', 160, -160, 90),
          ],
          wires: wires('b1.0 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
        },
        stock: { battery: 1, switch: 2, resistor: 1, transistor: 1, lamp: 1 },
        rows: [
          { switches: [true, true], lamps: ['dark'] },
          { switches: [false, true], lamps: ['bright'] },
          { switches: [true, false], lamps: ['bright'] },
        ],
      },
      {
        id: 'other-lamp',
        title: 'The other lamp',
        task: 'The second lamp must be lit until you press the button.',
        learned: 'The pressed button takes the small current away from B. So the second lamp goes out when the first one lights up.',
        start: {
          parts: [
            part('b1', 'battery', -260, -20, 90), part('l1', 'lamp', -120, -100, 90), part('p1', 'button', -120, 40, 90),
            part('t1', 'transistor', 160, 0), part('l2', 'lamp', 180, -140, 90),
          ],
          wires: wires('b1.0 l1.0', 'l1.1 p1.0', 'p1.1 b1.1', 'b1.0 l2.0', 'l2.1 t1.0', 't1.2 b1.1'),
        },
        stock: { battery: 1, button: 1, resistor: 1, transistor: 1, lamp: 2 },
        rows: [
          { buttons: [false], lamps: ['dark', 'bright'] },
          { buttons: [true], lamps: ['bright', 'dark'] },
        ],
      },
      {
        id: 'stairway',
        title: 'Stairway light',
        task: 'The lamp must stay on for 2 seconds after you let go.',
        learned: 'The capacitor only has to supply the small current into B. That is why it lasts so long.',
        start: {
          parts: [
            part('b1', 'battery', -240, 0, 90), part('p1', 'button', -100, -120), part('r1', 'resistor', -20, 20, 0, { ohms: 1000 }),
            part('t1', 'transistor', 140, 20), part('l1', 'lamp', 160, -120, 90),
          ],
          wires: wires('b1.0 p1.0', 'p1.1 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
        },
        stock: { battery: 1, button: 1, resistor: 1, transistor: 1, lamp: 1, capacitor: 1 },
        rows: [
          { buttons: [false], lamps: ['dark'] },
          { buttons: [true], lamps: ['bright'] },
          { buttons: [false], lamps: ['fading'], glow: 2 },
        ],
      },
    ],
  },
  {
    title: 'Light sensors',
    badge: 'sensor',
    levels: [
      {
        id: 'sunlight',
        title: 'Bright or dark',
        task: 'The LED must light up only in bright light.',
        learned: 'Light lowers the resistance of the sensor, so more current flows through the LED.',
        start: {
          parts: [part('b1', 'battery', -200, 0, 90), part('o1', 'sensor', 0, -100, 0, { shine: 1 }), part('d1', 'led', 200, 0, 90)],
          wires: wires('b1.0 o1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, sensor: 1, led: 1 },
        rows: [
          { sensors: [1], leds: ['bright'] },
          { sensors: [0], leds: ['dark'] },
        ],
        introduces: 'sensor',
        hint: { kind: 'connect', from: ['o1', 1], to: ['d1', 0] },
      },
      {
        id: 'only-dark',
        title: 'Glow in the dark',
        task: 'The LED must light up only in the dark.',
        learned: 'In bright light, the current now takes the easy way through the sensor instead of the LED.',
        start: {
          parts: [part('b1', 'battery', -220, 0, 90), part('r1', 'resistor', -60, -120, 0, { ohms: 220 }), part('d1', 'led', 220, 0, 90)],
          wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, resistor: 1, sensor: 1, led: 1 },
        rows: [
          { sensors: [1], leds: ['dark'] },
          { sensors: [0], leds: ['lit'] },
        ],
      },
      {
        id: 'street-light',
        title: 'Street light',
        task: 'The lamp must turn on by itself in the dark.',
        learned: 'In the dark, the small current can no longer escape through the sensor. It flows into B and turns the lamp on.',
        start: {
          parts: [
            part('b1', 'battery', -260, 0, 90), part('o1', 'sensor', -120, -120, 0, { shine: 1 }), part('r1', 'resistor', 0, 20, 0, { ohms: 1000 }),
            part('t1', 'transistor', 160, 20), part('l1', 'lamp', 180, -120, 90),
          ],
          wires: wires('b1.0 o1.0', 'o1.1 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
        },
        stock: { battery: 1, resistor: 1, sensor: 1, transistor: 1, lamp: 1 },
        rows: [
          { sensors: [1], lamps: ['dark'] },
          { sensors: [0], lamps: ['bright'] },
        ],
      },
      {
        id: 'drawer-alarm',
        title: 'Drawer alarm',
        task: 'Light falls in once. The lamp must stay on.',
        learned: 'The transistor only starts the relay. After that, the relay holds itself.',
        start: {
          parts: [
            part('b1', 'battery', -240, 0, 90), part('o1', 'sensor', 0, 80, 0, { shine: 0 }), part('t1', 'transistor', 180, 80),
            part('k1', 'relay', 120, -100), part('l1', 'lamp', 320, -20, 90),
          ],
          wires: wires('b1.0 k1.0', 'k1.0 o1.0', 'o1.1 t1.1', 'k1.1 t1.0', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
        },
        stock: { battery: 1, sensor: 1, relay: 1, transistor: 1, lamp: 1 },
        rows: [
          { sensors: [0], lamps: ['dark'] },
          { sensors: [1], lamps: ['lit'] },
          { sensors: [0], lamps: ['lit'] },
        ],
      },
    ],
  },
  {
    title: 'Buzzers',
    badge: 'buzzer',
    levels: [
      {
        id: 'silent-doorbell',
        title: 'Silent doorbell',
        task: 'The doorbell makes no sound. Repair it.',
        learned: 'Current can enter a buzzer only at its + mark. Now the bell rings.',
        start: {
          parts: [part('b1', 'battery', -200, 0, 90), part('p1', 'button', 0, -120), part('z1', 'buzzer', 200, 0, 270)],
          wires: wires('b1.0 p1.0', 'p1.1 z1.1', 'z1.0 b1.1'),
        },
        stock: { battery: 1, button: 1, buzzer: 1 },
        rows: [
          { buttons: [false], buzzers: ['silent'] },
          { buttons: [true], buzzers: ['loud'] },
        ],
        introduces: 'buzzer',
      },
      {
        id: 'bell-light',
        title: 'Bell with a light',
        task: 'The lamp must light up when the buzzer beeps.',
        learned: 'A buzzer lets only a small current through. On its own path, the lamp gets the large current that it needs.',
        start: {
          parts: [part('b1', 'battery', -220, 0, 90), part('p1', 'button', -80, -120), part('l1', 'lamp', 60, 0, 90), part('z1', 'buzzer', 240, 0, 90)],
          wires: wires('b1.0 p1.0', 'p1.1 l1.0', 'l1.1 z1.0', 'z1.1 b1.1'),
        },
        stock: { battery: 1, button: 1, lamp: 1, buzzer: 1 },
        rows: [
          { buttons: [false], lamps: ['dark'], buzzers: ['silent'] },
          { buttons: [true], lamps: ['bright'], buzzers: ['loud'] },
        ],
      },
      {
        id: 'two-doors',
        title: 'Two doors',
        task: 'Button 1 must beep loudly, button 2 quietly.',
        learned: 'The resistor lets less current through, so the buzzer is quieter. You can hear which door it is.',
        start: {
          parts: [part('b1', 'battery', -240, 40, 90), part('p1', 'button', -100, -100), part('z1', 'buzzer', 240, 40, 90)],
          wires: wires('b1.0 p1.0', 'p1.1 z1.0', 'z1.1 b1.1'),
        },
        stock: { battery: 1, button: 2, resistor: 1, buzzer: 1 },
        rows: [
          { buttons: [false, false], buzzers: ['silent'] },
          { buttons: [true, false], buzzers: ['loud'] },
          { buttons: [false, true], buzzers: ['quiet'] },
        ],
      },
      {
        id: 'fridge-alarm',
        title: 'Fridge alarm',
        task: 'The alarm must wait for 1 second before it beeps.',
        learned: 'At first, the current goes into the capacitor. If you close the fridge in time, none ever flows into B.',
        start: {
          parts: [
            part('b1', 'battery', -260, 40, 90), part('o1', 'sensor', -120, -100, 0, { shine: 0 }), part('r1', 'resistor', 0, 40, 0, { ohms: 1000 }),
            part('r2', 'resistor', 0, 160, 180, { ohms: 1000 }), part('t1', 'transistor', 180, 40), part('z1', 'buzzer', 200, -100, 90),
          ],
          wires: wires('b1.0 o1.0', 'o1.1 r1.0', 'r1.1 t1.1', 'r1.1 r2.0', 'b1.0 z1.0', 'z1.1 t1.0', 't1.2 r2.1', 'r2.1 b1.1'),
        },
        stock: { battery: 1, sensor: 1, resistor: 2, capacitor: 1, transistor: 1, buzzer: 1 },
        rows: [
          { sensors: [0], buzzers: ['silent'] },
          { sensors: [1], buzzers: ['silent'], delay: 1 },
          { sensors: [1], buzzers: ['loud'], seconds: 3 },
        ],
      },
    ],
  },
  {
    title: 'Logic',
    badge: '&',
    levels: [
      {
        id: 'both-hands',
        title: 'Both hands',
        task: 'The lamp must light up only while both are pressed.',
        learned: 'The current has to pass through both transistors. This is called an AND circuit.',
        start: {
          parts: [
            part('b1', 'battery', -320, 0, 90), part('p1', 'button', -180, -140), part('p2', 'button', -180, 60),
            part('r1', 'resistor', -20, -140, 0, { ohms: 1000 }), part('r2', 'resistor', -20, 60, 0, { ohms: 1000 }),
            part('t1', 'transistor', 180, -20), part('l1', 'lamp', 200, -160, 90),
          ],
          wires: wires('b1.0 p1.0', 'b1.0 p2.0', 'p1.1 r1.0', 'p2.1 r2.0', 'r1.1 t1.1', 'l1.1 t1.0', 'l1.0 b1.0', 't1.2 b1.1'),
        },
        stock: { battery: 1, button: 2, resistor: 2, transistor: 2, lamp: 1 },
        rows: [
          { buttons: [true, false], lamps: ['dark'] },
          { buttons: [false, true], lamps: ['dark'] },
          { buttons: [true, true], lamps: ['lit'] },
        ],
      },
      {
        id: 'quiz-show',
        title: 'Quiz show',
        task: 'Only the lamp of the first button may light up.',
        learned: 'Each relay cuts the path of the other button. So whoever presses first blocks the other one.',
        start: {
          parts: [
            part('b1', 'battery', -340, 20, 90), part('p1', 'button', -200, -120), part('p2', 'button', -200, 80),
            part('k1', 'relay', 0, -80), part('k2', 'relay', 0, 100), part('l1', 'lamp', 280, -60, 90), part('l2', 'lamp', 180, 120, 90),
          ],
          wires: wires('b1.0 p1.0', 'p1.0 p2.0', 'p1.1 k2.2', 'p2.1 k1.2', 'k1.0 l1.0', 'k2.0 l2.0', 'k1.1 l1.1', 'l1.1 l2.1', 'k2.1 l2.1', 'l2.1 b1.1'),
        },
        stock: { battery: 1, button: 2, relay: 2, lamp: 2 },
        rows: [
          { buttons: [true, false], lamps: ['lit', 'dark'] },
          { buttons: [true, true], lamps: ['lit', 'dark'] },
          { buttons: [false, true], lamps: ['dark', 'lit'] },
          { buttons: [true, true], lamps: ['dark', 'lit'] },
        ],
      },
      {
        id: 'two-floors',
        title: 'Upstairs, downstairs',
        task: 'Each of the two switches must change the light.',
        learned: 'The current finds a way through only when one lever is up and the other one is down.',
        start: {
          parts: [
            part('b1', 'battery', -340, 0, 90), part('s1', 'switch', -200, 140, 0, { closed: false }), part('s2', 'switch', -80, -140, 0, { closed: false }),
            part('k1', 'relay', -60, 0), part('k2', 'relay', 140, 0, 180), part('l1', 'lamp', 300, 100, 90),
          ],
          wires: wires('b1.0 k1.2', 'b1.0 s1.0', 'b1.0 s2.0', 's1.1 k1.0', 's2.1 k2.1', 'k1.1 b1.1', 'k2.2 l1.0', 'k2.0 l1.1', 'l1.1 b1.1'),
        },
        stock: { battery: 1, switch: 2, relay: 2, lamp: 1 },
        rows: [
          { switches: [false, false], lamps: ['dark'] },
          { switches: [true, false], lamps: ['lit'] },
          { switches: [true, true], lamps: ['dark'] },
          { switches: [false, true], lamps: ['lit'] },
        ],
      },
      {
        id: 'memory',
        title: 'Memory',
        task: 'The lamp of the last button must stay lit.',
        learned: 'Each transistor keeps the other one off. Computers remember everything with tiny circuits like this one.',
        start: {
          parts: [
            part('b1', 'battery', -340, 0, 90), part('l1', 'lamp', -160, -120, 90), part('l2', 'lamp', 160, -120, 90),
            part('t1', 'transistor', -180, 60), part('t2', 'transistor', 140, 60), part('p1', 'button', -40, 80, 90), part('p2', 'button', 280, 80, 90),
          ],
          wires: wires('b1.0 l1.0', 'l1.0 l2.0', 'l1.1 t1.0', 'l2.1 t2.0', 't1.0 p1.0', 't2.0 p2.0', 'b1.1 t1.2', 't1.2 p1.1', 'p1.1 t2.2', 't2.2 p2.1'),
        },
        stock: { battery: 1, button: 2, resistor: 2, transistor: 2, lamp: 2 },
        rows: [
          { buttons: [true, false], lamps: ['lit', 'dark'] },
          { buttons: [false, false], lamps: ['lit', 'dark'] },
          { buttons: [false, true], lamps: ['dark', 'lit'] },
          { buttons: [false, false], lamps: ['dark', 'lit'] },
        ],
      },
    ],
  },
  {
    title: 'Breadboard',
    badge: 'board',
    levels: [
      {
        id: 'strips',
        title: 'Hidden strips',
        task: 'Move one leg of the lamp so that it lights up.',
        learned: 'The five holes of a column are connected.',
        start: board([battery, lampRight], ['a4 a10', 'd4 d9']),
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
        introduces: 'board',
        hint: { kind: 'plug', from: 'd9', to: 'd10' },
      },
      {
        id: 'rails',
        title: 'Long rails',
        task: 'Connect the lamp to the + rail and the − rail.',
        learned: 'All holes of a rail are connected.',
        start: board([battery, lampRight], ['+1 -1', 'c7 c10']),
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
        hint: { kind: 'plug', from: '+7', to: 'a7' },
      },
      {
        id: 'same-column',
        title: 'One shared strip',
        task: 'Make the lamp light up.',
        learned: 'Both legs were in one strip, so the current did not go through the lamp.',
        start: board([battery, lampRight], ['+1 -1', 'c6 d6'], '+6 a6', '-10 a10'),
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
      },
      {
        id: 'trench',
        title: 'Across the gap',
        task: 'Connect the battery to the lamp across the gap.',
        learned: 'The gap separates the upper columns from the lower columns.',
        start: board([battery, lampRight], ['+1 -1', 'h6 h10'], '+6 a6', '-10 a10'),
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
      },
    ],
  },
  {
    title: 'From schematic to board',
    badge: 'wire',
    levels: [
      {
        id: 'board-led',
        title: 'First schematic',
        task: 'Build the circuit from the schematic.',
        learned: 'The same circuit can look very different.',
        start: board([battery], ['+1 -1']),
        plan: {
          parts: [battery, part('r1', 'resistor', 0, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90)],
          wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, resistor: 1, led: 1 },
        rows: [{ leds: ['lit'] }],
      },
      {
        id: 'board-switch',
        title: 'Breadboard switch',
        task: 'Build the circuit from the schematic.',
        learned: 'A line in a schematic means that two parts are connected.',
        start: board([battery], ['+1 -1']),
        plan: {
          parts: [battery, part('s1', 'switch', 0, -140, 0, { closed: false }), lampRight],
          wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, lamp: 1 },
        rows: onOff,
      },
      {
        id: 'board-parallel',
        title: 'Two paths',
        task: 'Each lamp must light up without the other.',
        learned: 'Many paths can start at one rail.',
        start: board([battery], ['+1 -1']),
        plan: {
          parts: [battery, part('l1', 'lamp', 20, 0, 90), part('l2', 'lamp', 200, 0, 90)],
          wires: wires('b1.0 l1.0', 'l1.0 l2.0', 'l1.1 b1.1', 'l2.1 l1.1'),
        },
        stock: { battery: 1, lamp: 2 },
        rows: [
          { lamps: ['bright', 'bright'] },
          { out: [0], lamps: [null, 'bright'] },
          { out: [1], lamps: ['bright', null] },
        ],
      },
      {
        id: 'board-afterglow',
        title: 'Breadboard afterglow',
        task: 'Build an LED that glows after you switch it off.',
        learned: 'You turned a schematic into a working circuit!',
        start: board([battery], ['+1 -1']),
        plan: {
          parts: [
            battery, part('s1', 'switch', -80, -140, 0, { closed: false }), part('r1', 'resistor', 100, -140, 0, { ohms: 220 }),
            part('d1', 'led', 200, 0, 90), part('c1', 'capacitor', 0, 0, 90, { uf: 4700 }),
          ],
          wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 's1.1 c1.0', 'c1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, resistor: 1, led: 1, capacitor: 1 },
        rows: [
          NOT_YET,
          { switches: [true], leds: ['lit'], seconds: 1.6 },
          { switches: [false], leds: ['fading'] },
        ],
      },
    ],
  },
  {
    title: 'Measuring a breadboard',
    badge: 'meter',
    levels: [
      {
        id: 'probe-strips',
        title: 'Two probes',
        task: 'Make the multimeter show 4.5 V.',
        learned: 'All holes of a strip have the same voltage, so any free hole will do.',
        start: board([battery, part('m1', 'meter', 40, 0, 90, { mode: 'V' })], ['a4 j10', 'c7 c10']),
        stock: { battery: 1, meter: 1 },
        rows: [{ meters: ['4.5 V'] }],
        hint: { kind: 'plug', from: 'c7', to: 'c4' },
      },
      {
        id: 'broken-wire',
        title: 'Broken wire',
        task: 'Find the broken wire and replace it.',
        learned: 'The broken wire is a gap in the circuit. The multimeter shows 4.5 V between its two ends.',
        start: withFault('w3', board(
          [battery, part('l1', 'lamp', 0, -140), part('l2', 'lamp', 200, 0, 90), part('m1', 'meter', 0, 40, 0, { mode: 'V' })],
          ['+1 -1', 'c3 c6', 'h6 h10', 'i12 i14'], '+3 a3', 'd6 g6', 'f10 e10', 'a10 -10',
        )),
        stock: { battery: 1, lamp: 2, meter: 1 },
        rows: [{ lamps: ['lit', 'lit'] }],
      },
      {
        id: 'open-path',
        title: 'Open the path',
        task: 'Measure the current of the LED.',
        learned: 'To measure current, open the path and put the multimeter into the gap.',
        start: board(
          [battery, part('r1', 'resistor', 0, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90), part('m1', 'meter', 0, 40, 0, { mode: 'A' })],
          ['+1 -1', 'c3 c7', 'd7 d9', 'h9 h12'], '+3 a3', '-9 a9',
        ),
        stock: { battery: 1, resistor: 1, led: 1, meter: 1 },
        rows: [{ leds: ['lit'], meters: ['11 mA'] }],
      },
      {
        id: 'board-divider',
        title: 'Unequal shares',
        task: 'Build the circuit from the schematic.',
        learned: 'The larger resistor gets the larger share of the voltage.',
        start: board([battery], ['+1 -1']),
        plan: {
          parts: [
            battery, part('r1', 'resistor', -40, -140, 0, { ohms: 100 }), part('r2', 'resistor', 80, 0, 90, { ohms: 220 }),
            part('m1', 'meter', 220, 0, 90, { mode: 'V' }),
          ],
          wires: wires('b1.0 r1.0', 'r1.1 r2.0', 'r2.1 b1.1', 'r2.0 m1.0', 'r2.1 m1.1'),
        },
        stock: { battery: 1, resistor: 2, meter: 1 },
        rows: [{ meters: ['3.1 V'] }],
      },
    ],
  },
  {
    title: 'Breadboard controls',
    badge: 'transistor',
    levels: [
      {
        id: 'board-knob',
        title: 'Three legs',
        task: 'The knob does nothing. Repair the circuit.',
        learned: 'The middle leg belongs to the knob. The outer legs are the two ends of the resistor.',
        start: board(
          [battery, part('v1', 'potentiometer', 0, -140, 0, { ohms: 50, knob: 0.5 }), lampRight],
          ['+1 -1', 'e4 e6 e8', 'c10 c13'], '+8 a8', 'a4 a10', '-13 a13',
        ),
        stock: { battery: 1, potentiometer: 1, lamp: 1 },
        rows: [
          { knobs: [0], lamps: ['dim'] },
          { knobs: [1], lamps: ['bright'] },
        ],
      },
      {
        id: 'board-reversed',
        title: 'Swapped legs',
        task: 'The button must turn on the lamp.',
        learned: 'A transistor works only one way around. The current has to go in at C and out at E.',
        start: board(DRIVER.parts, ['+1 -1', 'c2 c5', 'd5 d9', 'i8 i9 i10', 'c10 c13'], '+2 a2', '+13 a13', '-8 a8', 'e8 f8', 'e9 f9', 'e10 f10'),
        stock: { battery: 1, button: 1, resistor: 1, transistor: 1, lamp: 1 },
        rows: [
          { buttons: [false], lamps: ['dark'] },
          { buttons: [true], lamps: ['bright'] },
        ],
      },
      {
        id: 'board-weak-knob',
        title: 'Weak knob',
        task: 'Add the transistor, so that the knob can dim the lamp.',
        learned: 'The knob only controls the small current into B. The large current for the lamp goes through the transistor.',
        start: board(
          [battery, part('v1', 'potentiometer', -40, 0, 270, { ohms: 1000, knob: 0.5 }), part('l1', 'lamp', 160, 100, 90)],
          ['+1 -1', 'e4 e6 e8', 'c10 c13'], '-4 a4', '+8 a8', 'a6 a10', '-13 a13',
        ),
        plan: {
          parts: [battery, part('v1', 'potentiometer', -40, 0, 270, { ohms: 1000, knob: 0.5 }), part('t1', 'transistor', 140, -40), part('l1', 'lamp', 160, 100, 90)],
          wires: wires('b1.0 v1.2', 'v1.0 b1.1', 'v1.1 t1.1', 'b1.0 t1.0', 't1.2 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, potentiometer: 1, transistor: 1, lamp: 1 },
        rows: [
          { knobs: [0], lamps: ['dark'] },
          { knobs: [0.5], lamps: ['dim'] },
          { knobs: [1], lamps: ['lit'] },
        ],
      },
      {
        id: 'board-stairway',
        title: 'Breadboard stairway',
        task: 'Build a light that goes out by itself.',
        learned: 'You built a stairway light that you could really use!',
        start: board([DRIVER.parts[0]], ['+1 -1']),
        plan: {
          parts: [...DRIVER.parts, part('c1', 'capacitor', -120, 80, 90, { uf: 2200 })],
          wires: [...DRIVER.wires, ...wires('p1.1 c1.0', 'c1.1 b1.1').map((w, i) => ({ ...w, id: `w${i + 7}` }))],
        },
        stock: { battery: 1, button: 1, resistor: 1, transistor: 1, lamp: 1, capacitor: 1 },
        rows: [
          { buttons: [false], lamps: ['dark'] },
          { buttons: [true], lamps: ['bright'] },
          { buttons: [false], lamps: ['fading'], glow: 2 },
        ],
      },
    ],
  },
  {
    title: 'Breadboard sensors',
    badge: 'sensor',
    levels: [
      {
        id: 'board-sensor',
        title: 'Light control',
        task: 'The LED is always on. Let the sensor control it.',
        learned: 'Now all the current has to go through the sensor, and the sensor lets it pass only in the light.',
        start: board(
          [battery, part('r1', 'resistor', 0, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90)],
          ['+1 -1', 'c2 c6', 'c10 c12'], '+2 a2', 'b6 b10', '-12 a12',
        ),
        stock: { battery: 1, resistor: 1, sensor: 1, led: 1 },
        rows: [
          { sensors: [1], leds: ['lit'] },
          { sensors: [0], leds: ['dark'] },
        ],
      },
      {
        id: 'board-volts',
        title: 'Light in volts',
        task: 'The multimeter must show more volts in the dark.',
        learned: 'The sensor and the resistor share the voltage. In the dark, the sensor gets almost all of it.',
        start: board(
          [battery, part('o1', 'sensor', -60, -140, 0, { shine: 1 }), part('r1', 'resistor', 100, -140, 0, { ohms: 1000 }), part('m1', 'meter', 0, 40, 0, { mode: 'V' })],
          ['+1 -1', 'c3 c6', 'c7 c11', 'h7 h11'], '+3 a3', 'b6 b7', 'e7 f7', 'e11 f11', '-11 a11',
        ),
        stock: { battery: 1, sensor: 1, resistor: 1, meter: 1 },
        rows: [
          { sensors: [1], meters: ['0.4 V'] },
          { sensors: [0], meters: ['4.5 V'] },
        ],
      },
      {
        id: 'board-daylight',
        title: 'Day instead of night',
        task: 'The lamp must light up at night, not by day.',
        learned: 'In the dark, the sensor gets the large share of the voltage. Now this share turns on the transistor.',
        start: board(
          [
            DUSK.parts[0], part('o1', 'sensor', -80, -100, 90, { shine: 1 }), part('r1', 'resistor', -80, 100, 90, { ohms: 1000 }),
            part('t1', 'transistor', 120, 0), part('l1', 'lamp', 140, -140, 90),
          ],
          ['+1 -1', 'c5 c8', 'd8 d12', 'h7 h8 h9', 'h2 h5'], '+5 a5', '-12 a12', 'e8 f8', 'j9 j13', 'e13 f13', '-13 a13', 'j5 j7', '+2 a2', 'e2 f2',
        ),
        stock: { battery: 1, sensor: 1, resistor: 1, transistor: 1, lamp: 1 },
        rows: [
          { sensors: [1], lamps: ['dark'] },
          { sensors: [0], lamps: ['bright'] },
        ],
      },
      {
        id: 'board-dusk',
        title: 'Street light at dusk',
        task: 'Build a street light that turns on at dusk.',
        learned: 'The knob sets how dark it must get before the lamp turns on.',
        start: board([DUSK.parts[0]], ['+1 -1']),
        plan: DUSK,
        stock: { battery: 1, potentiometer: 1, sensor: 1, transistor: 1, lamp: 1 },
        rows: [
          { sensors: [1], lamps: ['dark'] },
          { sensors: [0.5], lamps: ['bright'] },
          { sensors: [0], lamps: ['bright'] },
        ],
      },
    ],
  },
  {
    title: 'Breadboard buzzers',
    badge: 'buzzer',
    levels: [
      {
        id: 'board-bell',
        title: 'Endless bell',
        task: 'The bell never stops. Let the button control it.',
        learned: 'The battery and the buzzer were in the same strip. Now the current has to go through the button.',
        start: board([battery, part('p1', 'button', 0, -140), part('z1', 'buzzer', 200, 0, 90)], ['+1 -1', 'c3 c6', 'd6 d10'], '+6 a6', '-10 a10'),
        stock: { battery: 1, button: 1, buzzer: 1 },
        rows: [
          { buttons: [false], buzzers: ['silent'] },
          { buttons: [true], buzzers: ['loud'] },
        ],
      },
      {
        id: 'board-volume',
        title: 'Volume knob',
        task: 'The buzzer must get louder when you turn right.',
        learned: 'The knob works with either outer leg. Which one you use decides which way is louder.',
        start: board(
          [battery, part('v1', 'potentiometer', 0, -140, 0, { ohms: 1000, knob: 1 }), part('z1', 'buzzer', 200, 0, 90)],
          ['+1 -1', 'd3 d5 d7', 'c10 c13'], '+3 a3', 'a5 a10', '-13 a13',
        ),
        stock: { battery: 1, potentiometer: 1, buzzer: 1 },
        rows: [
          { knobs: [0], buzzers: ['quiet'] },
          { knobs: [1], buzzers: ['loud'] },
        ],
      },
      {
        id: 'board-belt',
        title: 'Seat belt alarm',
        task: 'Beep when the car is on and the seat belt is open.',
        learned: 'The closed belt lets the current go around the buzzer. The resistor prevents a short circuit.',
        start: board(
          [
            battery, part('s1', 'switch', -80, -140, 0, { closed: false }), part('r1', 'resistor', 100, -140, 0, { ohms: 100 }),
            part('z1', 'buzzer', 200, 0, 90),
          ],
          ['+1 -1', 'c2 c5', 'd5 d9', 'b9 b12'], '+2 a2', '-12 a12',
        ),
        stock: { battery: 1, switch: 2, resistor: 1, buzzer: 1 },
        rows: [
          { switches: [false, false], buzzers: ['silent'] },
          { switches: [true, false], buzzers: ['beeps'] },
          { switches: [true, true], buzzers: ['silent'] },
        ],
      },
      {
        id: 'board-truck',
        title: 'Reversing truck',
        task: 'Finish the truck alarm. It must beep on and off.',
        learned: 'The transistors switch each other off, over and over. While one capacitor fills up, the buzzer is silent.',
        start: board(
          TRUCK.parts.filter((p) => p.type !== 'capacitor'),
          ['+1 -1', '+6 c6', 'c2 c5', '+9 c9', 'c13 c10', 'j5 j6 j7', 'j10 j9 j8'],
          '+2 a2', 'e5 f5', 'e6 f6', 'e9 f9', 'e10 f10', '-7 a7', 'e7 f7', '-8 a8', 'e8 f8',
        ),
        plan: TRUCK,
        stock: { battery: 1, resistor: 2, lamp: 1, buzzer: 1, transistor: 2, capacitor: 2 },
        rows: [{ buzzers: ['pulses'] }],
      },
    ],
  },
  {
    title: 'Circuit boards',
    badge: 'pcb',
    levels: [
      {
        id: 'copper-line',
        title: 'Copper lines',
        task: 'Draw a line between the two pads of the same color.',
        learned: 'A copper line does the same job as a wire.',
        start: pcb([11, 7], LOOP.parts, ['3 0', '3 4'], '7,0 7,4'),
        plan: LOOP,
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
        introduces: 'pcb',
        hint: { kind: 'draw', from: [3, 0], to: [3, 4] },
      },
      {
        id: 'copper-detour',
        title: 'The long way around',
        task: 'Connect the last two pads. The lines must not touch.',
        learned: 'Copper lines that touch are connected. So this line needs its own way.',
        start: pcb([11, 8], LOOP.parts, ['3 0', '7 5 180'], '3,0 3,2 7,2 7,5'),
        plan: LOOP,
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
      },
      {
        id: 'copper-bridge',
        title: 'One line too many',
        task: 'The battery overheats. Remove the wrong copper line.',
        learned: 'The wrong line connected + directly to −.',
        start: pcb([11, 8], PAIR.parts, ['3 0', '3 2 90', '7 2 90'], '3,0 3,2', '3,2 7,2', '3,6 7,6', '7,0 9,0 9,6 7,6', '5,2 5,6'),
        plan: PAIR,
        stock: { battery: 1, lamp: 2 },
        rows: [{ lamps: ['bright', 'bright'] }],
      },
      {
        id: 'copper-turn',
        title: 'No way around',
        task: 'Turn the lamp so that the two lines do not cross.',
        learned: 'Good places for the parts make short lines.',
        // All four pads sit on the edge, and their colors alternate. So no line can go around the other one.
        start: pcb([5, 7], LOOP.parts, ['0 0', '4 6 180']),
        plan: LOOP,
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
      },
    ],
  },
  {
    title: 'Repair a circuit board',
    badge: 'meter',
    levels: [
      {
        id: 'pcb-probe',
        title: 'Touch the pads',
        task: 'Make the multimeter show 4.5 V.',
        learned: 'A thin coat covers the copper lines. Only the pads are bare metal, so that is where the probes touch.',
        start: pcb(
          [11, 8],
          [battery, part('l1', 'lamp', 0, -140), part('l2', 'lamp', 200, 0, 90), part('m1', 'meter', 0, 100, 0, { mode: 'V' })],
          ['3 0', '1 3 90', '9 7 270', '- 1,7'], '3,0 3,1 1,1 1,3', '1,7 9,7', '9,3 9,1 7,1 7,0',
        ),
        stock: { battery: 1, lamp: 2, meter: 1 },
        rows: [{ meters: ['4.5 V'] }],
        hint: { kind: 'touch', pin: 0, to: [3, 0] },
      },
      {
        id: 'pcb-crack',
        title: 'Broken line',
        task: 'Find the broken copper line and draw it again.',
        learned: 'The multimeter shows 4.5 V between the two ends of the broken line, and 0 V at the good ones.',
        start: withCrack('8,8 9,8', pcb(
          [11, 9],
          [battery, part('l1', 'lamp', -60, -140), part('l2', 'lamp', 120, -140), part('l3', 'lamp', 240, 0, 90), part('m1', 'meter', 40, 60, 0, { mode: 'V' })],
          ['3 0', '1 2 90', '3 8', '9 6 270', '- -'], '3,0 3,1 1,1 1,2', '1,6 1,8 3,8', '7,8 9,8 9,6', '9,2 9,1 7,1 7,0',
        )),
        stock: { battery: 1, lamp: 3, meter: 1 },
        rows: [{ lamps: ['lit', 'lit', 'lit'] }],
      },
      {
        id: 'pcb-current',
        title: 'Cut to measure',
        task: 'Measure the current of the LED.',
        learned: 'Without the line, the current has only one way left. It leads through the multimeter.',
        start: pcb(
          [11, 8],
          [battery, part('r1', 'resistor', 0, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90), part('m1', 'meter', 0, 60, 0, { mode: 'A' })],
          ['3 0', '1 2 90', '9 6 270', '- -'], '3,0 3,1 1,1 1,2', '1,6 1,7 9,7 9,6', '9,3 9,1 7,1 7,0',
        ),
        stock: { battery: 1, resistor: 1, led: 1, meter: 1 },
        rows: [{ leds: ['lit'], meters: ['11 mA'] }],
      },
      {
        id: 'pcb-largest',
        title: 'Too much resistance',
        task: 'Replace the largest resistor with a copper line.',
        learned: 'The same current flows through all of them, so the largest resistor has the largest voltage.',
        start: pcb(
          [13, 9],
          [
            battery, ...[47, 470, 47].map((ohms, i) => part(`r${i + 1}`, 'resistor', -80 + 140 * i, -140, 0, { ohms, unmarked: true })),
            part('d1', 'led', 280, 20, 90), part('m1', 'meter', 60, 60, 0, { mode: 'V' }),
          ],
          ['4 0', '1 2 90', '2 8', '7 8', '11 6 270', '- -'], '4,0 4,1 1,1 1,2', '1,6 1,8 2,8', '6,8 7,8', '11,8 11,6', '11,3 11,1 8,1 8,0',
        ),
        stock: { battery: 1, resistor: 3, led: 1, meter: 1 },
        rows: [{ leds: ['bright'] }],
      },
    ],
  },
  {
    title: 'Design a circuit board',
    badge: 'led',
    levels: [
      {
        id: 'pcb-switch',
        title: 'Lamp and switch',
        task: 'Connect the parts like in the schematic.',
        learned: 'Schematic and board show the same connections.',
        start: pcb([11, 9], SWITCHED.parts, ['3 0', '1 3', '5 6']),
        plan: SWITCHED,
        stock: { battery: 1, switch: 1, lamp: 1 },
        rows: onOff,
      },
      {
        id: 'pcb-place',
        title: 'Your own layout',
        task: 'Place the parts, then draw the copper lines.',
        learned: 'You decided where every part and every line goes.',
        start: pcb([11, 9], [battery], ['3 0']),
        plan: INDICATOR,
        stock: { battery: 1, switch: 1, resistor: 1, led: 1 },
        rows: [
          { switches: [false], leds: ['dark'] },
          { switches: [true], leds: ['lit'] },
        ],
        hint: { kind: 'tray' },
      },
      {
        id: 'pcb-sides',
        title: 'Two sides',
        task: 'Two lines must cross. Draw one on the bottom side.',
        learned: 'Lines on different sides of the board do not touch.',
        start: pcb([11, 11, 2], CROSSED.parts, ['3 0', '1 2 90', '9 2 90', '6 9', '4 9 180'], '3,0 3,1 1,1 1,2', '3,1 9,1 9,2'),
        plan: CROSSED,
        stock: { battery: 1, switch: 2, lamp: 2 },
        rows: [
          { switches: [true, false], lamps: ['lit', 'dark'] },
          { switches: [false, true], lamps: ['dark', 'lit'] },
        ],
      },
      {
        id: 'pcb-blinker',
        title: 'Blinking board',
        task: 'Build the blinking lamp as a circuit board.',
        learned: 'You designed a circuit board that works on its own!',
        start: pcb([13, 11, 2], [battery, BLINKER.parts[1]], ['4 0', '4 7']),
        plan: BLINKER,
        stock: { battery: 1, relay: 1, resistor: 1, lamp: 1, capacitor: 1 },
        rows: [{ lamps: ['blink'] }],
      },
    ],
  },
  {
    title: 'Circuit board controls',
    badge: 'potentiometer',
    levels: [
      {
        id: 'pcb-fader',
        title: 'Three pads',
        task: 'Connect the knob to the battery and to both lamps.',
        learned: 'The pad in the middle belongs to the knob. The other two pads are the ends of the resistor.',
        start: pcb([13, 9], FADER.parts, ['4 0', '8 5 180', '1 3 90', '11 3 90'], '1,7 1,8 11,8 11,7', '11,8 12,8 12,0 8,0'),
        plan: FADER,
        stock: { battery: 1, potentiometer: 1, lamp: 2 },
        rows: [
          { knobs: [0], lamps: ['bright', 'dim'] },
          { knobs: [1], lamps: ['dim', 'bright'] },
        ],
      },
      {
        id: 'pcb-reversed',
        title: 'Turned around',
        task: 'The lamp stays dark. Repair the board.',
        learned: 'C and E were swapped. On a board, every pad has its own job.',
        start: pcb(
          [13, 11], DRIVER.parts, ['4 0', '1 2 90', '3 8', '10 10 270', '10 1 90'],
          '4,0 4,1 1,1 1,2', '4,1 10,1', '1,6 1,8 3,8', '7,8 11,8', '10,5 10,6', '10,10 12,10 12,0 8,0',
        ),
        plan: DRIVER,
        stock: { battery: 1, button: 1, resistor: 1, transistor: 1, lamp: 1 },
        rows: [
          { buttons: [false], lamps: ['dark'] },
          { buttons: [true], lamps: ['bright'] },
        ],
      },
      {
        id: 'pcb-alarm',
        title: 'Alarm board',
        task: 'The switch is a door. Light the lamp when it opens.',
        learned: 'You designed an alarm that a door can set off!',
        start: pcb([13, 11, 2], [ALARM.parts[0]], ['4 0']),
        plan: ALARM,
        stock: { battery: 1, switch: 1, resistor: 1, transistor: 1, lamp: 1 },
        rows: [
          { switches: [true], lamps: ['dark'] },
          { switches: [false], lamps: ['bright'] },
        ],
      },
      {
        id: 'pcb-turns',
        title: 'Taking turns',
        task: 'Make the two lamps blink in turn.',
        learned: 'Each transistor switches the other one off. You designed a flasher without any moving part!',
        start: pcb(
          [15, 12, 2], ['b1', 't1', 't2', 'l1', 'l2'].map((id) => TURNS.parts.find((p) => p.id === id)!), ['5 0', '2 9', '12 10 180', '2 1 90', '12 1 90'],
          '5,0 5,1 2,1', '5,1 12,1', '2,5 2,9', '12,5 12,10', '6,9 6,11 14,11 14,0 9,0', '8,10 8,11',
        ),
        plan: TURNS,
        stock: { battery: 1, transistor: 2, lamp: 2, resistor: 2, capacitor: 2 },
        rows: [{ lamps: ['blink', 'blink'], alternate: true }],
      },
    ],
  },
  {
    title: 'Circuit board sensors',
    badge: 'sensor',
    levels: [
      {
        id: 'pcb-night',
        title: 'Night light board',
        task: 'The LED must glow only in the dark.',
        learned: 'In bright light, the sensor takes the current away from the LED.',
        start: pcb([13, 9], NIGHT.parts, ['4 0', '1 2 90', '5 4', '11 6 270'], '4,0 4,1 1,1 1,2', '11,3 11,1 8,1 8,0'),
        plan: NIGHT,
        stock: { battery: 1, resistor: 1, sensor: 1, led: 1 },
        rows: [
          { sensors: [1], leds: ['dark'] },
          { sensors: [0], leds: ['lit'] },
        ],
      },
      {
        id: 'pcb-daylight',
        title: 'On by day',
        task: 'The lamp is on by day too. Repair the board.',
        learned: 'The line of the sensor was broken. So the sensor could not take the small current away.',
        start: withCrack('8,10 9,10', pcb(
          [13, 11], [...STREET.parts, part('m1', 'meter', 300, 80, 90, { mode: 'V' })], ['4 0', '1 2 90', '3 8', '10 6 90', '10 1 90', '- -'],
          '4,0 4,1 1,1 1,2', '4,1 10,1', '10,5 10,6', '1,6 1,8 3,8', '1,6 8,6 8,8 9,8', '7,8 7,10 10,10', '10,10 12,10 12,0 8,0',
        )),
        stock: { battery: 1, resistor: 1, sensor: 1, transistor: 1, lamp: 1, meter: 1 },
        rows: [
          { sensors: [1], lamps: ['dark'] },
          { sensors: [0], lamps: ['bright'] },
        ],
      },
      {
        id: 'pcb-fan',
        title: 'Sunny day fan',
        task: 'Design a board with a fan that runs only in the sun.',
        learned: 'Sensor and resistor have changed places. So now it is the light that turns the transistor on.',
        start: pcb([13, 11, 2], [FAN.parts[0]], ['4 0']),
        plan: FAN,
        stock: { battery: 1, sensor: 1, resistor: 1, transistor: 1, motor: 1 },
        rows: [
          { sensors: [0], motors: ['still'] },
          { sensors: [1], motors: ['right'] },
        ],
      },
      {
        id: 'pcb-barrier',
        title: 'Light barrier',
        task: 'The lamp must stay on after one shadow.',
        learned: 'You designed a light barrier. Lifts use one to notice when somebody stands in the door.',
        start: pcb(
          [15, 12, 2], ['b1', 'k1', 't1'].map((id) => BARRIER.parts.find((p) => p.id === id)!), ['5 0', '2 8', '8 8'],
          '5,0 5,1 0,1 0,8 2,8', '6,8 8,8', '9,0 14,0 14,8 12,8',
        ),
        plan: BARRIER,
        stock: { battery: 1, relay: 1, transistor: 1, resistor: 1, sensor: 1, lamp: 1 },
        rows: [
          { sensors: [1], lamps: ['dark'] },
          { sensors: [0], lamps: ['lit'] },
          { sensors: [1], lamps: ['lit'] },
        ],
      },
    ],
  },
  {
    title: 'Circuit board buzzers',
    badge: 'buzzer',
    levels: [
      {
        id: 'pcb-horn',
        title: 'Silent horn',
        task: 'The horn of the bicycle makes no sound. Repair it.',
        learned: 'The + side of the buzzer has to face the + side of the battery, on a board just like on the table.',
        start: pcb(
          [11, 9], [battery, part('p1', 'button', 0, -140), part('z1', 'buzzer', 200, 0, 90)], ['3 0', '1 2 90', '9 2 90'],
          '3,0 3,1 1,1 1,2', '1,6 1,8 9,8 9,6', '9,2 9,1 7,1 7,0',
        ),
        stock: { battery: 1, button: 1, buzzer: 1 },
        rows: [
          { buttons: [false], buzzers: ['silent'] },
          { buttons: [true], buzzers: ['loud'] },
        ],
      },
      {
        id: 'pcb-quiet',
        title: 'Too loud',
        task: 'Add a resistor, so that the bell becomes quiet.',
        learned: 'You had to cut the line first. Otherwise the current would have gone around the resistor.',
        start: pcb(
          [11, 9], [battery, part('p1', 'button', 0, -140), part('z1', 'buzzer', 200, 0, 90)], ['3 0', '1 2 90', '9 6 270'],
          '3,0 3,1 1,1 1,2', '1,6 1,8 9,8 9,6', '9,2 9,1 7,1 7,0',
        ),
        stock: { battery: 1, button: 1, resistor: 1, buzzer: 1 },
        rows: [
          { buttons: [false], buzzers: ['silent'] },
          { buttons: [true], buzzers: ['quiet'] },
        ],
      },
      {
        id: 'pcb-fridge',
        title: 'Fridge board',
        task: 'Finish the alarm. It must wait before it beeps.',
        learned: 'You built a real fridge alarm! The large capacitor makes it wait.',
        start: pcb(
          [15, 12, 2], ['b1', 'o1', 't1', 'z1'].map((id) => FRIDGE.parts.find((p) => p.id === id)!), ['5 0', '1 2 90', '13 6 90', '13 1 90'],
          '5,0 5,1 1,1 1,2', '5,1 13,1', '13,5 13,6', '13,10 14,10 14,0 9,0',
        ),
        plan: FRIDGE,
        stock: { battery: 1, sensor: 1, resistor: 2, capacitor: 1, transistor: 1, buzzer: 1 },
        rows: [
          { sensors: [0], buzzers: ['silent'] },
          { sensors: [1], buzzers: ['silent'], delay: 1 },
          { sensors: [1], buzzers: ['loud'], seconds: 3 },
        ],
      },
      {
        id: 'pcb-burglar',
        title: 'Burglar alarm',
        task: 'The alarm must keep beeping until the key stops it.',
        learned: 'One step on the button is enough, because then the relay holds itself. You designed a real alarm!',
        start: pcb([15, 12, 2], [BURGLAR.parts[0]], ['5 0']),
        plan: BURGLAR,
        stock: { battery: 1, switch: 1, button: 1, relay: 1, buzzer: 1 },
        rows: [
          { switches: [true], buttons: [true], buzzers: ['loud'] },
          { switches: [true], buttons: [false], buzzers: ['loud'] },
          { switches: [false], buttons: [false], buzzers: ['silent'] },
        ],
      },
    ],
  },
  {
    title: 'Diodes',
    badge: 'diode',
    levels: [
      {
        id: 'one-way-fan',
        title: 'One-way fan',
        task: 'The fan must never turn backwards.',
        learned: 'The diode lets current through only in the direction of its arrow. So the battery can be turned around safely.',
        introduces: 'diode',
        start: { parts: [part('b1', 'battery', -140, 0, 90), part('e1', 'motor', 140, 0, 90)], wires: wires('e1.1 b1.1') },
        stock: { battery: 1, motor: 1, diode: 1 },
        rows: [
          { turned: [false], motors: ['right'] },
          { turned: [true], motors: ['still'] },
        ],
        hint: { kind: 'tray' },
      },
      {
        id: 'spare-battery',
        title: 'Spare battery',
        task: 'One battery must take over when the switch opens.',
        learned: 'Two batteries push harder than one, so the diode blocks. When they are off, the spare battery takes over.',
        start: {
          parts: [
            part('b1', 'battery', -240, -80, 90), part('b2', 'battery', -240, 60, 90), part('s1', 'switch', -100, -200, 0, { closed: true }),
            part('b3', 'battery', 0, 60, 90), part('l1', 'lamp', 180, -20, 90),
          ],
          wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b2.1', 'b1.1 b2.0', 'b3.1 b2.1'),
        },
        stock: { battery: 3, switch: 1, lamp: 1, diode: 1 },
        rows: [
          { switches: [true], lamps: ['bright'] },
          { switches: [false], lamps: ['lit'] },
        ],
      },
      {
        id: 'two-for-one',
        title: 'Two for one',
        task: 'One switch must turn on both lamps, the other only one.',
        learned: 'A wire would lead current both ways. The diode leads it to the other lamp, but never back.',
        start: board(
          [
            part('b1', 'battery', -280, 0, 90), part('s1', 'switch', -140, -160, 0, { closed: false }), part('s2', 'switch', 140, -160, 180, { closed: false }),
            part('l1', 'lamp', -60, 0, 90), part('l2', 'lamp', 60, 0, 90),
          ],
          ['+1 -1', 'c1 c4', 'c12 c9', 'h4 h7', 'i9 i7'], '+2 a1', '+12 a12', 'e4 f4', 'e9 f9', '-7 a7', 'e7 f7',
        ),
        stock: { battery: 1, switch: 2, lamp: 2, diode: 1 },
        rows: [
          { switches: [true, false], lamps: ['lit', 'dark'] },
          { switches: [false, true], lamps: ['lit', 'lit'] },
        ],
      },
      {
        id: 'pcb-rectifier',
        title: 'Always to the right',
        task: 'The fan must turn right, however the battery sits.',
        learned: 'Four diodes lead the current into the fan from the same side every time. This is called a rectifier.',
        start: pcb(
          [13, 11], [
            part('b1', 'battery', -260, 0, 90), part('e1', 'motor', 220, 0, 90), part('g1', 'diode', -80, -80, 270), part('g2', 'diode', 80, 80, 270),
          ],
          ['4 0', '6 6 90', '4 1 90', '11 5 270'], '4,0 4,1', '8,0 11,0 11,1', '4,5 4,6 6,6', '6,10 11,10 11,5',
        ),
        stock: { battery: 1, motor: 1, diode: 4 },
        rows: [
          { turned: [false], motors: ['right'] },
          { turned: [true], motors: ['right'] },
        ],
      },
    ],
  },
  {
    title: 'Heat sensors',
    badge: 'thermistor',
    levels: [
      {
        id: 'hot-fan',
        title: 'Fan for hot days',
        task: 'The fan must start by itself when it gets hot.',
        learned: 'When it is hot, the sensor leads enough current into B. When it is cold, the resistor keeps B close to −.',
        introduces: 'thermistor',
        start: {
          parts: [part('b1', 'battery', -240, 0, 90), part('t1', 'transistor', 100, 40), part('e1', 'motor', 120, -120, 90), part('r1', 'resistor', -60, 140, 0, { ohms: 1000 })],
          wires: wires('b1.0 e1.0', 'e1.1 t1.0', 't1.2 b1.1', 't1.1 r1.1', 'r1.0 b1.1'),
        },
        stock: { battery: 1, thermistor: 1, resistor: 1, transistor: 1, motor: 1 },
        rows: [
          { heats: [0], motors: ['still'] },
          { heats: [1], motors: ['right'] },
        ],
      },
      {
        id: 'blue-or-red',
        title: 'Blue or red',
        task: 'Blue light when it is cold, red light when it is hot.',
        learned: 'When the sensor is hot, the red LED keeps the voltage too low for the blue one.',
        start: {
          parts: [
            part('b1', 'battery', -240, 0, 90), part('r1', 'resistor', -100, -120, 0, { ohms: 220 }),
            part('d1', 'led', 40, 20, 90, { tint: 'blue' }), part('d2', 'led', 220, 20, 90, { tint: 'red' }),
          ],
          wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 'd2.1 d1.1'),
        },
        stock: { battery: 1, resistor: 1, thermistor: 1, led: 2 },
        rows: [
          { heats: [0], leds: ['lit', 'dark'] },
          { heats: [1], leds: ['dark', 'lit'] },
        ],
      },
      {
        id: 'too-early',
        title: 'Too early',
        task: 'The fire alarm beeps on warm days too. Repair it.',
        learned: 'A smaller resistor gets a smaller share of the voltage. So it takes more heat to turn on the transistor.',
        start: board(
          [
            part('b1', 'battery', -240, 0, 90), part('h1', 'thermistor', -80, -100, 90, { heat: 0.3 }), part('r1', 'resistor', -80, 100, 90, { ohms: 1000 }),
            part('t1', 'transistor', 120, 0), part('z1', 'buzzer', 140, -140, 90),
          ],
          ['+1 -1', 'c5 c8', 'd8 d12', 'h7 h8 h9', 'h2 h5'], '+5 a5', '-12 a12', 'e8 f8', 'j9 j13', 'e13 f13', '-13 a13', 'j5 j7', '+2 a2', 'e2 f2',
        ),
        stock: { battery: 1, thermistor: 1, resistor: 1, transistor: 1, buzzer: 1 },
        rows: [
          { heats: [0.3], buzzers: ['silent'] },
          { heats: [1], buzzers: ['loud'] },
        ],
      },
      {
        id: 'pcb-fire-alarm',
        title: 'Fire alarm',
        task: 'The alarm must keep beeping when it cools down.',
        learned: 'The heat only starts the relay. After that, the relay holds itself. You designed a real fire alarm!',
        start: pcb(
          [15, 12, 2], ['b1', 'k1', 't1'].map((id) => FIRE.parts.find((p) => p.id === id)!), ['5 0', '2 8', '8 8'],
          '5,0 5,1 0,1 0,8 2,8', '6,8 8,8', '9,0 14,0 14,8 12,8',
        ),
        plan: FIRE,
        stock: { battery: 1, relay: 1, transistor: 1, resistor: 1, thermistor: 1, buzzer: 1 },
        rows: [
          { heats: [0], buzzers: ['silent'] },
          { heats: [1], buzzers: ['loud'] },
          { heats: [0], buzzers: ['loud'] },
        ],
      },
    ],
  },
  {
    title: 'Number displays',
    badge: 'display',
    levels: [
      {
        id: 'two-or-three',
        title: 'Two or three?',
        task: 'The display shows a 2. Turn it into a 3.',
        learned: 'Every bar has its own leg. The letters tell which one.',
        introduces: 'display',
        start: {
          parts: [part('b1', 'battery', -200, 0, 90), part('n1', 'display', 60, 0)],
          wires: wires('b1.1 n1.2', 'b1.0 n1.7', 'b1.0 n1.5', 'b1.0 n1.4', 'b1.0 n1.0', 'n1.0 n1.1'),
        },
        stock: { battery: 1, display: 1 },
        rows: [{ shows: ['3'] }],
      },
      {
        id: 'one-to-seven',
        title: 'From 1 to 7',
        task: 'The switch must change the 1 into a 7.',
        learned: 'The 7 has the same bars as the 1, and one more. The switch adds it.',
        start: {
          parts: [part('b1', 'battery', -240, 0, 90), part('n1', 'display', 120, 0)],
          wires: wires('b1.1 n1.2'),
        },
        stock: { battery: 1, switch: 1, display: 1 },
        rows: [
          { switches: [false], shows: ['1'] },
          { switches: [true], shows: ['7'] },
        ],
      },
      {
        id: 'two-digits',
        title: 'Two digits',
        task: 'One button must show a 1, the other one a 7.',
        learned: 'The diode leads the current of the 7 to the bars of the 1. In the other direction, it blocks.',
        start: board(
          [part('b1', 'battery', -280, 0, 90), part('n1', 'display', 160, 0), part('p1', 'button', -80, 160)],
          ['+1 -1', 'h9 h10 h11 h12 c12 c11 c10 c9', 'h2 h5'], '+2 a2', 'e2 f2', '-14 a14', 'e14 f14', 'j14 j11', 'j5 j12', 'a12 a13', 'e13 f13', 'j13 i12',
        ),
        stock: { battery: 1, button: 2, diode: 1, display: 1 },
        rows: [
          { buttons: [true, false], shows: ['1'] },
          { buttons: [false, true], shows: ['7'] },
        ],
      },
      {
        id: 'pcb-cold-hot',
        title: 'Cold or hot',
        task: 'The switch must change the C into an H.',
        learned: 'C and H share two bars. The relay takes care of the other five.',
        start: pcb(
          [16, 13, 2], ['b1', 'k1', 'n1'].map((id) => C_OR_H.parts.find((p) => p.id === id)!), ['5 0', '1 8', '8 10'],
          '5,0 5,1 0,1 0,8 1,8', '0,4 1,4', '5,1 10,1 10,4', '0,8 0,12 8,12 8,10', '9,0 15,0 15,12 12,12 12,10',
        ),
        plan: C_OR_H,
        stock: { battery: 1, relay: 1, switch: 1, display: 1 },
        rows: [
          { switches: [false], shows: ['C'] },
          { switches: [true], shows: ['H'] },
        ],
      },
    ],
  },
  {
    title: 'Timer chip',
    badge: 'timer',
    levels: [
      {
        id: 'first-chip',
        title: 'The first chip',
        task: 'Fill and empty the capacitor, so that the LED blinks.',
        learned: 'The out leg fills the capacitor. At the upper mark, the chip turns off and empties it again.',
        introduces: 'timer',
        start: {
          parts: [
            part('b1', 'battery', -280, -20, 90), part('u1', 'timer', -100, -20), part('c1', 'capacitor', 160, -20, 90, { uf: 2200 }),
            part('r1', 'resistor', 40, 140, 0, { ohms: 220 }), part('d1', 'led', 220, 140),
          ],
          wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.1 u1.5', 'u1.5 c1.0', 'c1.1 d1.1', 'u1.2 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, timer: 1, capacitor: 1, resistor: 2, led: 1 },
        rows: [{ leds: ['blink'] }],
      },
      {
        id: 'take-turns-chip',
        title: 'Two LEDs, one chip',
        task: 'A second LED must shine while the first one is dark.',
        learned: 'When the chip is off, its out leg leads to −. So an LED between + and out shines then.',
        start: {
          parts: [
            part('b1', 'battery', -280, -20, 90), part('u1', 'timer', -120, -20), part('r2', 'resistor', 40, -20, 90, { ohms: 220 }),
            part('c1', 'capacitor', 180, -20, 90, { uf: 2200 }), part('r1', 'resistor', 0, 140, 0, { ohms: 220 }), part('d1', 'led', 180, 140, 0, { tint: 'green' }),
          ],
          wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.1 u1.5', 'u1.5 r2.0', 'r2.0 c1.0', 'c1.1 d1.1', 'u1.2 r2.1', 'u1.2 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, timer: 1, capacitor: 1, resistor: 3, led: 2 },
        rows: [{ leds: ['blink', 'blink'], alternate: true }],
      },
      {
        id: 'stairway-light',
        title: 'Stairway light',
        task: 'After one press, the LED must shine for a while.',
        learned: 'The button turns the chip on. When the capacitor is full, the chip turns off and empties it for the next time.',
        start: board(
          [
            part('b1', 'battery', -280, 0, 90), part('u1', 'timer', -60, 0), part('r1', 'resistor', -120, 160, 0, { ohms: 1000 }), part('r2', 'resistor', 100, -140, 0, { ohms: 470 }),
            part('c1', 'capacitor', 200, 0, 90, { uf: 4700 }), part('r3', 'resistor', 60, 160, 0, { ohms: 220 }), part('d1', 'led', 200, 160),
          ],
          ['+1 -1', 'f6 f7 f8 f9 e9 e8 e7 e6', 'g2 g7', 'c2 c8', 'b8 b11', 'h8 h11', 'i11 i13'],
          '+2 a2', 'e2 f2', '-4 a4', 'e4 f4', 'j4 j6', '+6 a6', '-11 a11', '-13 a13', 'e13 f13',
        ),
        stock: { battery: 1, timer: 1, button: 1, resistor: 3, capacitor: 1, led: 1 },
        rows: [
          { buttons: [false], leds: ['dark'] },
          { buttons: [true], leds: ['lit'] },
          { buttons: [false], leds: ['fading'], glow: 1 },
        ],
      },
      {
        id: 'pcb-chip-alarm',
        title: 'Alarm clock',
        task: 'Build the circuit that beeps on and off.',
        learned: 'One chip, one resistor and one capacitor are enough to beep.',
        start: pcb(
          [16, 14], ['b1', 'u1', 'z1'].map((id) => BEEPER.parts.find((p) => p.id === id)!), ['5 0', '5 8', '10 10'],
          '5,0 5,4', '5,2 13,2 13,8 11,8', '9,0 15,0 15,13 1,13 1,8 5,8', '14,10 15,10', '9,4 9,6 7,6 7,8',
        ),
        plan: BEEPER,
        stock: { battery: 1, timer: 1, resistor: 1, capacitor: 1, buzzer: 1 },
        rows: [{ buzzers: ['pulses'] }],
      },
    ],
  },
  {
    title: 'Speaker',
    badge: 'speaker',
    levels: [
      {
        id: 'click-to-tone',
        title: 'From click to tone',
        task: 'The speaker only clicks. Make it play a high tone.',
        learned: 'Many quick pushes make a tone. A small capacitor is full in no time, so the chip pushes quickly.',
        introduces: 'speaker',
        start: {
          parts: [
            part('b1', 'battery', -280, -20, 90), part('u1', 'timer', -120, -20), part('r1', 'resistor', 40, -20, 90, { ohms: 1000 }),
            part('c1', 'capacitor', 180, -20, 90, { uf: 1000 }), part('a1', 'speaker', 0, 140),
          ],
          wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.1 u1.5', 'u1.5 r1.0', 'r1.0 c1.0', 'c1.1 a1.1', 'u1.2 r1.1', 'u1.2 a1.0', 'a1.1 b1.1'),
        },
        stock: { battery: 1, timer: 1, resistor: 1, capacitor: 1, speaker: 1 },
        rows: [{ tones: ['high'] }],
      },
      {
        id: 'light-organ',
        title: 'Light organ',
        task: 'More light must make the tone higher.',
        learned: 'In bright light, the sensor lets more current through. The capacitor fills sooner, so the tone gets higher.',
        start: board(
          [part('b1', 'battery', -280, 0, 90), part('u1', 'timer', -80, 0), part('c1', 'capacitor', 200, 0, 90, { uf: 1 })],
          ['+1 -1', 'f6 f7 f8 f9 e9 e8 e7 e6', 'b11 b14'],
          '+6 a6', '-4 a4', 'e4 f4', 'h4 h6', 'h7 h11', 'f11 e11', 'c8 c11', '-14 a14',
        ),
        stock: { battery: 1, timer: 1, sensor: 1, capacitor: 1, speaker: 1 },
        rows: [
          { sensors: [0.35], tones: ['low'] },
          { sensors: [0.8], tones: ['high'] },
        ],
      },
      {
        id: 'three-notes',
        title: 'Three notes',
        task: 'Each button must play its own note.',
        learned: 'Every button leads the current through another resistor. Less resistance makes a higher note.',
        start: {
          parts: [
            part('b1', 'battery', -300, -20, 90), part('u1', 'timer', -140, -20), part('c1', 'capacitor', 280, -20, 90, { uf: 1 }), part('a1', 'speaker', -160, 160, 180),
            part('p1', 'button', 20, 120), part('r1', 'resistor', 160, 120, 0, { ohms: 4700 }), part('p2', 'button', 20, 240), part('r2', 'resistor', 160, 240, 0, { ohms: 2200 }),
          ],
          wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.1 u1.5', 'u1.5 c1.0', 'c1.1 a1.1', 'u1.2 p1.0', 'p1.1 r1.0', 'r1.1 c1.0', 'u1.2 a1.0', 'a1.1 b1.1', 'u1.2 p2.0', 'p2.1 r2.0', 'r2.1 c1.0'),
        },
        stock: { battery: 1, timer: 1, button: 3, resistor: 3, capacitor: 1, speaker: 1 },
        rows: [
          { buttons: [false, false, false], tones: ['silent'] },
          { buttons: [true, false, false], tones: ['low'] },
          { buttons: [false, true, false], tones: ['middle'] },
          { buttons: [false, false, true], tones: ['high'] },
        ],
      },
      {
        id: 'siren',
        title: 'Siren',
        task: 'The tone must go up and down like a siren.',
        learned: 'The slow chip moves the upper mark of the quick one. So the tone changes again and again.',
        start: {
          parts: [
            part('b1', 'battery', -320, 0, 90), part('u1', 'timer', -180, 0), part('r1', 'resistor', -20, -40, 90, { ohms: 1000 }), part('c1', 'capacitor', -20, 120, 90, { uf: 470 }),
            part('u2', 'timer', 140, 0), part('r2', 'resistor', 120, 180, 0, { ohms: 1000 }), part('c2', 'capacitor', 260, 180, 0, { uf: 1 }),
            part('r3', 'resistor', -200, 180, 0, { ohms: 10000 }), part('a1', 'speaker', 300, 0, 90),
          ],
          wires: wires(
            'b1.0 u1.7', 'b1.1 u1.0', 'u1.1 u1.5', 'u1.1 c1.0', 'r1.1 c1.0', 'u1.2 r1.0', 'c1.1 b1.1',
            'u1.7 u2.7', 'u2.0 c1.1', 'u2.1 u2.5', 'u2.1 c2.0', 'r2.1 c2.0', 'u2.2 r2.0', 'c2.1 a1.1', 'u2.2 a1.0', 'c2.1 c1.1',
          ),
        },
        stock: { battery: 1, timer: 2, resistor: 3, capacitor: 2, speaker: 1 },
        rows: [{ tones: ['siren'] }],
      },
    ],
  },
  {
    title: 'Tilt switch',
    badge: 'tilt',
    levels: [
      {
        id: 'lean-right',
        title: 'Leaning right',
        task: 'The lamp lights up on the wrong side. Change that.',
        learned: 'The ball always rolls to the lower end of its tube. The two contacts are only at one end.',
        introduces: 'tilt',
        start: {
          parts: [part('b1', 'battery', -200, 0, 90), part('f1', 'tilt', 0, -140, 180, { lean: 0 }), part('l1', 'lamp', 200, 0, 90)],
          wires: wires('b1.0 f1.1', 'f1.0 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, tilt: 1, lamp: 1 },
        rows: [{ lean: 'left', lamps: ['dark'] }, { lean: 'level', lamps: ['dark'] }, { lean: 'right', lamps: ['lit'] }],
        hint: { kind: 'part', id: 'f1' },
      },
      {
        id: 'safe-lamp',
        title: 'Safe lamp',
        task: 'The lamp must go out when it falls over.',
        learned: 'While the tube stands upright, the ball rests on the contacts. Heaters turn off in the same way when they fall over.',
        start: { parts: [part('b1', 'battery', -200, 0, 90), part('l1', 'lamp', 200, 0, 90)], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, tilt: 1, lamp: 1 },
        rows: [{ lean: 'level', lamps: ['lit'] }, { lean: 'left', lamps: ['dark'] }, { lean: 'right', lamps: ['dark'] }],
        hint: { kind: 'tray' },
      },
      {
        id: 'which-way',
        title: 'Which way?',
        task: 'Each side needs its own light.',
        learned: 'The two tubes point in opposite directions, so only one ball at a time can be on its contacts.',
        start: board(
          [part('b1', 'battery', -240, 0, 90), part('l1', 'lamp', 60, 100, 90), part('l2', 'lamp', 220, 100, 90)],
          ['+1 -1', 'h2 h5', 'h9 h12'],
          '+5 a5', 'e2 f2', '-5 j5', '+12 a12', 'e9 f9', '-12 j12',
        ),
        stock: { battery: 1, tilt: 2, lamp: 2 },
        rows: [{ lean: 'left', lamps: ['lit', 'dark'] }, { lean: 'level', lamps: ['dark', 'dark'] }, { lean: 'right', lamps: ['dark', 'lit'] }],
        hint: { kind: 'tray' },
      },
      {
        id: 'bike-alarm',
        title: 'Bicycle alarm',
        task: 'After one touch, it must beep until the key stops it.',
        learned: 'The ball only gives the first push. Then the relay holds itself, whatever the ball does.',
        start: {
          parts: [
            part('b1', 'battery', -260, 40, 90), part('s1', 'switch', -140, -140, 0, { closed: true }), part('k1', 'relay', 60, -20), part('z1', 'buzzer', 260, 100, 90),
          ],
          wires: wires('b1.0 s1.0', 's1.1 k1.2', 'k1.4 z1.0', 'z1.1 b1.1', 'k1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, relay: 1, buzzer: 1, tilt: 1 },
        rows: [
          { switches: [true], lean: 'level', buzzers: ['silent'] },
          { switches: [true], lean: 'left', buzzers: ['loud'] },
          { switches: [true], lean: 'level', buzzers: ['loud'] },
          { switches: [false], lean: 'level', buzzers: ['silent'] },
        ],
      },
    ],
  },
  {
    title: 'Inventions',
    badge: '!',
    levels: [
      {
        id: 'code-lock',
        title: 'Code lock',
        task: 'Buttons 1 and 3 open it together, but not with button 2.',
        learned: 'Buttons in a row must all be pressed. The relay breaks the path when button 2 is pressed, too.',
        start: {
          parts: [part('b1', 'battery', -280, 0, 90), part('k1', 'relay', 100, -60), part('e1', 'motor', 280, 40, 90)],
          wires: wires('e1.1 b1.1', 'k1.3 e1.0', 'k1.1 b1.1'),
        },
        stock: { battery: 1, motor: 1, button: 3, relay: 1 },
        rows: [
          { buttons: [true, false, true], motors: ['right'] },
          { buttons: [true, false, false], motors: ['still'] },
          { buttons: [false, false, true], motors: ['still'] },
          { buttons: [true, true, true], motors: ['still'] },
        ],
        hint: { kind: 'tray' },
      },
      {
        id: 'night-guard',
        title: 'Night guard',
        task: 'It must beep when it leans right, but only in the dark.',
        learned: 'The transistor only opens in the dark, and the ball only closes when it leans. The alarm needs both.',
        start: {
          parts: [part('b1', 'battery', -280, 0, 90), part('z1', 'buzzer', 200, -140), part('t1', 'transistor', 120, 60), part('r1', 'resistor', -80, -40, 0, { ohms: 1000 })],
          wires: wires('b1.0 z1.0', 't1.2 b1.1', 'b1.0 r1.0', 'r1.1 t1.1'),
        },
        stock: { battery: 1, buzzer: 1, transistor: 1, sensor: 1, resistor: 1, tilt: 1 },
        rows: [
          { sensors: [1], lean: 'level', buzzers: ['silent'] },
          { sensors: [1], lean: 'right', buzzers: ['silent'] },
          { sensors: [0], lean: 'level', buzzers: ['silent'] },
          { sensors: [0], lean: 'right', buzzers: ['loud'] },
        ],
        hint: { kind: 'tray' },
      },
      {
        id: 'curtain',
        title: 'Curtain motor',
        task: 'It must open in the light and close in the dark.',
        learned: 'Between the two batteries there is a middle. From there, the relay can send the current either way.',
        start: {
          parts: [part('b1', 'battery', -280, -80, 90), part('b2', 'battery', -280, 80, 90), part('k1', 'relay', 60, -40), part('e1', 'motor', 280, 40, 90)],
          wires: wires('b1.1 b2.0', 'k1.1 b2.1'),
        },
        stock: { battery: 2, motor: 1, relay: 1, sensor: 1 },
        rows: [{ sensors: [1], motors: ['right'] }, { sensors: [0], motors: ['left'] }],
        hint: { kind: 'tray' },
      },
      {
        id: 'kettle',
        title: 'Kettle',
        task: 'One press heats the water. Hot water turns it off.',
        learned: 'The relay holds itself only while the transistor is open. Heat takes the voltage away from its base.',
        start: {
          parts: [part('b1', 'battery', -300, 0, 90), part('k1', 'relay', 60, -120), part('l1', 'lamp', 300, 0, 90), part('t1', 'transistor', 120, 80), part('r1', 'resistor', -80, 80, 0, { ohms: 1000 })],
          wires: wires('b1.0 k1.2', 'k1.4 l1.0', 'l1.1 b1.1', 't1.2 b1.1', 'b1.0 r1.0', 'r1.1 t1.1'),
        },
        stock: { battery: 1, relay: 1, lamp: 1, button: 1, transistor: 1, thermistor: 1, resistor: 1 },
        rows: [
          { buttons: [false], heats: [0], lamps: ['dark'] },
          { buttons: [true], heats: [0], lamps: ['lit'] },
          { buttons: [false], heats: [0], lamps: ['lit'] },
          { buttons: [false], heats: [1], lamps: ['dark'] },
          { buttons: [false], heats: [0], lamps: ['dark'] },
        ],
        hint: { kind: 'tray' },
      },
    ],
  },
  {
    title: 'Solar power',
    badge: 'solar',
    levels: [
      {
        id: 'sun-fan',
        title: 'Fan in the sun',
        task: 'The fan must turn right, without any battery.',
        learned: 'A solar cell makes current from light. Like a battery, it has a + side that decides the direction.',
        introduces: 'solar',
        start: { parts: [part('y1', 'solar', -200, 0, 270, { shine: 1 }), part('e1', 'motor', 200, 0, 90)], wires: [] },
        stock: { solar: 1, motor: 1 },
        rows: [{ sun: 1, motors: ['right'] }, { sun: 0, motors: ['still'] }],
        hint: { kind: 'connect', from: ['y1', 0], to: ['e1', 0] },
      },
      {
        id: 'two-cells',
        title: 'Two cells',
        task: 'One cell is too weak. Make the lamp bright.',
        learned: 'Side by side, the currents of both cells add up. One behind the other, only their voltages would.',
        start: {
          parts: [part('y1', 'solar', -220, 0, 90, { shine: 1 }), part('l1', 'lamp', 220, 0, 90)],
          wires: wires('y1.0 l1.0', 'l1.1 y1.1'),
        },
        stock: { solar: 2, lamp: 1 },
        rows: [{ sun: 1, lamps: ['bright'] }, { sun: 0, lamps: ['dark'] }],
        hint: { kind: 'tray' },
      },
      {
        id: 'saved-sun',
        title: 'Saved sunshine',
        task: 'The light must stay on for a while after sunset.',
        learned: 'At night, the capacitor would empty through the dark solar cell. The diode closes that way back.',
        start: {
          parts: [
            part('y1', 'solar', -300, 0, 90, { shine: 1 }), part('c1', 'capacitor', 0, 0, 90, { uf: 10000 }),
            part('r1', 'resistor', 140, -140, 0, { ohms: 470 }), part('d1', 'led', 280, 0, 90),
          ],
          wires: wires('y1.0 c1.0', 'c1.0 r1.0', 'r1.1 d1.0', 'd1.1 c1.1', 'c1.1 y1.1'),
        },
        stock: { solar: 1, capacitor: 1, resistor: 1, led: 1, diode: 1 },
        rows: [{ sun: 1, leds: ['lit'] }, { sun: 0, leds: ['fading'], glow: 3 }],
        hint: { kind: 'tray' },
      },
      {
        id: 'garden-light',
        title: 'Garden light',
        task: 'The light burns all day. It must only shine at night.',
        learned: 'By day, the solar cell pulls the voltage at the base below zero. So the transistor stays closed until sunset.',
        start: {
          parts: [
            part('b1', 'battery', -300, 0, 90), part('r1', 'resistor', -60, -140, 0, { ohms: 1000 }), part('t1', 'transistor', 160, 120),
            part('r2', 'resistor', 180, -200, 90, { ohms: 100 }), part('d1', 'led', 180, -40, 90),
          ],
          wires: wires('b1.0 r1.0', 'r1.1 t1.1', 'b1.0 r2.0', 'r2.1 d1.0', 'd1.1 t1.0', 't1.2 b1.1'),
        },
        stock: { battery: 1, resistor: 2, transistor: 1, led: 1, solar: 1 },
        rows: [{ sun: 1, leds: ['dark'] }, { sun: 0, leds: ['lit'] }],
        hint: { kind: 'tray' },
      },
    ],
  },
  {
    title: 'Solar boards',
    badge: 'solar',
    levels: [
      {
        id: 'board-two-cells',
        title: 'Working together',
        task: 'The lamp stays dark in the sun. Repair the circuit.',
        learned: 'One cell was the wrong way round and swallowed the current of the other. Now both push the same way.',
        start: board(
          [part('y1', 'solar', -160, 0, 90, { shine: 1 }), part('y2', 'solar', 40, 0, 270, { shine: 1 }), part('l1', 'lamp', 220, 0, 90)],
          ['b2 b5', 'b12 b9', 'e5 e9'], 'd2 d9', 'c5 c12',
        ),
        stock: { solar: 2, lamp: 1 },
        rows: [{ sun: 1, lamps: ['bright'] }, { sun: 0, lamps: ['dark'] }],
      },
      {
        id: 'board-saved-sun',
        title: 'Evening light',
        task: 'Build the light that saves sunshine for the night.',
        learned: 'You built a light that needs no battery. At − in the schematic, three parts meet, so they share strips on the board.',
        start: board([SAVED.parts[0]], ['b1 b4']),
        plan: SAVED,
        stock: { solar: 1, diode: 1, capacitor: 1, resistor: 1, led: 1 },
        rows: [{ sun: 1, leds: ['lit'] }, { sun: 0, leds: ['fading'], glow: 3 }],
      },
      {
        id: 'pcb-garden',
        title: 'Garden light board',
        task: 'It shines by day, too. Repair the board.',
        learned: 'The line of the solar cell was broken. So nothing closed the transistor by day.',
        start: withCrack('6,6 6,7', pcb(
          [13, 11], [...GARDEN.parts, part('m1', 'meter', 300, 80, 90, { mode: 'V' })], ['3 0', '3 2 90', '6 2 90', '9 8 270', '0 2 90', '3 9', '- -'],
          '3,0 3,2 0,2', '7,0 6,0 6,2', '6,2 6,4 9,4', '3,6 3,7 10,7 10,6', '6,6 6,7', '9,8 6,8 6,9', '0,6 0,9 3,9',
        )),
        stock: { battery: 1, resistor: 2, solar: 1, transistor: 1, led: 1, meter: 1 },
        rows: [{ sun: 1, leds: ['dark'] }, { sun: 0, leds: ['lit'] }],
      },
      {
        id: 'pcb-backup',
        title: 'Sun and battery',
        task: 'Design a board: sun by day, battery at night.',
        learned: 'Each diode lets current out, but not back in. By day the sun does almost all the work, and the battery rests.',
        start: pcb([13, 11, 2], [BACKUP.parts[0]], ['3 0']),
        plan: BACKUP,
        stock: { battery: 1, solar: 1, diode: 2, motor: 1 },
        rows: [{ sun: 1, motors: ['right'] }, { sun: 0, motors: ['right'] }],
      },
    ],
  },
  {
    title: 'Curves',
    badge: '~',
    levels: [
      {
        id: 'slow-fill',
        title: 'Slower filling',
        task: 'Your curve must follow the dashed line.',
        learned: 'Twice the resistance lets only half the current in. So the capacitor needs twice as long to fill.',
        start: {
          parts: [
            part('b1', 'battery', -280, 0, 90), part('s1', 'switch', -180, -140, 0, { closed: false }), part('r1', 'resistor', -20, -140, 0, { ohms: 220 }),
            part('c1', 'capacitor', 80, 0, 90, { uf: 4700 }), part('m1', 'meter', 260, 0, 90, { mode: 'V' }),
          ],
          wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 c1.0', 'c1.1 b1.1', 'c1.0 m1.0', 'c1.1 m1.1'),
        },
        stock: { battery: 1, switch: 1, resistor: 2, capacitor: 1, meter: 1 },
        rows: [{ switches: [true], curves: [{ unit: 'V', from: 0, to: 4.5, pace: 2.07 }] }],
        hint: { kind: 'tray' },
      },
      {
        id: 'up-and-down',
        title: 'Up and down',
        task: 'The curve must fall again when the switch opens.',
        learned: 'The capacitor empties through the new resistor. While the switch is closed, the battery is faster.',
        start: {
          parts: [
            part('b1', 'battery', -280, 0, 90), part('s1', 'switch', -180, -140, 0, { closed: true }), part('r1', 'resistor', -20, -140, 0, { ohms: 47 }),
            part('c1', 'capacitor', 80, 0, 90, { uf: 4700 }), part('m1', 'meter', 280, 0, 90, { mode: 'V' }),
          ],
          wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 c1.0', 'c1.1 b1.1', 'c1.0 m1.0', 'c1.1 m1.1'),
        },
        stock: { battery: 1, switch: 1, resistor: 2, capacitor: 1, meter: 1 },
        rows: [
          { switches: [true], curves: [{ unit: 'V', from: 0, to: 3.7, pace: 0.18 }], seconds: 1.5 },
          { switches: [false], curves: [{ unit: 'V', from: 3.7, to: 0, pace: 1.03 }], seconds: 4 },
        ],
        hint: { kind: 'tray' },
      },
      {
        id: 'falling-current',
        title: 'Falling current',
        task: 'Draw the curve of the current, not of the voltage.',
        learned: 'An empty capacitor takes the most current. The fuller it is, the less flows in.',
        start: {
          parts: [
            part('b1', 'battery', -280, 0, 90), part('s1', 'switch', -180, -140, 0, { closed: false }), part('r1', 'resistor', -20, -140, 0, { ohms: 220 }),
            part('c1', 'capacitor', 80, 0, 90, { uf: 4700 }), part('m1', 'meter', 260, 0, 90, { mode: 'V' }),
          ],
          wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 c1.0', 'c1.1 b1.1', 'c1.0 m1.0', 'c1.1 m1.1'),
        },
        stock: { battery: 1, switch: 1, resistor: 1, capacitor: 1, meter: 1 },
        rows: [{ switches: [true], curves: [{ unit: 'mA', from: 20.4, to: 0, pace: 1.04 }] }],
        hint: { kind: 'part', id: 'm1' },
      },
      {
        id: 'slow-zigzag',
        title: 'Slower zigzag',
        task: 'Every zigzag must take twice as long.',
        learned: 'The chip always turns around at the same two voltages. More capacitance only stretches the way between them.',
        start: {
          parts: [
            part('b1', 'battery', -320, -20, 90), part('u1', 'timer', -140, -20), part('r1', 'resistor', 20, -20, 90, { ohms: 100 }),
            part('c1', 'capacitor', 140, -20, 90, { uf: 4700 }), part('m1', 'meter', 300, -20, 90, { mode: 'V' }),
          ],
          wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.1 u1.5', 'u1.5 r1.0', 'u1.2 r1.1', 'u1.5 c1.0', 'c1.0 m1.0', 'c1.1 m1.1', 'c1.1 b1.1'),
        },
        stock: { battery: 1, timer: 1, resistor: 1, capacitor: 2, meter: 1 },
        rows: [{ curves: [{ low: 1.5, high: 3, period: 1.5 }], seconds: 6 }],
        hint: { kind: 'tray' },
      },
    ],
  },
]

export const levels: Level[] = chapters.flatMap((c) => c.levels)

export const chapterOf = (level: Level) => chapters.findIndex((c) => c.levels.includes(level))

export const stockLeft = (level: Level, circuit: Circuit, type: PartType) =>
  (level.stock[type] ?? 0) - circuit.parts.filter((p) => p.type === type).length

/** The colors of the LEDs in a goal, in the order of the goal, or nothing when they are all the usual ones. */
export const tintsOf = (level: Level): Tint[] | undefined => {
  const leds = level.start.parts.filter((p) => p.type === 'led')
  return leds.some((p) => p.tint) ? leds.map((p) => p.tint ?? 'red') : undefined
}

/** A goal with no switches or bulbs to operate is met the moment the light is right. */
export const hasStates = (rows: Row[]) => rows.length > 1
