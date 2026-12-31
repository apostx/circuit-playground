import type { Circuit, PartType } from '../circuit/types'
import { evaluate, type Most, type Row } from './evaluate'
import { levels, type Level } from './levels'
import { toBreak } from './puzzle'
import { STAR } from '../routes'

/** A second, harder problem for a level that is solved: another goal, or the same one with less. */
export interface Star {
  /** The id of its level. */
  level: string
  task: string
  learned: string
  rows?: Row[]
  stock?: Partial<Record<PartType, number>>
  most?: Most
}

/** The ids of the levels that a star makes, and their routes. */

const fewer = (level: string, wires: number): Star => ({
  level, task: wires === 0 ? 'Now do it without a single wire.' : `Now do it with only ${wires} wires.`, most: { wires },
  learned: 'The strips under the holes already connect the parts. That saves wires.',
})
const shorter = (level: string, copper: number): Star => ({
  level, task: 'Now do it with less copper.', most: { copper }, learned: 'Parts that stand close together need only short lines.',
})

export const stars: Star[] = [
  {
    level: 'main-switch', task: 'Switch 1: both dim. Both switches: only one, but bright.',
    learned: 'The second switch leads the current around one of the lamps. The other lamp then gets the whole voltage.',
    rows: [
      { switches: [false, false], lamps: ['dark', 'dark'] },
      { switches: [true, false], lamps: ['dim', 'dim'] },
      { switches: [true, true], lamps: ['bright', 'dark'] },
    ],
  },
  {
    level: 'night-light', task: 'Now the closed switch must turn the lamp off.',
    learned: 'The closed switch leads the current around the lamp. The resistor prevents a short circuit.',
    rows: [
      { switches: [false], lamps: ['dim'] },
      { switches: [true], lamps: ['dark'] },
    ],
  },
  {
    level: 'measure-battery', task: 'Make the multimeter show −4.5 V.', learned: 'A minus only means that the two probes are swapped.',
    rows: [{ meters: ['-4.5 V'] }],
  },
  {
    level: 'share-voltage', task: 'Make the multimeter show 3 V.', learned: 'Two of the three equal resistors get two thirds of the voltage.',
    rows: [{ meters: ['3 V'] }],
  },
  {
    level: 'double-current', task: 'Use both resistors, but halve the current.', learned: 'In a row, the two resistors add up. Twice the resistance lets half the current through.',
    rows: [{ meters: ['22 mA'] }],
  },
  {
    level: 'half-ohms', task: 'Make the multimeter show 150 Ω.', learned: 'Two of them side by side have 50 Ω. The third one adds 100 Ω.', stock: { resistor: 3 },
    rows: [{ meters: ['150 Ω'] }],
  },
  {
    level: 'longer', task: 'The LED must glow for 4 seconds after switch-off.', learned: 'Side by side, two capacitors store twice as much charge.', stock: { capacitor: 2 },
    rows: [
      { switches: [false], leds: ['dark'] },
      { switches: [true], leds: ['lit'], seconds: 1.6 },
      { switches: [false], leds: ['fading'], glow: 4 },
    ],
  },
  {
    level: 'motor-speed', task: 'The knob must turn the motor both ways.', learned: 'In the middle, both sides of the motor have the same voltage. The knob makes one side higher or lower.', stock: { battery: 2 },
    rows: [
      { knobs: [0], motors: ['left'] },
      { knobs: [0.5], motors: ['still'] },
      { knobs: [1], motors: ['right'] },
    ],
  },
  {
    level: 'door-alarm', task: 'Now light the lamp only when both doors are open.', learned: 'Now each closed door is enough to lead the small current around B.',
    rows: [
      { switches: [true, true], lamps: ['dark'] },
      { switches: [false, true], lamps: ['dark'] },
      { switches: [true, false], lamps: ['dark'] },
      { switches: [false, false], lamps: ['bright'] },
    ],
  },
  {
    level: 'two-doors', task: 'Button 1 beeps quietly. With button 2, it gets loud.', learned: 'The second button leads the current around the resistor, but only while the first one is pressed.',
    rows: [
      { buttons: [true, false], buzzers: ['quiet'] },
      { buttons: [true, true], buzzers: ['loud'] },
      { buttons: [false, true], buzzers: ['silent'] },
    ],
  },
  {
    level: 'both-hands', task: 'Now do it with only one transistor.', learned: 'The small current can also pass through both buttons, one after the other.', most: { transistor: 1 },
  },
  {
    level: 'two-floors', task: 'Now light the lamp when both switches are alike.', learned: 'With swapped contacts, the way is open when both levers are up or both are down.',
    rows: [
      { switches: [false, false], lamps: ['lit'] },
      { switches: [true, false], lamps: ['dark'] },
      { switches: [true, true], lamps: ['lit'] },
      { switches: [false, true], lamps: ['dark'] },
    ],
  },
  fewer('rails', 0),
  fewer('board-led', 0),
  fewer('board-switch', 0),
  fewer('board-afterglow', 0),
  fewer('board-reversed', 2),
  fewer('board-weak-knob', 2),
  fewer('board-stairway', 2),
  fewer('board-sensor', 0),
  fewer('board-volts', 2),
  fewer('board-daylight', 3),
  fewer('board-dusk', 4),
  fewer('board-belt', 0),
  fewer('board-truck', 6),
  shorter('copper-detour', 10),
  shorter('copper-turn', 8),
  shorter('pcb-switch', 10),
  shorter('pcb-place', 12),
  shorter('pcb-sides', 24),
  shorter('pcb-blinker', 34),
  shorter('pcb-fader', 24),
  shorter('pcb-reversed', 22),
  shorter('pcb-alarm', 32),
  shorter('pcb-night', 16),
  shorter('pcb-fan', 30),
  shorter('pcb-barrier', 54),
  shorter('pcb-horn', 10),
  shorter('pcb-quiet', 10),
  shorter('pcb-burglar', 34),
  {
    level: 'one-way-fan', task: 'Now the fan must turn right both ways. Use four diodes.',
    learned: 'Two diodes work at a time. The other two take over when the battery is turned around.', stock: { diode: 4 },
    rows: [
      { turned: [false], motors: ['right'] },
      { turned: [true], motors: ['right'] },
    ],
  },
  {
    level: 'hot-fan', task: 'A button must start the fan too, even when it is cold.',
    learned: 'The button leads the current around the transistor. Only a small current may flow into B.', stock: { button: 1 },
    rows: [
      { buttons: [false], heats: [0], motors: ['still'] },
      { buttons: [true], heats: [0], motors: ['right'] },
      { buttons: [false], heats: [1], motors: ['right'] },
    ],
  },
  {
    level: 'one-to-seven', task: 'A second switch must turn the 1 into a 4.',
    learned: 'A 4 is a 1 with two more bars, so one switch can add both.', stock: { switch: 2 },
    rows: [
      { switches: [false, false], shows: ['1'] },
      { switches: [true, false], shows: ['7'] },
      { switches: [false, true], shows: ['4'] },
    ],
  },
  {
    level: 'first-chip', task: 'A closed switch must stop the blinking.',
    learned: 'The reset leg stops the chip while it is connected to −.', stock: { switch: 1 },
    rows: [
      { switches: [false], leds: ['blink'] },
      { switches: [true], leds: ['dark'] },
    ],
  },
  {
    level: 'click-to-tone', task: 'Turning the knob right must make the tone higher.',
    learned: 'The knob changes how much resistance fills the capacitor, and so how high the tone is.', stock: { potentiometer: 1 },
    rows: [
      { knobs: [0.2], tones: ['low'] },
      { knobs: [0.9], tones: ['high'] },
    ],
  },
  {
    level: 'safe-lamp', task: 'Now it must light up only after it has fallen over.', stock: { relay: 1 },
    learned: 'The relay turns it around: while the tilt switch is closed, its lever stays away from the lamp.',
    rows: [
      { lean: 'level', lamps: ['dark'] },
      { lean: 'left', lamps: ['lit'] },
      { lean: 'right', lamps: ['lit'] },
    ],
  },
  {
    level: 'code-lock', task: 'Now button 2 must also beep.', stock: { buzzer: 1 },
    learned: 'The button that stops the lock can do a second job at the same time.',
    rows: [
      { buttons: [true, false, true], motors: ['right'], buzzers: ['silent'] },
      { buttons: [true, false, false], motors: ['still'], buzzers: ['silent'] },
      { buttons: [false, true, false], motors: ['still'], buzzers: ['loud'] },
      { buttons: [true, true, true], motors: ['still'], buzzers: ['loud'] },
    ],
  },
  {
    level: 'saved-sun', task: 'Now it may only shine after sunset.', stock: { resistor: 2 },
    learned: 'By day, both ends of the light have almost the same voltage. At night, one end drops to zero.',
    rows: [{ sun: 1, leds: ['dark'] }, { sun: 0, leds: ['fading'], glow: 3 }],
  },
  fewer('board-saved-sun', 0),
  {
    level: 'slow-fill', task: 'Now it must fill four times as fast.', learned: 'Side by side, both resistors let current in. In a row, they stand in each other\'s way.',
    rows: [{ switches: [true], curves: [{ unit: 'V', from: 0, to: 4.5, pace: 0.52 }] }],
  },
]

export const starOf = (level: string): Star | undefined => stars.find((s) => s.level === level)

/** Whoever solves the level itself well enough gets the star right away. */
export function isStar(id: string, c: Circuit): boolean {
  const [star, level] = [starOf(id), levels.find((l) => l.id === id)]
  return !!star && !star.rows && !!level && evaluate(c, level.rows, level.plan, star.most).passed
}

/** The level that a star makes. It goes on with the learner's own circuit if that one works. */
export function starLevel({ level, task, learned, rows, stock, most }: Star, own: Circuit | null = null): { origin: Level; level: Level } {
  const origin = levels.find((l) => l.id === level)!
  const { title, plan, tray } = origin
  return { origin, level: { id: STAR + level, title, task, learned, start: toBreak(origin, own), stock: { ...origin.stock, ...stock }, rows: rows ?? origin.rows, plan, most, tray } }
}

/** The next star to win on the levels that are solved. */
export function nextStar(done: string[], won: string[], after: string): Star | undefined {
  const open = stars.filter((s) => done.includes(s.level) && !won.includes(s.level) && s.level !== after)
  const from = levels.findIndex((l) => l.id === after)
  return open.find((s) => levels.findIndex((l) => l.id === s.level) > from) ?? open[0]
}
