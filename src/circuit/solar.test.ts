import { describe, expect, it } from 'vitest'
import { ownLevel } from '../levels/maker'
import { levels, part, wires } from '../levels/levels'
import { solutions } from '../levels/solutions'
import { taskOf } from '../levels/task'
import { addPart, parseCircuit, setSun, sunOf, tap } from './edit'
import { Engine } from './engine'
import { simulate } from './simulate'
import type { Circuit, Part, PartType } from './types'

/** One part on one or two solar cells. */
const lit = (type: PartType, extra: Partial<Part> = {}, cells: 'one' | 'side' | 'row' = 'one'): Circuit => {
  const parts = [part('y1', 'solar', -200, 0, 90, { shine: 1 }), part('x1', type, 200, 0, 90, extra)]
  if (cells === 'one') return { parts, wires: wires('y1.0 x1.0', 'x1.1 y1.1') }
  parts.push(part('y2', 'solar', 0, 0, 90, { shine: 1 }))
  return { parts, wires: cells === 'side' ? wires('y1.0 x1.0', 'x1.1 y1.1', 'y1.0 y2.0', 'y1.1 y2.1') : wires('y1.0 x1.0', 'x1.1 y2.1', 'y1.1 y2.0') }
}

describe('solar cells', () => {
  it('push more current in more light, and none in the dark', () => {
    const amps = [0, 0.25, 0.5, 1].map((sun) => simulate(setSun(lit('meter', { mode: 'A' }), sun)).parts.x1.current)
    expect(amps[0]).toBeCloseTo(0, 9)
    expect(amps[1]).toBeCloseTo(0.04, 3)
    expect(amps[2]).toBeCloseTo(0.08, 3)
    expect(amps[3]).toBeCloseTo(0.16, 3)
  })

  it('reach about 5 V even in weak light', () => {
    for (const sun of [0.25, 1]) expect(simulate(setSun(lit('meter', { mode: 'V' }), sun)).parts.x1.volts).toBeGreaterThan(4.7)
    expect(simulate(lit('meter', { mode: 'V' })).parts.x1.volts).toBeLessThan(5.5)
  })

  it('add their currents side by side, and their voltages in a row', () => {
    const light = (cells: 'one' | 'side' | 'row') => simulate(lit('lamp', {}, cells)).parts.x1.light
    expect(light('one')).toBeLessThan(0.3)
    expect(light('side')).toBeGreaterThan(3 * light('one'))
    expect(light('row')).toBeCloseTo(light('one'), 1)
    expect(simulate(lit('meter', { mode: 'V' }, 'row')).parts.x1.volts).toBeGreaterThan(10)
  })

  it('turn a motor either way', () => {
    const c = lit('motor')
    expect(simulate(c).parts.x1.speed).toBeGreaterThan(0.6)
    expect(simulate({ ...c, wires: wires('y1.0 x1.1', 'x1.0 y1.1') }).parts.x1.speed).toBeLessThan(-0.6)
  })

  it('say what is wrong', () => {
    expect(simulate(lit('motor')).status).toBe('closed')
    expect(simulate(setSun(lit('motor'), 0)).status).toBe('night')
    expect(simulate({ ...lit('motor'), wires: [] }).status).toBe('open')
    expect(simulate(lit('led')).status).toBe('overload')
    // Nothing gets hot when a solar cell is shorted.
    expect(simulate({ parts: [part('y1', 'solar', 0, 0, 0, { shine: 1 })], wires: wires('y1.0 y1.1') }).status).toBe('closed')
  })

  it('let a capacitor run empty at night, unless there is a diode', () => {
    const left = (joints: string[]) => {
      const c: Circuit = { parts: [part('y1', 'solar', -200, 0, 90, { shine: 1 }), part('g1', 'diode', 0, -100), part('c1', 'capacitor', 200, 0, 90, { uf: 4700 })], wires: wires(...joints) }
      const engine = new Engine(c)
      engine.run(3)
      const full = engine.sim.parts.c1.volts
      expect(full).toBeGreaterThan(4)
      engine.load(setSun(c, 0))
      engine.run(4)
      return engine.sim.parts.c1.volts / full
    }
    expect(left(['y1.0 c1.0', 'c1.1 y1.1'])).toBeLessThan(0.1)
    expect(left(['y1.0 g1.0', 'g1.1 c1.0', 'c1.1 y1.1'])).toBeGreaterThan(0.85)
  })

  it('all get the same sun', () => {
    const c = lit('lamp', {}, 'side')
    const night = tap(c, 'y2')!
    expect(night.parts.filter((p) => p.type === 'solar').map((p) => p.shine)).toEqual([0, 0])
    const more = addPart(night, 'solar', 0, 200)
    expect(more.parts.filter((p) => p.type === 'solar').map((p) => p.shine)).toEqual([0, 0, 0])
    expect(sunOf(tap(more, 'y1')!)).toBe(1)
    expect(sunOf({ parts: [], wires: [] })).toBeUndefined()
  })

  it('are saved with their light', () => {
    expect(parseCircuit(JSON.parse(JSON.stringify(setSun(lit('lamp'), 0.4))))).toEqual(setSun(lit('lamp'), 0.4))
    expect(parseCircuit({ parts: [{ id: 'y1', type: 'solar', x: 0, y: 0, rot: 0, shine: 3 }], wires: [] })).toBeNull()
  })

  it('go to boards and into tasks for a friend', () => {
    const garden = solutions['garden-light'](levels.find((l) => l.id === 'garden-light')!)[0]
    for (const kind of ['plug', 'pcb'] as const) expect(ownLevel(garden, kind)!.designs![0].parts.some((p) => p.type === 'solar')).toBe(true)
    const task = taskOf(garden)
    expect('level' in task && task.level.rows).toEqual([{ sun: 1, leds: ['dark'] }, { sun: 0, leds: ['lit'] }])
  })
})
