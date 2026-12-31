import { describe, expect, it } from 'vitest'
import { setMode, updatePart } from '../circuit/edit'
import type { Circuit } from '../circuit/types'
import { bendAt, curveAt, dashed, topOf, zigzagAt } from './curve'
import { evaluate, type Row } from './evaluate'
import { levels, part, wires } from './levels'
import { solutions } from './solutions'

/** A capacitor that fills through a resistor as soon as the switch is closed. */
const filling = (ohms: number, probes = 'm1.0 c1.0|m1.1 c1.1'): Circuit => ({
  parts: [
    part('b1', 'battery', -280, 0, 90), part('s1', 'switch', -180, -140, 0, { closed: false }), part('r1', 'resistor', -20, -140, 0, { ohms }),
    part('c1', 'capacitor', 80, 0, 90, { uf: 4700 }), part('m1', 'meter', 260, 0, 90, { mode: 'V' }),
  ],
  wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 c1.0', 'c1.1 b1.1', ...probes.split('|').filter(Boolean)),
})
const upTo = (pace: number): Row[] => [{ switches: [true], curves: [{ unit: 'V', from: 0, to: 4.5, pace }] }]
const why = (c: Circuit, rows: Row[]) => evaluate(c, rows).failure?.reason ?? null

describe('curves as goals', () => {
  it('follow the charge of a capacitor', () => {
    const goal = { unit: 'V', from: 0, to: 4.5, pace: 2 } as const
    expect(bendAt(goal, 0)).toBe(0)
    expect(bendAt(goal, 2)).toBeCloseTo(4.5 * 0.632, 2)
    expect(bendAt(goal, 60)).toBeCloseTo(4.5, 5)
    expect(topOf(goal)).toBe(4.5)
    const zigzag = { low: 1, high: 3, period: 2 }
    expect([0, 0.5, 1, 1.5, 2].map((t) => zigzagAt(zigzag, t))).toEqual([1, 2, 3, 2, 1])
    expect(curveAt(zigzag, 1)).toBe(topOf(zigzag))
    expect(dashed(zigzag, 4, (t) => t, (v) => v)).toBe('M0.0 1.0L1.0 3.0L2.0 1.0L3.0 3.0L4.0 1.0')
  })

  it('are met with the right resistance, and tell which way the others are off', () => {
    expect(why(filling(470), upTo(2.21))).toBeNull()
    expect(why(filling(220), upTo(2.21))).toBe('curveHigh')
    expect(why(filling(1000), upTo(2.21))).toBe('curveLow')
  })

  it('need the multimeter in the right place', () => {
    expect(why(filling(470, ''), upTo(2.21))).toBe('gap')
    expect(why(filling(470, 'm1.1 c1.0|m1.0 c1.1'), upTo(2.21))).toBe('swapped')
    expect(why(setMode(filling(470), 'm1', 'A'), upTo(2.21))).not.toBeNull()
    expect(why(setMode(filling(470), 'm1', 'Ω'), upTo(2.21))).toBe('wrongMode')
  })

  it('tell a slow zigzag from a fast one, and from none', () => {
    const level = levels.find((l) => l.id === 'slow-zigzag')!
    const [right] = solutions['slow-zigzag'](level)
    const uf = (c: Circuit, id: string, to: number) => updatePart(c, id, (p) => ({ ...p, uf: to }))
    expect(why(right, level.rows)).toBeNull()
    expect(why(level.start, level.rows)).toBe('zigzagFast')
    expect(why(uf(right, 'c2', 10000), level.rows)).toBe('zigzagSlow')
    expect(why({ ...level.start, wires: level.start.wires.filter((w) => !(w.a.part === 'u1' && w.a.pin === 2)) }, level.rows)).not.toBeNull()
  })

  it('do not accept the voltage where the current was asked for', () => {
    const level = levels.find((l) => l.id === 'falling-current')!
    expect(why(level.start, level.rows)).toBe('wrongMode')
    for (const c of solutions['falling-current'](level)) expect(why(c, level.rows)).toBeNull()
  })
})
