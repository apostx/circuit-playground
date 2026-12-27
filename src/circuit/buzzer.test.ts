import { describe, expect, it } from 'vitest'
import { board, pcb, wires } from '../levels/levels'
import { addToBoard, schematicOf, schematicSim } from './board'
import { flipPart, newPart, parseCircuit } from './edit'
import { Engine } from './engine'
import { readingOf } from './meter'
import { addToPcb } from './pcb'
import { simulate } from './simulate'
import { EMPTY, EMPTY_BOARD, EMPTY_PCB, type Circuit, type Part, type PartType } from './types'

const part = (id: string, type: PartType, extra: Partial<Part> = {}): Part => ({ id, type, x: 0, y: 0, rot: 0, ...extra })
const circuit = (parts: Part[], ...list: string[]): Circuit => ({ parts, wires: wires(...list) })
const [b1, b2, z1, l1] = [part('b1', 'battery'), part('b2', 'battery'), part('z1', 'buzzer'), part('l1', 'lamp')]
const through = (ohms: number) => simulate(circuit([b1, part('r1', 'resistor', { ohms }), z1], 'b1.0 r1.0', 'r1.1 z1.0', 'z1.1 b1.1')).parts.z1.light

describe('buzzer', () => {
  const alone = circuit([b1, z1], 'b1.0 z1.0', 'z1.1 b1.1')

  it('is loud on one battery, with about 20 mA', () => {
    const sim = simulate(alone)
    expect(sim).toMatchObject({ status: 'closed', parts: { z1: { over: false, reversed: false } } })
    expect(sim.parts.z1.light).toBeGreaterThan(0.95)
    expect(sim.parts.z1.light).toBeLessThan(1.05)
    expect(sim.parts.z1.current).toBeCloseTo(0.02, 3)
  })

  it('stays silent the wrong way round, and nothing breaks', () => {
    expect(simulate(flipPart(alone, 'z1'))).toMatchObject({ status: 'blocked', parts: { z1: { light: 0, over: false, reversed: true } } })
  })

  it('gets quieter with a resistor and louder with a second battery', () => {
    const levels = [10, 100, 220, 470, 1000].map(through)
    expect(levels).toEqual(levels.toSorted((a, b) => b - a))
    expect(levels.at(-1)).toBeGreaterThan(0.05)
    const two = simulate(circuit([b1, b2, z1], 'b1.0 z1.0', 'z1.1 b2.1', 'b1.1 b2.0'))
    expect(two.parts.z1).toMatchObject({ over: false })
    expect(two.parts.z1.light).toBeGreaterThan(2)
  })

  it('burns only with far too many batteries', () => {
    const stack = Array.from({ length: 6 }, (_, i) => part(`b${i + 1}`, 'battery'))
    const links = stack.slice(1).map((b, i) => `b${i + 1}.1 ${b.id}.0`)
    expect(simulate(circuit([...stack, z1], 'b1.0 z1.0', ...links, 'z1.1 b6.1'))).toMatchObject({ status: 'overload', parts: { z1: { over: true, light: 0 } } })
  })

  it('starves a lamp in the same path, but not one next to it', () => {
    const row = simulate(circuit([b1, l1, z1], 'b1.0 l1.0', 'l1.1 z1.0', 'z1.1 b1.1')).parts
    expect(row.l1.light).toBeLessThan(0.01)
    expect(row.z1.light).toBeGreaterThan(0.8)
    const side = simulate(circuit([b1, l1, z1], 'b1.0 l1.0', 'l1.1 b1.1', 'b1.0 z1.0', 'z1.1 b1.1')).parts
    expect(side.l1.light).toBeGreaterThan(0.9)
    expect(side.z1.light).toBeGreaterThan(0.9)
  })

  it('throws no light on the bench', () => {
    expect(simulate(alone).parts.z1.halo).toBe(0)
    const engine = new Engine(circuit([b1, z1, part('c1', 'capacitor')], 'b1.0 z1.0', 'z1.1 b1.1', 'b1.0 c1.0', 'c1.1 b1.1'))
    engine.run(1)
    expect(engine.sim.parts.z1).toMatchObject({ halo: 0 })
    expect(engine.sim.parts.z1.light).toBeGreaterThan(0.9)
  })

  it('beeps in pulses when a relay keeps interrupting it', () => {
    const relay = part('k1', 'relay')
    const c = circuit(
      [b1, relay, part('r1', 'resistor', { ohms: 22 }), part('c1', 'capacitor', { uf: 4700 }), z1],
      'b1.0 k1.2', 'k1.3 r1.0', 'r1.1 k1.0', 'k1.1 b1.1', 'k1.0 c1.0', 'c1.1 k1.1', 'k1.4 z1.0', 'z1.1 b1.1',
    )
    const engine = new Engine(c)
    engine.run(4)
    expect(engine.sim.status).toBe('beeping')
    expect(engine.pulse).toMatchObject({ id: 'z1' })
    expect(engine.rate).toBeGreaterThan(0.3)
  })

  it('says that it beeps, even when a lamp blinks along', () => {
    const c = circuit(
      [b1, part('r1', 'resistor', { ohms: 1000 }), part('r2', 'resistor', { ohms: 1000 }), l1, z1, part('c1', 'capacitor', { uf: 470 }), part('c2', 'capacitor', { uf: 470 }), part('t1', 'transistor'), part('t2', 'transistor')],
      'b1.0 r1.0', 'b1.0 r2.0', 'b1.0 l1.0', 'b1.0 z1.0', 'r1.1 t1.1', 'l1.1 t1.0', 'r2.1 t2.1', 'z1.1 t2.0', 't1.0 c1.0', 'c1.1 t2.1', 't2.0 c2.0', 'c2.1 t1.1', 't1.2 b1.1', 't2.2 b1.1',
    )
    const engine = new Engine(c)
    engine.run(3)
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) {
      engine.run(0.05)
      seen.add(engine.sim.status)
    }
    expect([...seen]).toEqual(['beeping'])
  })

  it('cannot be measured as a resistance', () => {
    const c = circuit([z1, part('m1', 'meter', { mode: 'Ω' })], 'z1.0 m1.0', 'z1.1 m1.1')
    expect(readingOf(c.parts[1], simulate(c).parts.m1)).toBe('OL Ω')
  })

  it('sounds the same on every kind of board', () => {
    const parts = [b1, z1]
    const onBoard = board(parts, ['+1 -1', 'c5 c8'], '+5 a5', '-8 a8')
    const onPcb = pcb([13, 6], parts, ['4 0', '4 4'], '4,0 4,4', '8,0 8,4')
    for (const c of [onBoard, onPcb]) {
      const drawn = schematicOf(c)
      expect(schematicSim(drawn, simulate(c)).parts.z1.light).toBeCloseTo(simulate(alone).parts.z1.light, 2)
    }
  })

  it('can be added everywhere and survives saving', () => {
    const table = { ...EMPTY, parts: [newPart(EMPTY, 'buzzer')] }
    for (const c of [table, addToBoard(EMPTY_BOARD, 'buzzer'), addToPcb(EMPTY_PCB, 'buzzer')]) {
      expect(c.parts).toMatchObject([{ id: 'z1', type: 'buzzer' }])
      expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
    }
  })
})
