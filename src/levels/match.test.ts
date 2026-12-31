import { describe, expect, it } from 'vitest'
import { flipPart, stepValue } from '../circuit/edit'
import type { Circuit } from '../circuit/types'
import { examples } from './examples'
import { board, part, wires } from './levels'
import { sameCircuit } from './match'
import { compareWith } from './steps'

const parts = [part('b1', 'battery', 0, 0), part('r1', 'resistor', 0, 0, 0, { ohms: 220 }), part('r2', 'resistor', 0, 0, 0, { ohms: 220 }), part('d1', 'led', 0, 0), part('l1', 'lamp', 0, 0)]
/** An LED behind one resistor, and a lamp behind the other one. */
const plan: Circuit = { parts, wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 'b1.0 r2.0', 'r2.1 l1.0', 'l1.1 b1.1') }
const with_ = (...list: string[]): Circuit => ({ parts, wires: wires(...list) })

describe('the same circuit', () => {
  it('may have other names, other wires, and parts the other way round', () => {
    expect(sameCircuit(plan, plan)).toBe(true)
    expect(sameCircuit(with_('b1.0 r2.0', 'r2.1 d1.0', 'd1.1 b1.1', 'b1.0 r1.0', 'r1.1 l1.0', 'l1.1 b1.1'), plan)).toBe(true)
    expect(sameCircuit(with_('r2.0 r1.1', 'b1.0 r2.0', 'r1.0 d1.0', 'd1.1 l1.0', 'l1.0 b1.1', 'l1.1 r2.1'), plan)).toBe(true)
  })

  it('has the same parts, values and connections', () => {
    expect(sameCircuit(flipPart(plan, 'd1'), plan)).toBe(false)
    expect(sameCircuit(stepValue(plan, 'r1', 1), plan)).toBe(false)
    expect(sameCircuit({ ...plan, parts: parts.slice(1) }, plan)).toBe(false)
    expect(sameCircuit({ ...plan, wires: plan.wires.slice(1) }, plan)).toBe(false)
    expect(sameCircuit({ ...plan, wires: [...plan.wires, ...wires('r1.1 r2.1').map((w) => ({ ...w, id: 'w9' }))] }, plan)).toBe(false)
    // As many connections as before, but between other legs.
    expect(sameCircuit(with_('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 'r1.1 r2.0', 'r2.1 l1.0', 'l1.1 b1.1'), plan)).toBe(false)
  })

  it('is found quickly among many equal parts', () => {
    const lamps = Array.from({ length: 12 }, (_, i) => part(`l${i}`, 'lamp', 0, 0))
    const rows = (order: number[]): Circuit => ({ parts: [parts[0], ...lamps], wires: wires(...order.flatMap((n, i) => [i % 3 === 0 ? `b1.0 l${n}.0` : `l${order[i - 1]}.1 l${n}.0`, ...(i % 3 === 2 ? [`l${n}.1 b1.1`] : [])])) })
    const straight = lamps.map((_, i) => i)
    const start = performance.now()
    expect(sameCircuit(rows([...straight].reverse()), rows(straight))).toBe(true)
    for (const { circuit } of examples) if (!circuit.board && !circuit.pcb) expect(sameCircuit(circuit, circuit)).toBe(true)
    expect(performance.now() - start).toBeLessThan(500)
  })
})

it('tells what is wrong with a breadboard', () => {
  const loop: Circuit = { parts: [parts[0], parts[4]], wires: wires('b1.0 l1.0', 'l1.1 b1.1') }
  const plugged = (...jumpers: string[]) => board(loop.parts, ['+1 -1', 'c4 c8'], ...jumpers)
  expect(compareWith(plugged('+4 a4', '-8 a8'), loop)).toEqual({ missing: false, loose: false, joined: false, facing: false })
  expect(compareWith(plugged('+4 a4'), loop)).toEqual({ missing: false, loose: true, joined: false, facing: false })
  expect(compareWith(plugged('+4 a4', '-8 a8', 'b4 b8'), loop)).toMatchObject({ joined: true })
  expect(compareWith({ ...plugged(), parts: [plugged().parts[0]] }, loop)).toMatchObject({ missing: true })
})
