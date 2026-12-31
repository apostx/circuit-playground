import { expect, it } from 'vitest'
import { levels, part, wires } from '../levels/levels'
import { solutions } from '../levels/solutions'
import { cautionsFor } from './real'
import type { Circuit } from './types'

const solved = (id: string) => solutions[id](levels.find((l) => l.id === id)!)[0]

it('warns of what a picture does not show', () => {
  expect(cautionsFor(solved('first-light'))).toEqual([])
  expect(cautionsFor(solved('kettle'))).toEqual(['spike'])
  expect(cautionsFor(solved('bike-alarm'))).toEqual(['weakTilt'])
  // A relay on its own does no harm: nothing that breaks switches its coil off.
  expect(cautionsFor(solved('latch'))).toEqual([])
})

it('knows when a resistor gets too hot, also behind an open switch', () => {
  const heater = (ohms: number): Circuit => ({
    parts: [part('b1', 'battery', 0, 0), part('s1', 'switch', 0, 0, 0, { closed: false }), part('r1', 'resistor', 0, 0, 0, { ohms })], wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 b1.1'),
  })
  expect(cautionsFor(heater(47))).toEqual(['hotResistor'])
  expect(cautionsFor(heater(100))).toEqual([])
})
