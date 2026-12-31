import { describe, expect, it } from 'vitest'
import { evaluate } from '../levels/evaluate'
import { levels, part, wires } from '../levels/levels'
import { extra, more, solutions } from '../levels/solutions'
import { fromCode, toCode } from '../share'
import { newPart, parseCircuit, removePart, setHeat, tap, updatePart } from './edit'
import { simulate } from './simulate'
import { EMPTY, thermistorOhms, type Circuit } from './types'

const level = (id: string) => levels.find((l) => l.id === id)!
const failure = (id: string, c: Circuit) => evaluate(c, level(id).rows, level(id).plan).failure
const heated = (c: Circuit, heat: number) => simulate(setHeat(c, 'h1', heat))

describe('heat sensors', () => {
  it('lets more current through the hotter it gets', () => {
    const at = [0, 0.25, 0.5, 0.75, 1].map((heat) => thermistorOhms({ ...newPart(EMPTY, 'thermistor'), heat }))
    expect(at).toEqual([10_000, 3200, 1000, 320, 100])
  })

  it('changes between hot and cold with a tap', () => {
    const c: Circuit = { parts: [newPart(EMPTY, 'thermistor')], wires: [] }
    const hot = tap(c, 'h1')!
    expect(hot.parts[0].heat).toBe(1)
    expect(tap(hot, 'h1')!.parts[0].heat).toBe(0)
  })

  it('shows on a multimeter what its label says', () => {
    const c: Circuit = { parts: [part('h1', 'thermistor', 0, 0, 0, { heat: 0.3 }), part('m1', 'meter', 0, 200, 0, { mode: 'Ω' })], wires: wires('h1.0 m1.0', 'h1.1 m1.1') }
    expect(simulate(c).parts.m1.ohms).toBeCloseTo(2500, 0)
  })

  it('travels in links, and damaged ones are refused', async () => {
    const c = solutions['hot-fan'](level('hot-fan'))[0]
    expect((await fromCode(await toCode(c)))!.parts.find((p) => p.type === 'thermistor')!.heat).toBe(0)
    expect(parseCircuit(updatePart(c, 'h1', (p) => ({ ...p, heat: 7 })))).toBeNull()
    expect(parseCircuit(updatePart(c, 'h1', ({ heat: _, ...p }) => p))).toBeNull()
  })
})

describe('what goes wrong with a heat sensor', () => {
  // The level comes with the resistor in its place, so it has to go first.
  const start = removePart(level('hot-fan').start, 'r1')
  const [h1, r1] = [extra('h1', 'thermistor', { heat: 0 }), extra('r1', 'resistor', { ohms: 1000 })]

  it('needs the resistor to B, and in the right place', () => {
    expect(failure('hot-fan', more(start, [h1], 'b1.0 h1.0', 'h1.1 t1.1'))).toEqual({ row: 0, reason: 'turning' })
    expect(failure('hot-fan', more(start, [h1, r1], 'b1.0 r1.0', 'r1.1 t1.1', 't1.1 h1.0', 'h1.1 b1.1'))).toEqual({ row: 0, reason: 'turning' })
  })

  it('needs one LED to take the voltage from the other', () => {
    expect(failure('blue-or-red', more(level('blue-or-red').start, [h1], 'b1.0 h1.0', 'h1.1 d2.0'))).toEqual({ row: 1, reason: 'bypass' })
  })

  it('lets a small resistor wait for more heat', () => {
    const c = level('too-early').start
    expect(failure('too-early', c)).toEqual({ row: 0, reason: 'noisy' })
    const small = updatePart(c, 'r1', (p) => ({ ...p, ohms: 100 }))
    expect([0, 0.3, 0.5, 0.8, 1].map((heat) => heated(small, heat).parts.z1.light > 0.8)).toEqual([false, false, false, true, true])
  })
})
