import { describe, expect, it } from 'vitest'
import { applyRow, evaluate, naturalRoles } from '../levels/evaluate'
import { board, levels, part, wires } from '../levels/levels'
import { extra, more, solutions } from '../levels/solutions'
import { flipPart, parseCircuit } from './edit'
import { simulate } from './simulate'
import type { Circuit, Rotation } from './types'

/** Battery, diode, and something that uses the current. */
const loop = (load: Circuit['parts'][number], rot: Rotation = 0): Circuit => {
  const c = { parts: [part('b1', 'battery', -120, 0, 90), part('g1', 'diode', 0, -120), load], wires: wires('b1.0 g1.0', `g1.1 ${load.id}.0`, `${load.id}.1 b1.1`) }
  return rot === 180 ? flipPart(c, 'g1') : c
}
const level = (id: string) => levels.find((l) => l.id === id)!
const solved = (id: string) => solutions[id](level(id))[0]
const judge = (id: string, c: Circuit) => evaluate(c, level(id).rows, level(id).plan)

describe('diodes', () => {
  it('uses about 0.7 V for itself', () => {
    const { parts } = simulate(loop(part('r1', 'resistor', 120, 0, 90, { ohms: 470 })))
    expect(parts.g1.volts).toBeGreaterThan(0.65)
    expect(parts.g1.volts).toBeLessThan(0.75)
    expect(parts.g1.open).toBeGreaterThan(0.8)
  })

  it('makes a lamp only a little dimmer', () => {
    const { parts, status } = simulate(loop(part('l1', 'lamp', 120, 0, 90)))
    expect(status).toBe('closed')
    expect(parts.g1.volts).toBeLessThan(0.95)
    expect(parts.l1.light).toBeGreaterThan(0.55)
  })

  it('blocks the other way', () => {
    const { parts, status } = simulate(loop(part('l1', 'lamp', 120, 0, 90), 180))
    expect(status).toBe('blocked')
    expect(parts.g1).toMatchObject({ reversed: true, over: false })
    expect(parts.l1.light).toBeLessThan(0.001)
  })

  it('does not survive a short circuit', () => {
    const { parts, status } = simulate({ parts: [part('b1', 'battery', 0, 0), part('g1', 'diode', 0, 100)], wires: wires('b1.0 g1.0', 'g1.1 b1.1') })
    expect(status).toBe('short')
    expect(parts.g1.over).toBe(true)
  })

  it('works on a breadboard and comes back from saved data', () => {
    const c = board([part('b1', 'battery', 0, 0, 90), part('g1', 'diode', 0, 0), part('l1', 'lamp', 0, 0)], ['+1 -1', '+3 a3', 'b3 b6'], '-6 a6')
    expect(simulate(c).parts.l1.light).toBeGreaterThan(0.55)
    expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
  })
})

describe('a goal with a turned battery', () => {
  it('turns the battery and nothing else', () => {
    for (const id of ['one-way-fan', 'pcb-rectifier']) {
      const c = solved(id)
      const turned = applyRow(c, { turned: [true] }, naturalRoles(c))
      expect(simulate(turned).parts.b1.volts).toBeCloseTo(simulate(c).parts.b1.volts, 0)
      expect(turned).toEqual(flipPart(c, 'b1'))
      expect(applyRow(c, { turned: [false] }, naturalRoles(c))).toEqual(c)
    }
  })
})

describe('what goes wrong with diodes', () => {
  it('says that the diode blocks', () => {
    expect(judge('one-way-fan', flipPart(solved('one-way-fan'), 'g1')).failure).toEqual({ row: 0, reason: 'blocked' })
    expect(judge('spare-battery', flipPart(solved('spare-battery'), 'g1')).passed).toBe(false)
  })

  it('needs a diode where a wire would do too much', () => {
    const plain = (id: string, ...list: string[]) => judge(id, more(level(id).start, [], ...list)).failure
    expect(plain('one-way-fan', 'b1.0 e1.0')).toEqual({ row: 1, reason: 'turning' })
    expect(plain('spare-battery', 'b3.0 l1.0')).toEqual({ row: 0, reason: 'short' })
    const two = solved('two-for-one')
    const wired = { ...two, parts: two.parts.filter((p) => p.type !== 'diode'), wires: [...two.wires, { id: 'x', a: { part: '@', pin: two.parts.at(-1)!.holes![0] }, b: { part: '@', pin: two.parts.at(-1)!.holes![1] }, color: 0 }] }
    expect(judge('two-for-one', wired).failure).toEqual({ row: 0, reason: 'bypass' })
  })

  it('lets the current through only one half of an unfinished rectifier', () => {
    expect(judge('pcb-rectifier', level('pcb-rectifier').start).failure).toEqual({ row: 1, reason: 'blocked' })
  })

  it('accepts a rectifier on the table', () => {
    const parts = [...level('one-way-fan').start.parts, ...['g1', 'g2', 'g3', 'g4'].map((id) => extra(id, 'diode'))]
    const c = { parts, wires: wires('b1.0 g1.0', 'g1.1 e1.0', 'e1.1 g2.0', 'g2.1 b1.1', 'b1.1 g3.0', 'g3.1 e1.0', 'e1.1 g4.0', 'g4.1 b1.0') }
    expect(evaluate(c, level('pcb-rectifier').rows).passed).toBe(true)
  })
})
