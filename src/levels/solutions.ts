import { flipPart, removePart, removeWire, setMode, updatePart } from '../circuit/edit'
import { plug, turnOnBoard } from '../circuit/board'
import { hole } from '../circuit/holes'
import { checkPcb, cut, etch, padsAt, runThrough, takeOff, touch, turnOnPcb } from '../circuit/pcb'
import type { Circuit, Part, PartType } from '../circuit/types'
import { board, jumpers, lines, pcb, spot, wires, type Level } from './levels'

export const extra = (id: string, type: PartType, more: Partial<Part> = {}): Part => ({ id, type, x: 0, y: 200, rot: 0, ...more })
export const make = (level: Level, parts: Part[], ...list: string[]): Circuit => ({
  parts: [...level.start.parts, ...parts],
  wires: wires(...list),
})
/** The circuit with further parts and wires. */
export const more = (c: Circuit, parts: Part[], ...list: string[]): Circuit => ({
  parts: [...c.parts, ...parts],
  wires: [...c.wires, ...wires(...list).map((w, i) => ({ ...w, id: `x${c.wires.length + i}` }))],
})
const s1 = extra('s1', 'switch', { closed: false })
const s2 = extra('s2', 'switch', { closed: true })
const p1 = extra('p1', 'button')
const p2 = extra('p2', 'button')

/** Puts the probes of the multimeter on two pads. */
export const probes = (c: Circuit, tips: string): Circuit =>
  tips.split(' ').reduce((sofar, tip, pin) => touch(sofar, 'm1', pin, spot(c.pcb!, tip)), touch(touch(c, 'm1', 0, -1), 'm1', 1, -1))
export const lineAt = (c: Circuit, point: string) => runThrough(c, 0, spot(c.pcb!, point))!.id

/** The line that crosses from one connection to the other. */
export const bridgeOf = (l: Level) => checkPcb(l.start, l.plan!).bridges[0]

/** At least one working design per level, plus different designs that must be accepted too. The first one is what the hints lead to. */
/** What hints lead to. */
export const designsOf = (level: Level): Circuit[] => level.designs ?? solutions[level.id](level)

