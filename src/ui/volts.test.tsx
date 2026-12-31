import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { schematicOf, schematicSim } from '../circuit/board'
import { Engine } from '../circuit/engine'
import { hole, HOLE, pinNode, stripOf } from '../circuit/holes'
import { simulate } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'
import { board, part, pcb, wires } from '../levels/levels'
import { BoardLayers } from './BoardView'
import { CircuitLayers } from './CircuitView'
import { PcbLayers } from './PcbView'
import { RAMP, rampAt, topOf, VoltView } from './volts'

vi.stubGlobal('matchMedia', () => ({ matches: true }))

const battery = part('b1', 'battery', -120, 0, 90)
const switched = (closed: boolean): Circuit => ({
  parts: [battery, part('s1', 'switch', 0, -120, 0, { closed }), part('l1', 'lamp', 120, 0, 90)], wires: wires('b1.0 l1.0', 'l1.1 s1.0', 's1.1 b1.1'),
})
const volts = (c: Circuit) => simulate(c).volts!()

describe('the voltage of wires', () => {
  it('is that of the battery on one side of a lamp, and nothing on the other', () => {
    const { 'l1.0': plus, 'l1.1': minus, 'b1.1': end } = volts(switched(true))
    expect(plus).toBeGreaterThan(4.4)
    expect(plus).toBeLessThan(4.5)
    expect(minus).toBeCloseTo(0, 2)
    expect(end).toBe(0)
  })

  it('reaches through the lamp up to an open switch', () => {
    const open = volts(switched(false))
    expect(open['l1.0']).toBeCloseTo(4.5, 3)
    // Nothing pushes a current through a lamp with the same voltage on both sides.
    expect(open['l1.1']).toBeCloseTo(open['l1.0'], 3)
    expect(open['s1.1']).toBeCloseTo(0, 6)
  })

  it('adds up over batteries, and has a scale for that', () => {
    const two: Circuit = { parts: [battery, part('b2', 'battery', 0, 0, 90), part('l1', 'lamp', 120, 0, 90)], wires: wires('b1.0 l1.0', 'l1.1 b2.1', 'b1.1 b2.0') }
    const { 'b1.0': top, 'b2.0': middle, 'b2.1': bottom } = volts(two)
    expect([top, middle, bottom].map((v) => Math.round(v * 2) / 2)).toEqual([9, 4.5, 0])
    expect(topOf(volts(two))).toBe(9)
    expect(topOf(volts(switched(true)))).toBe(4.5)
    expect(topOf({})).toBe(4.5)
  })

  it('is unknown where no battery reaches', () => {
    const alone: Circuit = { parts: [battery, part('l1', 'lamp', 120, 0, 90), part('r1', 'resistor', 120, 120)], wires: wires('l1.0 r1.0') }
    expect(Object.keys(volts(alone)).sort()).toEqual(['b1.0', 'b1.1'])
  })

  it('stays with a charged capacitor when the battery is gone', () => {
    const charged = (closed: boolean): Circuit => ({
      parts: [battery, part('s1', 'switch', 0, -120, 0, { closed }), part('c1', 'capacitor', 0, 0, 90, { uf: 10000 }), part('r1', 'resistor', 120, 0, 90, { ohms: 10000 })],
      wires: wires('b1.0 s1.0', 's1.1 c1.0', 'c1.1 b1.1', 'c1.0 r1.0', 'r1.1 c1.1'),
    })
    const engine = new Engine(charged(true))
    engine.run(1)
    expect(engine.sim.volts!()['c1.0']).toBeCloseTo(4.5, 1)
    const cut = charged(false)
    engine.load({ ...cut, wires: cut.wires.filter((w) => w.id !== 'w3') })
    engine.run(1)
    expect(engine.sim.volts!()['c1.0']).toBeCloseTo(4.5, 0)
    expect(engine.sim.volts!()['c1.1']).toBeCloseTo(0, 6)
  })

  it('changes softly, so that nothing flickers', () => {
    const timer = (uf: number): Circuit => ({
      parts: [battery, part('u1', 'timer', 0, 0), part('r1', 'resistor', 120, 0, 90, { ohms: 1000 }), part('c1', 'capacitor', 180, 0, 90, { uf })],
      wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.2 r1.1', 'u1.5 r1.0', 'u1.1 u1.5', 'r1.0 c1.0', 'c1.1 b1.1'),
    })
    const seen = (uf: number) => {
      const engine = new Engine(timer(uf))
      engine.run(2)
      engine.sim.volts!()
      return Array.from({ length: 60 }, () => (engine.run(1 / 32), engine.sim.volts!()['u1.2']))
    }
    const steps = (list: number[]) => list.slice(1).map((v, i) => Math.abs(v - list[i]))
    // 500 times per second, and then once per second.
    expect(Math.max(...steps(seen(1).slice(20)))).toBeLessThan(1)
    const slow = seen(1000)
    expect(Math.max(...slow) - Math.min(...slow)).toBeGreaterThan(3)
  })

  it('has names for holes, pads and the legs of a schematic', () => {
    const parts = switched(true).parts
    const onBoard = board(parts, ['+1 -1', 'c4 c7', 'd7 d10'], '+4 a4', '-10 a10')
    const plugged = volts(onBoard)
    expect(plugged[`${HOLE}${stripOf(hole('a4'))}`]).toBeCloseTo(4.5, 1)
    expect(plugged[`${HOLE}${stripOf(hole('a10'))}`]).toBeCloseTo(0, 1)
    const drawn = schematicOf(onBoard)
    expect(schematicSim(drawn, simulate(onBoard)).volts!()['l1.0']).toBeCloseTo(4.5, 1)
    const copper = pcb([13, 6], [battery, part('l1', 'lamp', 120, 0, 90)], ['4 0', '4 4'], '4,0 4,1 1,1 1,4 4,4', '8,0 8,1 11,1 11,4 8,4')
    expect(volts(copper)[pinNode(copper.parts[1], 0)]).toBeCloseTo(4.5, 1)
  })
})

describe('the colors', () => {
  it('get lighter from − to +', () => {
    const light = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
    const all = RAMP.map(light)
    expect(all).toEqual([...all].sort((a, b) => a - b))
    expect([rampAt(-1), rampAt(0), rampAt(1), rampAt(2)]).toEqual([RAMP[0], RAMP[0], RAMP.at(-1)!, RAMP.at(-1)!].map((c) => `rgb(${c.join(' ')})`))
  })

  it('show on all three benches, and only when they are asked for', () => {
    const loop = switched(true)
    const onBoard = board(loop.parts, ['+1 -1', 'c4 c7', 'd7 d10'], '+4 a4', '-10 a10')
    const copper = pcb([13, 6], [battery, part('l1', 'lamp', 120, 0, 90)], ['4 0', '4 4'], '4,0 4,1 1,1 1,4 4,4', '8,0 8,1 11,1 11,4 8,4')
    const benches = [
      <CircuitLayers circuit={loop} sim={simulate(loop)} routes={{ paths: { w1: [{ x: 0, y: 0 }, { x: 9, y: 0 }] }, junctions: [] }} view="picture" />,
      <BoardLayers circuit={onBoard} sim={simulate(onBoard)} xray />,
      <PcbLayers circuit={copper} sim={simulate(copper)} side={0} check={null} />,
    ]
    for (const bench of benches) {
      expect(renderToString(bench)).not.toContain('by-volts')
      const html = renderToString(<VoltView value>{bench}</VoltView>)
      expect(html).toContain('by-volts')
      expect(html).toMatch(/--cable:rgb\(255 2\d\d \d+\)/)
    }
  })
})
