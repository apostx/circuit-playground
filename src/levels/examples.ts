import type { Circuit } from '../circuit/types'
import { levels, part, wires } from './levels'
import { solutions } from './solutions'

export interface Example {
  title: string
  circuit: Circuit
}

/** A finished level that is worth taking apart. */
const solved = (id: string): Example => {
  const level = levels.find((l) => l.id === id)!
  return { title: level.title, circuit: solutions[id](level)[0] }
}

/** Ready circuits for free play. Everything in them can be changed. */
export const examples: Example[] = [
  {
    title: 'Morse code',
    circuit: {
      parts: [
        part('b1', 'battery', -240, 20, 90), part('p1', 'button', -120, -120), part('z1', 'buzzer', 40, 20, 90),
        part('r1', 'resistor', 120, -120, 0, { ohms: 220 }), part('d1', 'led', 220, 20, 90, { tint: 'green' }),
      ],
      wires: wires('b1.0 p1.0', 'p1.1 z1.0', 'z1.0 r1.0', 'r1.1 d1.0', 'z1.1 b1.1', 'd1.1 z1.1'),
    },
  },
  {
    title: 'Mood light',
    circuit: {
      parts: [
        part('b1', 'battery', -300, 0, 90),
        ...(['red', 'green', 'blue'] as const).flatMap((tint, i) => [
          part(`r${i + 1}`, 'resistor', -140 + 180 * i, -140, 90, { ohms: tint === 'blue' ? 47 : 100 }),
          part(`v${i + 1}`, 'potentiometer', -140 + 180 * i, 0, 90, { ohms: 1000, knob: [0.1, 0.5, 0.05][i] }),
          part(`d${i + 1}`, 'led', -140 + 180 * i, 140, 90, { tint }),
        ]),
      ],
      wires: wires('b1.0 r1.0', 'r1.0 r2.0', 'r2.0 r3.0', 'r1.1 v1.0', 'r2.1 v2.0', 'r3.1 v3.0', 'v1.1 d1.0', 'v2.1 d2.0', 'v3.1 d3.0', 'd1.1 b1.1', 'd2.1 d1.1', 'd3.1 d2.1'),
    },
  },
  {
    title: 'Sunny fan',
    circuit: {
      parts: [
        part('b1', 'battery', -240, 0, 90), part('o1', 'sensor', -100, -100, 0, { shine: 1 }), part('r1', 'resistor', 20, -40, 0, { ohms: 1000 }),
        part('t1', 'transistor', 160, -40), part('e1', 'motor', 180, -180, 90),
      ],
      wires: wires('b1.0 o1.0', 'o1.1 r1.0', 'r1.1 t1.1', 'o1.0 e1.0', 'e1.1 t1.0', 't1.2 b1.1'),
    },
  },
  {
    title: 'Police lights',
    circuit: {
      parts: [
        part('b1', 'battery', -360, 0, 90), part('r1', 'resistor', -220, -60, 90, { ohms: 1000 }), part('r2', 'resistor', 60, -60, 90, { ohms: 1000 }),
        part('r3', 'resistor', -120, -180, 90, { ohms: 100 }), part('d1', 'led', -120, -20, 90, { tint: 'red' }),
        part('r4', 'resistor', 160, -180, 90, { ohms: 47 }), part('d2', 'led', 160, -20, 90, { tint: 'blue' }),
        part('c1', 'capacitor', -40, 40, 0, { uf: 470 }), part('c2', 'capacitor', -40, 120, 180, { uf: 470 }),
        part('t1', 'transistor', -140, 200), part('t2', 'transistor', 140, 200),
      ],
      wires: wires(
        'b1.0 r1.0', 'r1.0 r3.0', 'r3.0 r2.0', 'r2.0 r4.0', 'r3.1 d1.0', 'r4.1 d2.0', 'r1.1 t1.1', 'd1.1 t1.0', 'r2.1 t2.1', 'd2.1 t2.0',
        't1.0 c1.0', 'c1.1 t2.1', 't2.0 c2.0', 'c2.1 t1.1', 't1.2 b1.1', 't2.2 t1.2',
      ),
    },
  },
  {
    // More light, faster beeps.
    title: 'Sunny beeper',
    circuit: {
      parts: [
        part('b1', 'battery', -360, 0, 90), part('r1', 'resistor', -220, -60, 90, { ohms: 1000 }), part('r3', 'resistor', -120, -100, 90, { ohms: 100 }),
        part('o1', 'sensor', 60, -160, 90, { shine: 0.8 }), part('r2', 'resistor', 60, -20, 90, { ohms: 220 }), part('z1', 'buzzer', 160, -100, 90),
        part('c1', 'capacitor', -40, 40, 0, { uf: 470 }), part('c2', 'capacitor', -40, 120, 180, { uf: 470 }),
        part('t1', 'transistor', -140, 200), part('t2', 'transistor', 140, 200),
      ],
      wires: wires(
        'b1.0 r1.0', 'r1.0 r3.0', 'r3.0 o1.0', 'o1.0 z1.0', 'o1.1 r2.0', 'r1.1 t1.1', 'r3.1 t1.0', 'r2.1 t2.1', 'z1.1 t2.0',
        't1.0 c1.0', 'c1.1 t2.1', 't2.0 c2.0', 'c2.1 t1.1', 't1.2 b1.1', 't2.2 t1.2',
      ),
    },
  },
  {
    // One shadow, and it beeps until the switch opens.
    title: 'Treasure alarm',
    circuit: {
      parts: [
        part('b1', 'battery', -340, 20, 90), part('s1', 'switch', -240, -180, 0, { closed: true }), part('r1', 'resistor', -160, -80, 90, { ohms: 1000 }),
        part('o1', 'sensor', -160, 80, 90, { shine: 1 }), part('t1', 'transistor', -20, -20), part('k1', 'relay', 160, -60, 90), part('z1', 'buzzer', 0, -160, 90),
      ],
      wires: wires(
        'b1.0 s1.0', 's1.1 r1.0', 'r1.1 t1.1', 'r1.1 o1.0', 'o1.1 b1.1', 'r1.0 z1.0', 'z1.1 t1.0', 'z1.0 k1.0', 'k1.1 t1.0', 't1.0 k1.2', 'k1.4 t1.2', 't1.2 o1.1',
      ),
    },
  },
  {
    // Hold the button, let go, and watch the curve.
    title: 'Charging curve',
    circuit: {
      parts: [
        part('b1', 'battery', -300, 0, 90), part('p1', 'button', -200, -140), part('r1', 'resistor', -40, -140, 0, { ohms: 220 }), part('c1', 'capacitor', 60, 0, 90, { uf: 4700 }),
        part('m1', 'meter', 200, 0, 90, { mode: 'V' }), part('r2', 'resistor', 320, -60, 90, { ohms: 470 }), part('d1', 'led', 320, 80, 90, { tint: 'green' }),
      ],
      wires: wires('b1.0 p1.0', 'p1.1 r1.0', 'r1.1 c1.0', 'c1.0 m1.0', 'm1.0 r2.0', 'r2.1 d1.0', 'd1.1 m1.1', 'm1.1 c1.1', 'c1.1 b1.1'),
    },
  },
  {
    // The chip listens to the capacitor: it switches at the top and at the bottom of every zigzag.
    title: 'Zigzag curve',
    circuit: {
      parts: [
        part('b1', 'battery', -300, -20, 90), part('u1', 'timer', -120, -20), part('r2', 'resistor', 20, -20, 90, { ohms: 470 }), part('c1', 'capacitor', 140, -20, 90, { uf: 2200 }),
        part('m1', 'meter', 280, -20, 90, { mode: 'V' }), part('r1', 'resistor', 20, 140, 0, { ohms: 220 }), part('d1', 'led', 180, 140, 0),
      ],
      wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.1 u1.5', 'u1.5 r2.0', 'u1.2 r2.1', 'u1.5 c1.0', 'c1.0 m1.0', 'c1.1 d1.1', 'm1.1 c1.1', 'u1.2 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
    },
  },
  ...['board-truck', 'board-dusk', 'board-knob', 'pcb-turns', 'pcb-barrier', 'pcb-burglar'].map(solved),
]