export const solutions: Record<string, (l: Level) => Circuit[]> = {
  'first-light': (l) => [make(l, [], 'b1.0 l1.0', 'l1.1 b1.1'), make(l, [], 'b1.0 l1.1', 'l1.0 b1.1')],
  'full-loop': (l) => [make(l, [], 'b1.0 l1.0', 'l1.1 b1.1')],
  'wrong-end': (l) => [
    { ...l.start, wires: wires('b1.0 l1.0', 'l1.1 b1.1') },
    { ...l.start, wires: wires('l1.1 b1.0', 'l1.0 b1.1') },
  ],
  'short-circuit': (l) => [removeWire(l.start, 'w3')],
  switch: (l) => [
    make(l, [s1], 'b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
    make(l, [s1], 'b1.0 l1.0', 'l1.1 s1.0', 's1.1 b1.1'),
  ],
  bypass: (l) => [removeWire(l.start, 'w4')],
  both: (l) => [
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 s2.0', 's2.1 l1.0', 'l1.1 b1.1'),
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 l1.0', 'l1.1 s2.0', 's2.1 b1.1'),
  ],
  either: (l) => [make(l, [s1, s2], 'b1.0 s1.0', 'b1.0 s2.0', 's1.1 l1.0', 's2.1 l1.0', 'l1.1 b1.1')],
  series: (l) => [
    make(l, [], 'b1.0 l1.0', 'l1.1 l2.0', 'l2.1 b1.1'),
    make(l, [], 'b1.0 l2.1', 'l2.0 l1.0', 'l1.1 b1.1'),
  ],
  parallel: (l) => [
    make(l, [], 'b1.0 l1.0', 'l1.1 b1.1', 'b1.0 l2.0', 'l2.1 b1.1'),
    make(l, [], 'b1.0 l1.0', 'l1.0 l2.1', 'l2.0 l1.1', 'l1.1 b1.1'),
  ],
  'own-switch': (l) => [
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 l1.0', 'b1.0 s2.0', 's2.1 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 l2.0', 'b1.0 s2.0', 's2.1 l1.0', 'l1.1 b1.1', 'l2.1 b1.1'),
  ],
  'main-switch': (l) => [
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 l1.0', 's1.1 s2.0', 's2.1 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
    make(l, [s1, s2], 'b1.0 s2.0', 's2.1 l2.0', 's2.1 s1.0', 's1.1 l1.0', 'l1.1 b1.1', 'l2.1 b1.1'),
  ],
  dimmer: (l) => [10, 22, 47].map((ohms) => make(l, [extra('r1', 'resistor', { ohms })], 'b1.0 r1.0', 'r1.1 l1.0', 'l1.1 b1.1')),
  'one-way': (l) => [flipPart(l.start, 'd1'), flipPart(l.start, 'b1')],
  'save-led': (l) => [100, 220, 470].map((ohms) => make(l, [extra('r1', 'resistor', { ohms })], 'b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1')),
  'night-light': (l) => [
    more(l.start, [s1], 's1.0 r1.0', 's1.1 r1.1'),
    make(l, [s1], 'b1.0 r1.0', 'r1.1 l1.0', 's1.0 b1.0', 's1.1 l1.0', 'l1.1 b1.1'),
  ],
  'measure-battery': (l) => [
    make(l, [], 'b1.0 m1.0', 'm1.1 b1.1'),
    // A wire in between changes nothing, and neither does a loose end.
    make(l, [], 'b1.0 m1.0', 'b1.1 m1.1', 'b1.0 m1.0'),
  ],
  'nine-volts': (l) => [
    make(l, [], 'b1.1 b3.0', 'b1.0 m1.0', 'b3.1 m1.1'),
    make(l, [], 'b3.1 b1.0', 'b3.0 m1.0', 'b1.1 m1.1'),
    // A full battery from the tray instead of the empty one.
    more({ ...l.start, parts: l.start.parts.filter((p) => p.id !== 'b2') }, [extra('b4', 'battery')], 'b1.1 b4.0', 'b1.0 m1.0', 'b4.1 m1.1'),
  ],
  'broken-bulb': (l) => [
    more(removePart(l.start, 'l2'), [extra('l4', 'lamp')], 'l1.1 l4.0', 'l4.1 l3.0'),
    // The broken lamp may stay on the table, and the multimeter may stay connected.
    more(l.start, [extra('l4', 'lamp')], 'l2.0 l4.0', 'l4.1 l2.1', 'l2.0 m1.0', 'l2.1 m1.1'),
  ],
  'share-voltage': (l) => [
    make(l, [extra('r3', 'resistor', { ohms: 220 })], 'b1.0 r1.0', 'r1.1 r2.0', 'r2.1 r3.0', 'r3.1 b1.1', 'r2.0 m1.0', 'r2.1 m1.1'),
    make(l, [extra('r3', 'resistor', { ohms: 220 })], 'b1.0 r1.0', 'r1.1 r2.0', 'r2.1 r3.0', 'r3.1 b1.1', 'b1.0 m1.0', 'r1.1 m1.1'),
  ],
  'measure-current': (l) => [
    make(l, [], 'b1.0 m1.0', 'm1.1 l1.0', 'l1.1 b1.1'),
    make(l, [], 'b1.0 l1.0', 'l1.1 m1.0', 'm1.1 b1.1'),
  ],
  'wrong-setting': (l) => [setMode(l.start, 'm1', 'A')],
  'set-current': (l) => [
    make(l, [extra('r1', 'resistor', { ohms: 100 })], 'b1.0 r1.0', 'r1.1 m1.0', 'm1.1 b1.1'),
    make(l, [extra('r1', 'resistor', { ohms: 100 })], 'b1.0 m1.0', 'm1.1 r1.0', 'r1.1 b1.1'),
  ],
  'double-current': (l) => [
    more(l.start, [extra('r2', 'resistor', { ohms: 100 })], 'r1.0 r2.0', 'r2.1 r1.1'),
    make(l, [extra('r2', 'resistor', { ohms: 100 })], 'b1.0 r1.0', 'b1.0 r2.1', 'r1.1 m1.0', 'r2.0 m1.0', 'm1.1 b1.1'),
  ],
  'measure-ohms': (l) => [make(l, [], 'm1.0 r3.0', 'm1.1 r3.1'), make(l, [], 'm1.1 r3.0', 'm1.0 r3.1')],
  'free-end': (l) => [
    // Either end will do, and the lamp may stay lit.
    removeWire(l.start, 'w3'), removeWire(l.start, 'w4'),
    removePart(removePart(l.start, 'b1'), 'l1'),
  ],
  'add-ohms': (l) => [
    make(l, [extra('r2', 'resistor', { ohms: 470 })], 'm1.0 r1.0', 'r1.1 r2.0', 'r2.1 m1.1'),
    make(l, [extra('r2', 'resistor', { ohms: 470 })], 'm1.0 r2.0', 'r2.1 r1.1', 'r1.0 m1.1'),
  ],
  'half-ohms': (l) => [more(l.start, [extra('r2', 'resistor', { ohms: 100 })], 'r1.0 r2.0', 'r2.1 r1.1')],
  afterglow: (l) => [
    ...[4700, 10000].map((uf) => more(l.start, [extra('c1', 'capacitor', { uf })], 's1.1 c1.0', 'c1.1 b1.1')),
    // Right across the LED it holds less charge, but still enough.
    more(l.start, [extra('c1', 'capacitor', { uf: 10000 })], 'd1.0 c1.0', 'c1.1 d1.1'),
  ],
  longer: (l) => [4700, 10000].map((uf) => ({ ...l.start, parts: l.start.parts.map((p) => (p.type === 'capacitor' ? { ...p, uf } : p)) })),
  'one-flash': (l) => [
    { parts: [...l.start.parts, extra('c1', 'capacitor', { uf: 10000 })], wires: wires('b1.0 s1.0', 's1.1 c1.0', 'c1.1 l1.0', 'l1.1 b1.1') },
    { parts: [...l.start.parts, extra('c1', 'capacitor', { uf: 4700 })], wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 c1.0', 'c1.1 b1.1') },
  ],
  'camera-flash': (l) => [
    more(l.start, [s1, s2], 'b1.0 s1.0', 's1.1 c1.0', 'c1.0 s2.0', 's2.1 l1.0'),
    more(l.start, [s1, s2], 'b1.0 s2.0', 's2.1 c1.0', 'c1.0 s1.0', 's1.1 l1.0'),
  ],
  inverse: (l) => [more(l.start, [], 'b1.0 k1.2', 'k1.3 l1.0')],
  changeover: (l) => [
    more(l.start, [], 'b1.0 k1.2', 'k1.3 l1.0', 'k1.4 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
    more(l.start, [], 'b1.0 k1.2', 'k1.4 l1.0', 'k1.3 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
    // The lever may just as well sit on the return path.
    more(l.start, [], 'b1.1 k1.2', 'k1.4 l1.0', 'k1.3 l2.0', 'l1.1 b1.0', 'l2.1 b1.0'),
  ],
  blinker: (l) => [4700, 10000].map((uf) => more(l.start, [extra('c1', 'capacitor', { uf })], 'k1.1 c1.0', 'c1.1 k1.0')),
  crossing: (l) => [
    more(l.start, [], 'k1.3 l1.0', 'l1.1 b1.1', 'k1.4 l2.0', 'l2.1 b1.1'),
    more(l.start, [], 'k1.4 l1.0', 'l1.1 b1.1', 'k1.3 l2.0', 'l2.1 b1.1'),
  ],
  strips: (l) => [
    plug(l.start, { part: 'l1', pin: 1 }, hole('e10')),
    plug(l.start, { part: 'b1', pin: 1 }, hole('b9')),
    // A jumper between the two columns does it as well.
    { ...l.start, wires: jumpers('e9 e10') },
  ],
  rails: (l) => [
    { ...l.start, wires: jumpers('+7 a7', '-10 a10') },
    { ...l.start, wires: jumpers('+14 e10', '-2 e7') },
    plug(plug(l.start, { part: 'l1', pin: 0 }, hole('+7')), { part: 'l1', pin: 1 }, hole('-7')),
  ],
  'same-column': (l) => [plug(l.start, { part: 'l1', pin: 1 }, hole('d10'))],
  trench: (l) => [
    { ...l.start, wires: jumpers('+6 a6', '-10 a10', 'e6 f6', 'e10 f10') },
    plug(plug(l.start, { part: 'l1', pin: 0 }, hole('e6')), { part: 'l1', pin: 1 }, hole('e10')),
  ],
  'board-led': (l) => [
    board(l.plan!.parts, ['+1 -1', 'c3 c7', 'd7 d9'], '+3 a3', '-9 a9'),
    // The resistor protects from either side, and may reach straight into the rail.
    board(l.plan!.parts, ['+1 -1', 'c9 -9', 'd7 d9'], '+7 a7'),
  ],
  'board-switch': (l) => [
    board(l.plan!.parts, ['+1 -1', 'c3 c6', 'd6 d9'], '+3 a3', '-9 a9'),
    board(l.plan!.parts, ['+1 -1', 'h9 h12', 'd6 d9'], '+6 a6', 'e9 f9', '-12 j12'),
  ],
  'board-parallel': (l) => [
    board(l.plan!.parts, ['+1 -1', 'c3 c6', 'c9 c12'], '+3 a3', '-6 a6', '+9 a9', '-12 a12'),
    board(l.plan!.parts, ['+1 -1', 'c3 c6', 'g3 g6'], '+3 a3', '-6 a6', 'e3 f3', 'e6 f6'),
  ],
  'board-afterglow': (l) => [
    board(l.plan!.parts, ['+1 -1', 'c2 c5', 'd5 d9', 'c9 c11', 'e5 -5'], '+2 a2', '-11 a11'),
  ],
  'probe-strips': (l) => [
    plug(plug(l.start, { part: 'm1', pin: 0 }, hole('c4')), { part: 'm1', pin: 1 }, hole('f10')),
    { ...l.start, wires: jumpers('d4 d7', 'e10 f10') },
  ],
  'broken-wire': (l) => [
    { ...l.start, wires: [...l.start.wires.filter((w) => !w.fault), { ...jumpers('g10 d10')[0], id: 'w3' }] },
    // The broken wire may stay in the board.
    { ...l.start, wires: [...l.start.wires, { ...jumpers('g10 d10')[0], id: 'w5' }] },
  ],
  'open-path': (l) => [
    // Instead of a wire, or between two legs that shared a strip.
    board(l.start.parts, ['+1 -1', 'c3 c7', 'd7 d9', '+5 b3'], '-9 a9'),
    board(l.start.parts, ['+1 -1', 'c3 c6', 'd7 d9', 'b6 b7'], '+3 a3', '-9 a9'),
  ],
  'board-divider': (l) => [
    board(l.plan!.parts, ['+1 -1', 'c3 c7', 'd7 d11', 'b7 b11'], '+3 a3', '-11 a11'),
    // The multimeter may touch the rail as well.
    board(l.plan!.parts, ['+1 -1', '+7 c7', 'd7 -7', 'b7 -14']),
  ],
  'copper-line': (l) => [lines(l.start, '3,0 3,4'), lines(l.start, '3,0 1,0 1,6 3,6 3,4')],
  'copper-detour': (l) => [
    lines(l.start, '7,0 9,0 9,7 3,7 3,5'),
    // Turning the lamp around also untangles the lines.
    lines(turnOnPcb(turnOnPcb(l.start, 'l1'), 'l1'), '3,0 3,5', '7,0 7,5'),
  ],
  'copper-bridge': (l) => [cut(l.start, bridgeOf(l))],
  'copper-turn': (l) => [lines(turnOnPcb(l.start, 'l1'), '0,0 0,6 2,6', '4,0 4,2 2,2')],
  doorbell: (l) => [
    make(l, [p1], 'b1.0 p1.0', 'p1.1 l1.0', 'l1.1 b1.1'),
    make(l, [p1], 'b1.0 l1.0', 'l1.1 p1.0', 'p1.1 b1.1'),
  ],
  fridge: (l) => [more(l.start, [p1], 'd1.0 p1.0', 'p1.1 d1.1'), more(l.start, [p1], 'r1.1 p1.1', 'p1.0 b1.1')],
  latch: (l) => [
    more(l.start, [], 'b1.0 k1.2', 'k1.4 k1.0'),
    // The other way through the contact, and the lamp at the contact instead of the coil.
    more(l.start, [], 'k1.0 k1.2', 'k1.4 b1.0'),
    { ...l.start, wires: wires('b1.0 p1.0', 'p1.1 k1.0', 'k1.1 b1.1', 'b1.0 k1.2', 'k1.4 k1.0', 'k1.4 l1.0', 'l1.1 b1.1') },
  ],
  'start-stop': (l) => [more(l.start, [p2], 'k1.0 p2.0', 'p2.1 k1.1'), more(l.start, [p2], 'r1.1 p2.0', 'p2.1 b1.1')],
  brightness: (l) => [
    more(l.start, [], 'v1.1 l1.0'),
    // The contact may also be tied to the end that is not needed, or the lamp comes first.
    more(l.start, [], 'v1.1 l1.0', 'v1.0 v1.1'),
    make(l, [], 'b1.0 l1.0', 'l1.1 v1.2', 'v1.1 b1.1'),
    make(l, [], 'b1.0 v1.1', 'v1.2 l1.1', 'l1.0 b1.1'),
  ],
  'full-turn': (l) => {
    const r1 = extra('r1', 'resistor', { ohms: 100 })
    return [
      make(l, [r1], 'b1.0 r1.0', 'r1.1 v1.2', 'v1.1 d1.0', 'd1.1 b1.1'),
      make(l, [r1], 'b1.0 v1.2', 'v1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
      make(l, [r1], 'b1.0 v1.2', 'v1.1 d1.0', 'd1.1 r1.1', 'r1.0 b1.1'),
    ]
  },
  crossfade: (l) => [
    make(l, [], 'b1.0 v1.1', 'v1.0 l1.0', 'v1.2 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
    make(l, [], 'b1.1 v1.1', 'v1.0 l2.0', 'v1.2 l1.1', 'l1.0 b1.0', 'l2.1 b1.0'),
  ],
  'motor-speed': (l) => [
    more(l.start, [], 'v1.0 b1.1'),
    make(l, [], 'b1.0 e1.0', 'e1.1 v1.1', 'v1.2 b1.1', 'v1.0 b1.0'),
  ],
  'small-current': (l) => [
    more(l.start, [], 'r1.1 t1.1'),
    // The lamp below the transistor instead of above it stays too dim, but the button may also be behind the resistor.
    make(l, [], 'b1.0 r1.0', 'r1.1 p1.0', 'p1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
  ],
  'door-alarm': (l) => [
    more(l.start, [s1, s2], 't1.1 s1.0', 's1.1 s2.0', 's2.1 b1.1'),
    more(l.start, [s1, s2], 'r1.1 s2.1', 's2.0 s1.0', 's1.1 t1.2'),
  ],
  'other-lamp': (l) => [more(l.start, [extra('r1', 'resistor', { ohms: 1000 })], 'l1.1 r1.0', 'r1.1 t1.1')],
  stairway: (l) => [
    ...[1000, 2200, 4700, 10000].map((uf) => more(l.start, [extra('c1', 'capacitor', { uf })], 'r1.0 c1.0', 'c1.1 b1.1')),
    more(l.start, [extra('c1', 'capacitor', { uf: 4700 })], 'p1.1 c1.0', 'c1.1 t1.2'),
  ],
  sunlight: (l) => [more(l.start, [], 'o1.1 d1.0'), make(l, [], 'b1.0 d1.0', 'd1.1 o1.0', 'o1.1 b1.1')],
  'only-dark': (l) => {
    const o1 = extra('o1', 'sensor', { shine: 1 })
    return [
      more(l.start, [o1], 'd1.0 o1.0', 'o1.1 d1.1'),
      make(l, [o1], 'b1.0 d1.0', 'd1.1 r1.0', 'r1.1 b1.1', 'd1.0 o1.1', 'o1.0 r1.0'),
      ...[470, 1000].map((ohms) => {
        const c = more(l.start, [o1], 'r1.1 o1.0', 'o1.1 b1.1')
        return { ...c, parts: c.parts.map((p) => (p.id === 'r1' ? { ...p, ohms } : p)) }
      }),
    ]
  },
  'street-light': (l) => [
    make(l, [], 'b1.0 r1.0', 'r1.1 t1.1', 't1.1 o1.0', 'o1.1 b1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
    make(l, [], 'b1.0 r1.1', 'r1.0 o1.1', 'o1.1 t1.1', 'o1.0 t1.2', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
  ],
  'silent-doorbell': (l) => [flipPart(l.start, 'z1'), make(l, [], 'b1.0 z1.0', 'z1.1 p1.0', 'p1.1 b1.1')],
  'bell-light': (l) => [
    make(l, [], 'b1.0 p1.0', 'p1.1 l1.0', 'l1.1 b1.1', 'p1.1 z1.0', 'z1.1 b1.1'),
    make(l, [], 'b1.0 l1.1', 'b1.0 z1.0', 'l1.0 p1.0', 'z1.1 p1.0', 'p1.1 b1.1'),
  ],
  'two-doors': (l) => [
    ...[220, 470, 1000].map((ohms) => more(l.start, [p2, extra('r1', 'resistor', { ohms })], 'b1.0 p2.0', 'p2.1 r1.0', 'r1.1 z1.0')),
    more(l.start, [p2, extra('r1', 'resistor', { ohms: 220 })], 'b1.0 r1.0', 'r1.1 p2.0', 'p2.1 p1.1'),
  ],
  'fridge-alarm': (l) => [
    more(l.start, [extra('c1', 'capacitor', { uf: 10000 })], 't1.1 c1.0', 'c1.1 b1.1'),
    more(l.start, [extra('c1', 'capacitor', { uf: 10000 })], 'r2.0 c1.0', 'c1.1 t1.2'),
  ],
  'drawer-alarm': (l) => [
    more(l.start, [], 'k1.2 t1.0', 'k1.4 t1.2'),
    more(l.start, [], 'k1.4 k1.1', 'k1.2 b1.1'),
  ],
  'motor-turn': (l) => [flipPart(l.start, 'e1'), flipPart(l.start, 'b1'), make(l, [], 'b1.0 e1.1', 'e1.0 b1.1')],
  'two-ways': (l) => {
    const b2 = extra('b2', 'battery')
    return [more(l.start, [p2, b2], 'b2.0 e1.1', 'b2.1 p2.0', 'p2.1 e1.0'), more(l.start, [p2, b2], 'b2.0 p2.0', 'p2.1 e1.1', 'b2.1 e1.0')]
  },
  'direction-light': (l) => {
    const added = [extra('r1', 'resistor', { ohms: 220 }), extra('d1', 'led')]
    return [more(l.start, added, 'e1.0 r1.0', 'r1.1 d1.0', 'd1.1 e1.1'), more(l.start, added, 'e1.0 d1.0', 'd1.1 r1.0', 'r1.1 e1.1')]
  },
  reverser: (l) => [
    more(l.start, [], 'k1.2 e1.0', 'k1.4 b1.0', 'k1.3 b2.1', 'e1.1 b1.1'),
    more(l.start, [], 'k1.2 e1.1', 'k1.3 b1.0', 'k1.4 b2.1', 'e1.0 b2.0'),
  ],
  'pcb-probe': (l) => [
    probes(l.start, '3,0 7,0'), probes(l.start, '1,3 9,3'),
    // Cutting the line between the lamps leaves the whole voltage at the gap.
    probes(cut(l.start, lineAt(l.start, '4,7')), '1,7 9,7'),
  ],
  'pcb-crack': (l) => [
    lines(l.start, '7,8 9,8 9,6'), lines(cut(l.start, lineAt(l.start, '9,7')), '7,8 9,8 9,6'),
    // A second line next to the broken one, with the multimeter still on its pads.
    probes(lines(l.start, '7,8 7,6 9,6'), '7,8 9,6'),
  ],
  'pcb-current': (l) => [
    probes(cut(l.start, lineAt(l.start, '1,1')), '3,0 1,2'),
    probes(cut(l.start, lineAt(l.start, '4,7')), '1,6 9,6'),
    probes(cut(l.start, lineAt(l.start, '9,1')), '9,3 7,0'),
  ],
  'pcb-largest': (l) => [
    lines(l.start, '2,8 2,6 6,6 6,8'),
    lines(takeOff(l.start, 'r2'), '1,6 1,8 7,8'),
  ],
  'pcb-switch': (l) => [
    lines(l.start, '3,0 3,2 1,2 1,3', '5,3 5,6', '7,0 7,4 9,4 9,6'),
    // Under the parts there is room for copper too.
    lines(l.start, '3,0 3,1 1,1 1,3', '5,3 5,6', '7,0 7,6 9,6'),
  ],
  'pcb-place': (l) => [
    pcb([11, 9], l.plan!.parts, ['3 0', '1 2 90', '3 8', '9 6 270'], '3,0 3,1 1,1 1,2', '1,6 1,8 3,8', '7,8 9,8 9,6', '9,3 9,0 7,0'),
  ],
  'pcb-sides': (l) => [
    lines(l.start, '7,0 10,0 10,9', '10,9 10,10 0,10 0,9', '1,6 1,7 6,7 6,9', '_9,6 9,8 4,8 4,9'),
    // The metal in the pads connects both sides, so all of these lines can be on the bottom.
    lines(l.start, '_7,0 10,0 10,9', '_10,9 10,10 0,10 0,9', '_1,6 1,7 6,7 6,9', '9,6 9,8 4,8 4,9'),
  ],
  'pcb-blinker': (l) => [
    pcb(
      [13, 11, 2], l.plan!.parts, ['4 0', '4 7', '10 3 90', '12 5 90', '8 9 180'],
      '4,0 4,3', '8,3 10,3', '8,7 10,7', '8,7 8,9', '4,7 4,9', '4,9 4,10 12,10 12,9', '8,0 11,0 11,10', '_8,5 12,5',
    ),
  ],
  'board-knob': (l) => [
    plug(l.start, { wire: 'w2', end: 'a' }, hole('a6')),
    // The free end of the resistor may be connected to the knob as well.
    { ...l.start, wires: jumpers('+8 a8', 'a6 a10', '-13 a13', 'b4 b6') },
  ],
  'board-reversed': (l) => [
    turnOnBoard(l.start, 't1'),
    { ...l.start, wires: jumpers('+2 a2', '+13 a13', '-8 a8', 'e8 f10', 'e9 f9', 'e10 f8') },
  ],
  'board-weak-knob': (l) => {
    const parts = [...l.start.parts, l.plan!.parts.find((p) => p.id === 't1')!]
    return [
      board(parts, ['+1 -1', 'e4 e6 e8', 'c10 c13', 'd8 d9 d10'], '-4 a4', '+8 a8', 'a6 a9', '-13 a13'),
      board(parts, ['+1 -1', 'e4 e6 e8', 'c10 c13', 'i8 i9 i10'], '-4 a4', '+8 a8', 'a6 f9', '-13 a13', 'b8 f8', 'e10 f10'),
    ]
  },
  'board-stairway': (l) => [
    board(l.plan!.parts, ['+1 -1', 'c2 c5', 'd5 d9', 'i10 i9 i8', 'c10 c13', 'e5 -5'], '+2 a2', '+13 a13', '-8 a8', 'e8 f8', 'e9 f9', 'e10 f10'),
  ],
  'board-sensor': (l) => {
    const o1 = extra('o1', 'sensor', { shine: 1 })
    return [
      board([...l.start.parts, o1], ['+1 -1', 'c2 c6', 'c10 c12', 'd6 d10'], '+2 a2', '-12 a12'),
      // From the rail straight to the resistor.
      board([...l.start.parts, o1], ['+1 -1', 'c2 c6', 'c10 c12', '+5 a2'], 'b6 b10', '-12 a12'),
    ]
  },
  'board-volts': (l) => [
    plug(plug(l.start, { wire: 'w3', end: 'a' }, hole('e3')), { wire: 'w4', end: 'a' }, hole('e6')),
    // Or the two parts trade places.
    { ...l.start, wires: jumpers('-3 a3', 'b6 b7', 'e7 f7', 'b3 f11', '+11 a11') },
  ],
  'board-daylight': (l) => [
    plug(plug(l.start, { wire: 'w1', end: 'a' }, hole('-5')), { wire: 'w2', end: 'a' }, hole('+12')),
  ],
  'board-dusk': (l) => [0.1, 0.2].map((knob) => board(
    l.plan!.parts.map((p) => (p.id === 'v1' ? { ...p, knob } : p)),
    ['+1 -1', 'c2 c4 c6', 'h4 h7', 'd8 d9 d10', 'h8 h11'], '+2 a2', 'e4 f4', 'b4 b9', 'j7 e7', '-7 a7', 'e8 f8', '+11 a11', 'e11 f11', '-10 a10',
  )),
  'board-bell': (l) => [
    plug(l.start, { wire: 'w1', end: 'b' }, hole('a3')),
    // Or the buzzer moves to the free side of the button.
    board(l.start.parts, ['+1 -1', 'c3 c6', 'd3 d9'], '+6 a6', '-9 a9'),
  ],
  'board-volume': (l) => [
    plug(l.start, { wire: 'w1', end: 'b' }, hole('a7')),
    turnOnBoard(l.start, 'v1'),
  ],
  'board-belt': (l) => {
    const s2 = extra('s2', 'switch', { closed: false })
    return [
      board([...l.start.parts, s2], ['+1 -1', 'c2 c5', 'd5 d9', 'b9 b12', 'e9 e12'], '+2 a2', '-12 a12'),
      // From the strip of the buzzer straight to the rail.
      board([...l.start.parts, s2], ['+1 -1', 'c2 c5', 'd5 d9', 'b9 b12', 'e9 -9'], '+2 a2', '-12 a12'),
    ]
  },
  'board-truck': (l) => [
    board(
      [...l.start.parts, ...l.plan!.parts.filter((p) => p.type === 'capacitor')],
      ['+1 -1', '+6 c6', 'c2 c5', '+9 c9', 'c13 c10', 'j5 j6 j7', 'j10 j9 j8', 'd5 d9', 'g10 g6'],
      '+2 a2', '+13 a13', 'e5 f5', 'e6 f6', 'e9 f9', 'e10 f10', '-7 a7', 'e7 f7', '-8 a8', 'e8 f8',
    ),
  ],
  'pcb-night': (l) => [
    lines(l.start, '1,6 11,6', '5,4 5,6', '9,4 9,1'),
    lines(l.start, '1,6 1,8 11,8 11,6', '5,4 3,4 3,8', '9,4 9,3 11,3'),
  ],
  'pcb-daylight': (l) => [
    lines(l.start, '7,8 7,10 10,10'),
    // Around the broken line instead of over it.
    lines(cut(l.start, lineAt(l.start, '8,10')), '7,8 7,9 9,9 9,10 10,10'),
  ],
  'pcb-fan': (l) => [
    pcb(
      [13, 11, 2], l.plan!.parts, ['4 0', '1 2 90', '3 8', '10 6 90', '10 1 90'],
      '4,0 4,1 1,1 1,2', '4,1 10,1', '10,5 10,6', '1,6 1,8 3,8', '1,6 8,6 8,8 9,8', '7,8 7,10 10,10', '10,10 12,10 12,0 8,0',
    ),
  ],
  'pcb-barrier': (l) => [
    pcb(
      [15, 12, 2], l.plan!.parts, ['5 0', '11 2 90', '13 6 270', '8 8', '2 8', '9 2 90'],
      '5,0 5,1 0,1 0,8 2,8', '6,8 8,8', '9,0 14,0 14,8 12,8', '_5,0 5,2 9,2', '9,2 11,2', '9,6 8,6 8,8', '11,6 10,6 10,9', '13,6 11,6', '13,2 14,2',
      '_2,4 2,6 4,6 4,8 6,8', '_6,6 7,6 7,10 12,10 12,8',
    ),
  ],
  'weak-blue': (l) => [updatePart(l.start, 'r2', (p) => ({ ...p, ohms: 47 }))],
  'own-resistor': (l) => [
    // The second resistor for the blue LED, or both LEDs with new ones.
    ...[47, 100, 220].map((ohms) => more({ ...l.start, wires: l.start.wires.filter((w) => w.id !== 'w4') }, [extra('r2', 'resistor', { ohms })], 'b1.0 r2.0', 'r2.1 d2.0')),
    make(l, [extra('r2', 'resistor', { ohms: 220 })], 'b1.0 r1.0', 'b1.0 r2.0', 'r1.1 d2.0', 'r2.1 d1.0', 'd1.1 b1.1', 'd2.1 b1.1'),
  ],
  'stop-and-go': (l) => [
    more(l.start, [p1], 'd2.0 p1.0', 'p1.1 d1.0', 'd1.1 b1.1'),
    more(l.start, [p1], 'r1.1 d1.0', 'd1.1 p1.0', 'p1.1 d2.1'),
    updatePart(more(l.start, [p1], 'd2.0 p1.0', 'p1.1 d1.0', 'd1.1 b1.1'), 'r1', (p) => ({ ...p, ohms: 220 })),
  ],
  'rising-lights': (l) => [[100, 100], [220, 100], [220, 47]].map(([a, b]) =>
    more(updatePart(l.start, 'r2', (p) => ({ ...p, ohms: a })), [extra('r3', 'resistor', { ohms: b })], 'v1.1 r2.0', 'd2.1 b1.1', 'v1.1 r3.0', 'r3.1 d3.0', 'd3.1 b1.1')),
  'both-hands': (l) => [
    more({ ...l.start, wires: l.start.wires.filter((w) => w.id !== 'w8') }, [extra('t2', 'transistor')], 't1.2 t2.0', 'r2.1 t2.1', 't2.2 b1.1'),
    // One transistor is enough when the small current has to pass both buttons.
    make(l, [], 'b1.0 p1.0', 'p1.1 p2.0', 'p2.1 r1.0', 'r1.1 t1.1', 'l1.1 t1.0', 'l1.0 b1.0', 't1.2 b1.1'),
  ],
  'quiz-show': (l) => [more(l.start, [], 'k2.3 k1.0', 'k1.3 k2.0'), more(l.start, [], 'k2.3 l1.0', 'k1.3 l2.0')],
  'two-floors': (l) => [more(l.start, [], 'k1.3 k2.4', 'k1.4 k2.3')],
  memory: (l) => [220, 1000].map((ohms) =>
    more(l.start, [extra('r1', 'resistor', { ohms }), extra('r2', 'resistor', { ohms })], 't1.0 r1.0', 'r1.1 t2.1', 't2.0 r2.0', 'r2.1 t1.1')),
  'pcb-horn': (l) => [
    flipPart(l.start, 'z1'), flipPart(l.start, 'b1'),
  ],
  'pcb-quiet': (l) => [220, 470].flatMap((ohms) => [
    lines(etch([...l.start.parts, extra('r1', 'resistor', { ohms, pads: padsAt(l.start.pcb!, 'resistor', 3, 8, 0)! })], cut(l.start, lineAt(l.start, '4,8')).pcb!), '1,6 1,8 3,8', '7,8 9,8 9,6'),
  ]),
  'pcb-fridge': (l) => [
    pcb(
      [15, 12, 2], l.plan!.parts, ['5 0', '1 2 90', '3 5', '10 7 90', '7 7 90', '13 6 90', '13 1 90'],
      '5,0 5,1 1,1 1,2', '5,1 13,1', '13,5 13,6', '13,10 14,10 14,0 9,0', '1,6 3,6 3,5', '7,5 7,7', '7,7 10,7', '10,7 11,7 11,8 12,8', '7,11 10,11', '10,11 13,11 13,10',
    ),
  ],
  'pcb-burglar': (l) => [
    pcb(
      [15, 12, 2], l.plan!.parts, ['5 0', '1 1 90', '3 4 90', '6 8', '13 4 90'],
      '5,0 5,1 1,1', '1,5 2,5 2,3 3,3 3,4', '3,3 6,3 6,4', '3,8 6,8', '6,8 6,6 10,6', '10,6 12,6 12,4 13,4', '10,8 13,8', '13,8 14,8 14,0 9,0',
    ),
  ],
  'pcb-fader': (l) => [lines(l.start, '4,0 4,2 6,2 6,4', '4,5 3,5 3,3 1,3', '8,5 9,5 9,3 11,3')],
  'pcb-reversed': (l) => [
    lines(turnOnPcb(turnOnPcb(l.start, 't1'), 't1'), '10,5 10,6', '7,8 9,8', '10,10 12,10 12,0 8,0'),
  ],
  'pcb-alarm': (l) => [
    pcb(
      [13, 11, 2], l.plan!.parts, ['4 0', '2 2 90', '3 10', '11 6 90', '11 1 90'],
      '4,0 4,1 2,1 2,2', '4,1 11,1', '2,6 2,8 10,8', '3,10 3,8', '7,10 11,10', '11,5 11,6', '8,0 12,0 12,10 11,10',
    ),
  ],
  'pcb-turns': (l) => [
    // The capacitors stand on the lines from the lamps to the transistors.
    pcb(
      [15, 12, 2], l.plan!.parts, ['5 0', '5 1 90', '2 1 90', '9 1 90', '12 1 90', '2 7', '12 7 180', '2 9', '12 10 180'],
      '5,0 5,1 2,1', '5,1 9,1', '9,1 12,1', '2,5 2,7', '2,7 2,9', '12,5 12,7', '12,7 12,10', '6,9 6,11 14,11 14,0 9,0', '8,10 8,11',
      '5,5 5,8 4,8 4,10', '9,5 9,8 10,8 10,9', '6,7 6,6 9,6', '8,7 8,8 5,8',
    ),
  ],

  // Stars: the second problem of a level. They start with a working circuit.
  'one-way-fan': (l) => [
    make(l, [extra('g1', 'diode')], 'b1.0 g1.0', 'g1.1 e1.0', 'e1.1 b1.1'),
    make(l, [extra('g1', 'diode')], 'b1.0 e1.0', 'e1.1 g1.0', 'g1.1 b1.1'),
  ],
  'spare-battery': (l) => [
    more(l.start, [extra('g1', 'diode')], 'b3.0 g1.0', 'g1.1 l1.0'),
    { ...more(l.start, [extra('g1', 'diode')], 'b3.0 l1.0', 'l1.1 g1.0', 'g1.1 b3.1'), wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b2.1', 'b1.1 b2.0', 'b3.0 l1.0', 'l1.1 g1.0', 'g1.1 b3.1') },
  ],
  'two-for-one': (l) => [
    board([...l.start.parts, extra('g1', 'diode')], ['+1 -1', 'c1 c4', 'c12 c9', 'h4 h7', 'i9 i7', 'd9 d4'], '+2 a1', '+12 a12', 'e4 f4', 'e9 f9', '-7 a7', 'e7 f7'),
    board([...l.start.parts, extra('g1', 'diode')], ['+1 -1', 'c1 c4', 'c12 c9', 'h4 h7', 'i9 i7', 'j4 j9'], '+2 a1', '+12 a12', 'e4 f4', 'e9 f9', '-7 a7', 'e7 f7'),
  ],
  'pcb-rectifier': (l) => [
    pcb(
      [13, 11], [...l.start.parts, extra('g3', 'diode'), extra('g4', 'diode')], ['4 0', '6 6 90', '4 1 90', '11 5 270', '8 1 90', '1 5 270'],
      '4,0 4,1', '8,0 11,0 11,1', '4,5 4,6 6,6', '6,10 11,10 11,5', '8,0 8,1', '8,5 8,6 6,6', '1,1 4,1', '1,5 1,10 6,10',
    ),
  ],
  'hot-fan': (l) => [1000, 100].map((ohms) =>
    more(updatePart(l.start, 'r1', (p) => ({ ...p, ohms })), [extra('h1', 'thermistor', { heat: 0 })], 'b1.0 h1.0', 'h1.1 t1.1')),
  'blue-or-red': (l) => [
    more(l.start, [extra('h1', 'thermistor', { heat: 0 })], 'r1.1 h1.0', 'h1.1 d2.0'),
    { ...l.start, parts: [...l.start.parts, extra('h1', 'thermistor', { heat: 0 })], wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 'r1.1 d2.0', 'd2.1 h1.0', 'h1.1 b1.1') },
  ],
  'too-early': (l) => [100, 47, 220].map((ohms) => updatePart(l.start, 'r1', (p) => ({ ...p, ohms }))),
  'pcb-fire-alarm': (l) => [
    pcb(
      [15, 12, 2], l.plan!.parts, ['5 0', '13 2 180', '9 5', '8 8', '2 8', '1 2'],
      '5,0 5,1 0,1 0,8 2,8', '6,8 8,8', '9,0 14,0 14,8 12,8', '0,2 1,2', '5,1 13,1 13,2', '9,2 9,5', '9,5 9,9 10,9', '13,5 14,5', '5,2 5,3 2,3 2,4',
      '_2,4 2,6 4,6 4,8 6,8', '_6,6 7,6 7,7 12,7 12,8',
    ),
  ],
  'star-hot-fan': (l) => [
    more({ ...l.start, wires: l.start.wires.map((w) => ({ ...w, id: `y${w.id}` })) }, [extra('p1', 'button')], 't1.0 p1.0', 'p1.1 t1.2'),
  ],
  'two-or-three': (l) => [
    { ...l.start, wires: l.start.wires.map((w) => (w.id === 'w5' ? { ...w, b: { part: 'n1', pin: 1 } } : w.id === 'w6' ? { ...w, a: { part: 'n1', pin: 3 } } : w)) },
    more({ ...l.start, wires: l.start.wires.filter((w) => w.id !== 'w5' && w.id !== 'w6') }, [], 'b1.0 n1.1', 'b1.0 n1.3'),
  ],
  'one-to-seven': (l) => [more(l.start, [extra('s1', 'switch', { closed: false })], 'b1.0 n1.4', 'b1.0 n1.3', 'b1.0 s1.0', 's1.1 n1.5')],
  'two-digits': (l) => [
    board(
      [...l.start.parts, extra('p2', 'button'), extra('g1', 'diode')],
      ['+1 -1', 'h9 h10 h11 h12 c12 c11 c10 c9', 'h2 h5', 'c3 c6', 'd7 h7'],
      '+2 a2', 'e2 f2', '-14 a14', 'e14 f14', 'j14 j11', 'j5 j12', 'a12 a13', 'e13 f13', 'j13 i12', '+3 a3', 'a6 a11', 'b6 b7', 'j7 i5',
    ),
  ],
  'pcb-cold-hot': (l) => [
    pcb(
      [16, 13, 2], l.plan!.parts, ['5 0', '1 8', '5 11 180', '8 10'],
      '5,0 5,1 0,1 0,8 1,8', '0,4 1,4', '5,1 10,1 10,4', '0,8 0,12 8,12 8,10', '9,0 15,0 15,12 12,12 12,10', '5,8 5,11', '_12,10 12,12 1,12 1,11',
      '_5,4 5,2 12,2 12,4', '_12,4 12,6 10,6 10,10', '5,6 8,6 8,4', '8,6 14,6 14,4', '14,6 14,10',
    ),
  ],
  'star-one-to-seven': (l) => [
    more({ ...l.start, wires: l.start.wires.map((w) => ({ ...w, id: `y${w.id}` })) }, [extra('s2', 'switch', { closed: false })], 'b1.0 s2.0', 's2.1 n1.6', 's2.1 n1.7'),
  ],
  'first-chip': (l) => [
    more(l.start, [extra('r2', 'resistor', { ohms: 220 })], 'u1.2 r2.1', 'r2.0 u1.5'),
    more(l.start, [extra('r2', 'resistor', { ohms: 220 })], 'u1.2 r2.0', 'r2.1 u1.5'),
  ],
  'take-turns-chip': (l) => [more(l.start, [extra('r3', 'resistor', { ohms: 220 }), extra('d2', 'led')], 'b1.0 r3.0', 'r3.1 d2.0', 'd2.1 u1.2')],
  'stairway-light': (l) => [
    board(
      [...l.start.parts, extra('p1', 'button')],
      ['+1 -1', 'f6 f7 f8 f9 e9 e8 e7 e6', 'g2 g7', 'c2 c8', 'b8 b11', 'h8 h11', 'i11 i13', 'i4 i7'],
      '+2 a2', 'e2 f2', '-4 a4', 'e4 f4', 'j4 j6', '+6 a6', '-11 a11', '-13 a13', 'e13 f13', 'd7 d8',
    ),
  ],
  'pcb-chip-alarm': (l) => [
    pcb(
      [16, 14], l.plan!.parts, ['5 0', '5 8', '5 12', '7 10 180', '10 10'],
      '5,0 5,4', '5,2 13,2 13,8 11,8', '9,0 15,0 15,13 1,13 1,8 5,8', '14,10 15,10', '9,4 9,6 7,6 7,8',
      '7,8 7,12 5,12', '3,10 1,10', '9,8 9,12', '9,10 10,10',
    ),
  ],
  'click-to-tone': (l) => [[1, 1000], [10, 100]].map(([uf, ohms]) => ({ ...l.start, parts: l.start.parts.map((p) => (p.type === 'capacitor' ? { ...p, uf } : p.type === 'resistor' ? { ...p, ohms } : p)) })),
  'light-organ': (l) => [
    board(
      [...l.start.parts, extra('o1', 'sensor', { shine: 0.5 }), extra('a1', 'speaker')],
      ['+1 -1', 'f6 f7 f8 f9 e9 e8 e7 e6', 'b11 b14', 'i8 i11', 'j8 j4'],
      '+6 a6', '-4 a4', 'e4 f4', 'h4 h6', 'h7 h11', 'f11 e11', 'c8 c11', '-14 a14',
    ),
  ],
  'three-notes': (l) => [more(l.start, [extra('p3', 'button'), extra('r3', 'resistor', { ohms: 1000 })], 'u1.2 p3.0', 'p3.1 r3.0', 'r3.1 c1.0')],
  siren: (l) => [more(l.start, [], 'u1.2 r3.0', 'r3.1 u2.4'), more(l.start, [], 'u1.2 r3.1', 'r3.0 u2.4')],
  'star-click-to-tone': (l) => [make(l, [extra('v1', 'potentiometer', { ohms: 10000, knob: 0.5 })].concat([]), 'b1.0 u1.7', 'b1.1 u1.0', 'u1.1 u1.5', 'u1.5 c1.0', 'c1.1 a1.1', 'u1.2 a1.0', 'a1.1 b1.1', 'u1.2 v1.1', 'v1.2 u1.5')],
  'star-first-chip': (l) => [more(l.start, [extra('s1', 'switch', { closed: false })], 'u1.3 s1.0', 's1.1 b1.1')],
  'lean-right': (l) => [flipPart(l.start, 'f1'), { ...l.start, parts: l.start.parts.map((p) => (p.id === 'f1' ? { ...p, rot: 0 } : p)) }],
  'safe-lamp': (l) => [make(l, [{ ...extra('f1', 'tilt', { lean: 0 }), y: -140, rot: 90 }], 'l1.1 b1.1', 'b1.0 f1.0', 'f1.1 l1.0'), make(l, [{ ...extra('f1', 'tilt', { lean: 0 }), rot: 90 }], 'b1.0 l1.0', 'l1.1 f1.1', 'f1.0 b1.1')],
  'which-way': (l) => [
    { ...l.start, parts: [...l.start.parts, { ...extra('f1', 'tilt', { lean: 0 }), x: 60, y: -120, holes: [hole('c5'), hole('c2')] }, { ...extra('f2', 'tilt', { lean: 0 }), x: 220, y: -120, holes: [hole('c9'), hole('c12')] }] },
  ],
  'bike-alarm': (l) => [more(l.start, [{ ...extra('f1', 'tilt', { lean: 0 }), rot: 180 }], 's1.1 f1.0', 'f1.1 k1.0', 'k1.4 k1.0')],
  'code-lock': (l) => [
    more(l.start, [extra('p1', 'button'), extra('p2', 'button'), extra('p3', 'button')], 'b1.0 p1.0', 'p1.1 p3.0', 'p3.1 k1.2', 'b1.0 p2.0', 'p2.1 k1.0'),
  ],
  'night-guard': (l) => [1000, 10000].map((ohms) =>
    more(updatePart(l.start, 'r1', (p) => ({ ...p, ohms })), [extra('f1', 'tilt', { lean: 0 }), extra('o1', 'sensor', { shine: 1 })], 'z1.1 f1.0', 'f1.1 t1.0', 't1.1 o1.0', 'o1.1 b1.1')),
  curtain: (l) => [
    more(l.start, [extra('o1', 'sensor', { shine: 1 })], 'b1.0 k1.4', 'b2.1 k1.3', 'k1.2 e1.0', 'e1.1 b1.1', 'b1.0 o1.0', 'o1.1 k1.0'),
  ],
  kettle: (l) => [1000, 4700].map((ohms) =>
    more(updatePart(l.start, 'r1', (p) => ({ ...p, ohms })), [extra('p1', 'button'), extra('h1', 'thermistor', { heat: 0 })],
      'b1.0 p1.0', 'p1.1 k1.0', 'k1.4 k1.0', 'k1.1 t1.0', 't1.1 h1.0', 'h1.1 b1.1')),
  'sun-fan': (l) => [make(l, [], 'y1.0 e1.0', 'e1.1 y1.1')],
  'two-cells': (l) => [more(l.start, [extra('y2', 'solar', { shine: 1 })], 'y1.0 y2.0', 'y2.1 y1.1')],
  'saved-sun': (l) => [
    make(l, [extra('g1', 'diode')], 'y1.0 g1.0', 'g1.1 c1.0', 'c1.0 r1.0', 'r1.1 d1.0', 'd1.1 c1.1', 'c1.1 y1.1'),
    make(l, [{ ...extra('g1', 'diode'), rot: 180 }], 'y1.0 c1.0', 'c1.0 r1.0', 'r1.1 d1.0', 'd1.1 c1.1', 'c1.1 g1.0', 'g1.1 y1.1'),
  ],
  'garden-light': (l) => [
    more(l.start, [extra('y1', 'solar', { shine: 1 })], 't1.1 y1.1', 'y1.0 t1.2'),
    make(l, [extra('y1', 'solar', { shine: 1 })], 'b1.0 r1.0', 'r1.1 y1.0', 'y1.1 t1.1', 'b1.0 r2.0', 'r2.1 d1.0', 'd1.1 t1.0', 't1.2 b1.1'),
  ],
  'board-two-cells': (l) => [
    board(l.start.parts, ['b2 b5', 'b9 b12', 'e5 e9'], 'd2 d9', 'c5 c12'),
    // Whoever turns the other one around gets the same light.
    board(l.start.parts, ['b5 b2', 'b12 b9', 'e5 e9'], 'd2 d9', 'c5 c12'),
  ],
  'board-saved-sun': (l) => [
    board(l.plan!.parts, ['b1 b4', 'd1 d6', 'c6 c9', 'a6 a11', 'd11 d13'], 'e4 e9', 'd9 e13'),
    board(l.plan!.parts, ['a2 a5', 'e2 e8', 'b8 b5', 'c8 c3', 'd3 d5']),
  ],
  'pcb-garden': (l) => [
    lines(l.start, '6,6 6,7'),
    // Around the broken piece instead of over it.
    lines(l.start, '3,6 6,6'),
  ],
  'pcb-backup': (l) => [
    pcb(
      [13, 11, 2], l.plan!.parts, ['3 0', '4 6 180', '7 7 270', '4 9 180', '0 3'],
      '3,0 3,6 4,6', '7,0 7,3', '7,3 4,3', '0,6 0,3', '0,6 0,9', '7,7 4,7 4,9',
    ),
  ],
  'star-board-saved-sun': (l) => [board(l.start.parts, ['a2 a5', 'e2 e8', 'b8 b5', 'c8 c3', 'd3 d5'])],
  'slow-fill': (l) => [
    make(l, [extra('r2', 'resistor', { ohms: 220 })], 'b1.0 s1.0', 's1.1 r1.0', 'r1.1 r2.0', 'r2.1 c1.0', 'c1.1 b1.1', 'c1.0 m1.0', 'c1.1 m1.1'),
    make(l, [extra('r2', 'resistor', { ohms: 220 })], 'b1.0 s1.0', 's1.1 r1.0', 'r1.1 c1.0', 'c1.1 r2.0', 'r2.1 b1.1', 'c1.0 m1.0', 'c1.1 m1.1'),
  ],
  'up-and-down': (l) => [more(l.start, [extra('r2', 'resistor', { ohms: 220 })], 'c1.0 r2.0', 'r2.1 c1.1')],
  'falling-current': (l) => [
    make({ ...l, start: setMode(l.start, 'm1', 'A') }, [], 'b1.0 s1.0', 's1.1 r1.0', 'r1.1 m1.0', 'm1.1 c1.0', 'c1.1 b1.1'),
    make({ ...l, start: setMode(l.start, 'm1', 'A') }, [], 'b1.0 s1.0', 's1.1 r1.0', 'r1.1 c1.0', 'c1.1 m1.0', 'm1.1 b1.1'),
  ],
  'slow-zigzag': (l) => [more(l.start, [extra('c2', 'capacitor', { uf: 4700 })], 'c1.0 c2.0', 'c2.1 c1.1')],
  'star-slow-fill': (l) => [make(l, [], 'b1.0 s1.0', 's1.1 r1.0', 's1.1 r2.0', 'r1.1 c1.0', 'r2.1 c1.0', 'c1.1 b1.1', 'c1.0 m1.0', 'c1.1 m1.1')],
  'star-saved-sun': (l) => [
    make(l, [extra('r2', 'resistor', { ohms: 220 })], 'y1.0 g1.0', 'g1.1 c1.0', 'c1.0 r1.0', 'r1.1 d1.0', 'd1.1 y1.0', 'c1.1 y1.1', 'y1.0 r2.0', 'r2.1 y1.1'),
    make(l, [], 'y1.0 g1.0', 'g1.1 c1.0', 'c1.0 r1.0', 'r1.1 d1.0', 'd1.1 y1.0', 'c1.1 y1.1'),
  ],
  'star-code-lock': (l) => [more({ ...l.start, wires: l.start.wires.map((w) => ({ ...w, id: `y${w.id}` })) }, [extra('z1', 'buzzer')], 'k1.0 z1.0', 'z1.1 b1.1')],
  'star-safe-lamp': (l) => [{ parts: [...l.start.parts, { ...extra('k1', 'relay'), y: 180 }], wires: wires('b1.0 f1.0', 'f1.1 k1.0', 'k1.1 b1.1', 'b1.0 k1.2', 'k1.3 l1.0', 'l1.1 b1.1') }],
  'star-one-way-fan': (l) => [
    make(l, ['g2', 'g3', 'g4'].map((id) => extra(id, 'diode')), 'b1.0 g1.0', 'g1.1 e1.0', 'e1.1 g2.0', 'g2.1 b1.1', 'b1.1 g3.0', 'g3.1 g1.1', 'g2.0 g4.0', 'g4.1 g1.0'),
  ],
  'star-main-switch': (l) => [
    { ...l.start, wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 l2.0', 'l2.1 b1.1', 's2.0 l2.0', 's2.1 l2.1') },
    { ...l.start, wires: wires('b1.0 l1.0', 'l1.1 l2.0', 'l2.1 s1.0', 's1.1 b1.1', 's2.0 l1.0', 's2.1 l1.1') },
  ],
  'star-night-light': (l) => [{ ...l.start, wires: wires('b1.0 r1.0', 'r1.1 l1.0', 'l1.1 b1.1', 's1.0 l1.0', 's1.1 l1.1') }],
  'star-measure-battery': (l) => [{ ...l.start, wires: wires('b1.0 m1.1', 'm1.0 b1.1') }],
  'star-share-voltage': (l) => [{ ...l.start, wires: wires('b1.0 r1.0', 'r1.1 r2.0', 'r2.1 r3.0', 'r3.1 b1.1', 'r1.0 m1.0', 'r2.1 m1.1') }],
  'star-double-current': (l) => [{ ...l.start, wires: wires('b1.0 m1.0', 'm1.1 r1.0', 'r1.1 r2.0', 'r2.1 b1.1') }],
  'star-half-ohms': (l) => [make(l, [extra('r3', 'resistor', { ohms: 100 })], 'm1.0 r1.0', 'r1.0 r2.0', 'r1.1 r2.1', 'r1.1 r3.0', 'r3.1 m1.1')],
  'star-longer': (l) => {
    const c = { ...l.start, parts: l.start.parts.map((p) => (p.type === 'capacitor' ? { ...p, uf: 10000 } : p)) }
    return [more(c, [extra('c2', 'capacitor', { uf: 10000 })], 'c1.0 c2.0', 'c1.1 c2.1')]
  },
  'star-motor-speed': (l) => [make(l, [extra('b2', 'battery')], 'b1.1 b2.0', 'b1.0 v1.2', 'b2.1 v1.0', 'v1.1 e1.0', 'e1.1 b1.1')],
  'star-door-alarm': (l) => [{ ...l.start, wires: wires('b1.0 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1', 't1.1 s1.0', 's1.1 b1.1', 's1.0 s2.0', 's2.1 s1.1') }],
  'star-two-doors': (l) => [{ ...l.start, wires: wires('b1.0 p1.0', 'p1.1 r1.0', 'r1.1 z1.0', 'z1.1 b1.1', 'r1.0 p2.0', 'p2.1 r1.1') }],
  'star-both-hands': (l) => [
    { parts: l.start.parts.filter((p) => p.id !== 't2' && p.id !== 'r2'), wires: wires('b1.0 p1.0', 'p1.1 p2.0', 'p2.1 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1') },
  ],
  'star-two-floors': (l) => [
    { ...l.start, wires: wires('b1.0 k1.2', 'b1.0 s1.0', 'b1.0 s2.0', 's1.1 k1.0', 's2.1 k2.1', 'k1.1 b1.1', 'k2.2 l1.0', 'k2.0 l1.1', 'l1.1 b1.1', 'k1.3 k2.3', 'k1.4 k2.4') },
  ],
  'star-rails': (l) => [board(l.start.parts, ['+1 -1', '+6 -6'])],
  'star-board-led': (l) => [board(l.start.parts, ['+1 -1', '+11 a5', 'b5 -5'])],
  'star-board-switch': (l) => [board(l.start.parts, ['+1 -1', '+6 a6', 'b6 -12'])],
  'star-board-afterglow': (l) => [board(l.start.parts, ['+1 -1', '+6 a9', 'e9 e4', 'a4 -4', 'b9 -12'])],
  'star-board-reversed': (l) => [board(l.start.parts, ['+1 -1', '+14 a14', 'e14 e11', 'b10 a11 -10', 'a10 +5'])],
  'star-board-weak-knob': (l) => [board(l.start.parts, ['+1 -1', '-5 b7 +5', 'a9 -9', 'e8 e7 e9'], '+8 a8')],
  'star-board-stairway': (l) => [board(l.start.parts, ['+1 -1', '+8 a4', 'd4 d10', 'c12 b10 -12', 'a12 +6', 'e4 -4'])],
  'star-board-sensor': (l) => [board(l.start.parts, ['+1 -1', '+14 a14', 'a11 -11', 'c14 c11'])],
  'star-board-volts': (l) => [board(l.start.parts, ['+1 -1', '+5 a5', 'b5 -11', '+8 d5'])],
  'star-board-daylight': (l) => [board(l.start.parts, ['+1 -1', '-10 d8', 'a8 +14', 'b5 b8 -6', '+2 a5'])],
  'star-board-dusk': (l) => [board(l.start.parts, ['+1 -1', '+2 a5 +3', 'd5 -2', 'a7 b5 -7', 'b7 +12'])],
  'star-board-belt': (l) => [board(l.start.parts, ['+1 -1', '+14 a14', 'd14 d9', 'a9 -4', 'e9 -9'])],
  'star-board-truck': (l) => [board(l.start.parts, ['+1 -1', 'j8 e10', 'f8 d7', '+3 a3', '+11 a11', 'c7 a10 -7', 'f4 d3 f5', 'b7 b3', 'c11 c10'], '+8 g8', '-5 g5', 'e11 g4')],
  'star-copper-detour': (l) => [
    pcb([11, 8, 1], l.start.parts, ['3 0', '3 2'], '3,0 3,2', '7,0 7,2'),
  ],
  'star-copper-turn': (l) => [
    pcb([5, 7, 1], l.start.parts, ['0 0', '0 2'], '0,0 0,2', '4,0 4,2'),
  ],
  'star-pcb-switch': (l) => [
    pcb([11, 9, 1], l.start.parts, ['3 0', '4 1 90', '6 5 270'], '3,0 4,0 4,1', '7,0 7,1 6,1', '4,5 6,5'),
  ],
  'star-pcb-place': (l) => [
    pcb([11, 9, 1], l.start.parts, ['3 0', '4 2 180', '1 4', '7 4 270'], '7,0 7,1', '5,4 7,4', '3,0 3,2 4,2', '0,2 0,4 1,4'),
  ],
  'star-pcb-sides': (l) => [
    pcb([11, 11, 2], l.start.parts, ['3 0', '3 4', '1 6 270', '9 4 270', '3 2'], '7,4 9,4', '1,2 3,2', '7,0 9,0', '7,0 7,2', '3,0 4,0 4,4 3,4', '3,4 3,6 1,6'),
  ],
  'star-pcb-blinker': (l) => [
    pcb([13, 11, 2], l.start.parts, ['4 0', '4 5', '10 1 90', '8 7 180', '9 9 180'], '4,0 4,1', '8,1 10,1', '8,5 9,5', '9,5 10,5', '9,5 9,9', '8,0 5,0 5,5 4,5', '4,5 4,7', '4,7 4,9 5,9', '8,3 7,3 7,7 8,7'),
  ],
  'star-pcb-fader': (l) => [
    pcb([13, 9, 1], l.start.parts, ['4 0', '1 5 270', '3 2', '3 5'], '1,5 3,5', '1,1 3,1 3,2', '8,0 8,2 7,2', '7,2 7,5', '4,0 4,3 2,3'),
  ],
  'star-pcb-reversed': (l) => [
    pcb([13, 11, 1], l.start.parts, ['4 0', '2 0 90', '2 6', '4 3', '0 0 90'], '4,0 2,0', '2,0 0,0', '2,4 2,6', '6,6 6,4', '8,0 8,3', '4,3 0,3 0,4'),
  ],
  'star-pcb-alarm': (l) => [
    pcb([13, 11, 2], l.start.parts, ['4 0', '4 1 90', '8 5 270', '2 7', '2 1 90'], '4,0 4,1', '4,1 2,1', '8,0 8,1', '2,7 2,5', '4,5 4,8', '4,5 8,5', '_8,1 6,1 6,7'),
  ],
  'star-pcb-night': (l) => [
    pcb([13, 9, 1], l.start.parts, ['4 0', '4 1 90', '8 5 270', '6 5 270'], '4,0 4,1', '8,0 8,1', '8,1 6,1 6,2', '4,5 6,5', '6,5 8,5'),
  ],
  'star-pcb-fan': (l) => [
    pcb([13, 11, 2], l.start.parts, ['4 0', '3 1 90', '5 7', '8 5 270', '6 1 90'], '8,0 8,1', '4,0 4,1 3,1', '4,0 6,0 6,1', '8,5 6,5', '3,5 5,5', '5,5 5,7', '5,5 5,3 9,3', '_8,1 8,4 9,4 9,7'),
  ],
  'star-pcb-barrier': (l) => [
    pcb([15, 12, 2], l.start.parts, ['5 0', '10 3 90', '8 7 270', '6 6 90', '2 5', '3 10 270'], '5,0 5,2', '5,2 10,2 10,3', '5,2 5,5 2,5', '2,5 2,10 3,10', '6,5 6,6', '6,6 3,6', '10,7 8,7', '7,3 8,3', '7,3 6,3', '7,3 7,10 6,10', '_9,0 9,3 8,3', '_3,6 3,1 2,1', '_8,7 5,7 5,8'),
  ],
  'star-pcb-horn': (l) => [
    pcb([11, 9, 1], l.start.parts, ['3 0', '4 1 90', '6 5 270'], '3,0 4,0 4,1', '7,0 7,1 6,1', '4,5 6,5'),
  ],
  'star-pcb-quiet': (l) => [
    pcb([11, 9, 1], l.start.parts, ['3 0', '3 1 90', '7 5 270', '3 7'], '3,0 3,1', '7,0 7,1', '3,5 3,7', '7,5 7,7'),
  ],
  'star-pcb-burglar': (l) => [
    pcb([15, 12, 2], l.start.parts, ['5 0', '4 0 180', '1 2 90', '3 6', '9 5 270'], '4,0 5,0', '9,0 9,1', '0,0 0,2 1,2', '1,2 3,2', '1,6 3,6', '3,6 3,4 7,4', '7,4 9,4 9,5', '_9,1 8,1 8,6 7,6'),
  ],
}
