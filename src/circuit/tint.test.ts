import { describe, expect, it } from 'vitest'
import { wires } from '../levels/levels'
import { newPart, nextTint, parseCircuit } from './edit'
import { simulate } from './simulate'
import { EMPTY, TINTS, type Circuit, type Tint } from './types'

const lit = (tint: Tint | undefined, ohms: number): Circuit => ({
  parts: [
    { id: 'b1', type: 'battery', x: 0, y: 0, rot: 90 }, { id: 'r1', type: 'resistor', x: 100, y: 0, rot: 0, ohms }, { id: 'd1', type: 'led', x: 300, y: 0, rot: 90, tint },
  ],
  wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
})

describe('LEDs of different colors', () => {
  it('need about 2 V for red and 3 V for blue, so the same resistor lets less current through', () => {
    const volts = TINTS.map((tint) => simulate(lit(tint, 220)).parts.d1.volts)
    expect(volts[0]).toBeCloseTo(2, 1)
    expect(volts[3]).toBeCloseTo(3.1, 1)
    const amps = TINTS.map((tint) => simulate(lit(tint, 220)).parts.d1.current)
    expect(amps).toEqual(amps.toSorted((a, b) => b - a))
    expect(simulate(lit(undefined, 220)).parts.d1.current).toBe(amps[0])
  })

  it('go through all colors and are red to begin with', () => {
    let c: Circuit = { ...EMPTY, parts: [newPart(EMPTY, 'led')] }
    const seen = TINTS.map(() => (c = nextTint(c, 'd1')).parts[0].tint)
    expect(seen).toEqual(['yellow', 'green', 'blue', 'red'])
  })

  it('come back from storage, but only with colors that exist', () => {
    expect(parseCircuit(lit('blue', 220))).toEqual(lit('blue', 220))
    expect(parseCircuit(lit('pink' as Tint, 220))).toBeNull()
    const odd = lit(undefined, 220)
    odd.parts[1].tint = 'blue'
    expect(parseCircuit(odd)).toBeNull()
  })
})
