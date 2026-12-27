import { describe, expect, it } from 'vitest'
import { wires } from '../levels/levels'
import { isOn } from './beat'
import { Engine } from './engine'
import { partSim } from './simulate'
import { solve, type Memory } from './solver'
import type { Circuit, Part, PartType } from './types'

const part = (id: string, type: PartType, more: Partial<Part> = {}): Part => ({ id, type, x: 0, y: 0, rot: 0, ...more })

/** The chip charges the capacitor through r1 and pushes a speaker. */
const organ = (ohms: number, uf: number, extra: Part[] = [], ...more: string[]): Circuit => ({
  parts: [part('b1', 'battery'), part('u1', 'timer'), part('r1', 'resistor', { ohms }), part('c1', 'capacitor', { uf }), part('a1', 'speaker'), ...extra],
  wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.2 r1.0', 'r1.1 u1.5', 'u1.5 u1.1', 'u1.1 c1.0', 'c1.1 b1.1', 'u1.2 a1.0', 'a1.1 b1.1', ...more),
})

const after = (c: Circuit, seconds: number) => {
  const engine = new Engine(c)
  engine.run(seconds)
  return engine
}

/** Follows every single move of the chips in tiny steps, and counts. */
function count(c: Circuit, timer: string, dt: number, steps = 3000): number {
  const memory: Memory = { dt, charge: {}, pulled: {}, junction: {} }
  const starts: number[] = []
  for (let n = 0; n < steps; n++) {
    const { parts, junction } = solve(c, memory)
    memory.junction = junction
    for (const p of c.parts) {
      if (p.type === 'capacitor') memory.charge[p.id] = parts[p.id].volts
      if (p.type !== 'timer') continue
      const on = isOn(parts[p.id].levels!.map((v) => v / parts[p.id].volts), memory.pulled[p.id] ?? false)
      if (on && !memory.pulled[p.id] && p.id === timer) starts.push(n * dt)
      memory.pulled[p.id] = on
    }
  }
  return (starts.length - 2) / (starts.at(-1)! - starts[1])
}

describe('speaker', () => {
  it('sounds as fast as one gets by counting every single move', () => {
    const cases: [string, Circuit, number][] = [
      ['1 kΩ, 1 µF', organ(1000, 1), 5e-6],
      ['10 kΩ, 1 µF', organ(10000, 1), 5e-5],
      ['100 Ω, 100 µF', organ(100, 100), 5e-5],
      ['behind a resistor', organ(2200, 1, [part('r2', 'resistor', { ohms: 10000 })], 'u1.4 r2.0', 'r2.1 b1.0'), 1e-5],
      ['a diode for the way back', organ(4700, 1, [part('g1', 'diode')], 'u1.5 g1.0', 'g1.1 u1.2'), 1e-5],
      ['next to a large capacitor', organ(1000, 1, [part('c2', 'capacitor', { uf: 2200 })], 'c2.0 b1.0', 'c2.1 b1.1'), 5e-6],
    ]
    for (const [name, c, dt] of cases) {
      const { rate, sim } = after(c, 0.5)
      expect(sim.status, name).toBe('sounding')
      // A diode bends the curve, which the shortcut takes for even.
      expect(rate! / count(c, 'u1', dt), name).toBeCloseTo(1, name.includes('diode') ? 0.9 : 1.6)
      expect(partSim(sim, 'a1').tone, name).toBe(rate)
    }
  })

  it('clicks while the chip is slow, and a steady current is silent', () => {
    const slow = after(organ(1000, 1000), 6)
    expect(slow.sim.status).toBe('clicking')
    expect(slow.rate).toBeCloseTo(0.72 * 0.68, 1)
    expect(after(organ(1000, 470), 6).rate! / slow.rate!).toBeCloseTo(1000 / 470, 0)
    const steady: Circuit = { parts: [part('b1', 'battery'), part('a1', 'speaker')], wires: wires('b1.0 a1.0', 'a1.1 b1.1') }
    expect(partSim(after(steady, 0.01).sim, 'a1').light).toBeGreaterThan(0.5)
    const { status, parts } = after(steady, 1).sim
    expect(status).toBe('closed')
    expect(parts.a1).toMatchObject({ tone: 0, over: false })
    expect(parts.a1.light).toBeLessThan(0.001)
  })

  it('changes its tone at once, and stops when the chip stops', () => {
    const engine = after(organ(1000, 1), 0.5)
    const high = engine.rate!
    engine.load(organ(2200, 1))
    engine.run(0.1)
    expect(engine.rate! / high).toBeCloseTo(1 / 2.2, 1)
    engine.load(organ(2200, 1, [], 'u1.3 u1.0'))
    engine.run(0.3)
    expect(engine.sim.status).toBe('closed')
    expect(engine.rate).toBeNull()
    engine.load(organ(1000, 2200))
    engine.run(0.3)
    expect(partSim(engine.sim, 'a1').tone).toBe(0)
  })

  it('gets quieter behind a resistor, and nobody hears a tone that is too high', () => {
    const loud = partSim(after(organ(1000, 1), 0.5).sim, 'a1').light
    const c = organ(1000, 1, [part('r2', 'resistor', { ohms: 220 })])
    const quiet = after({ ...c, wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.2 r1.0', 'r1.1 u1.5', 'u1.5 u1.1', 'u1.1 c1.0', 'c1.1 b1.1', 'u1.2 r2.0', 'r2.1 a1.0', 'a1.1 b1.1') }, 0.5)
    expect(partSim(quiet.sim, 'a1').light).toBeLessThan(0.5 * loud)
    const whistle = partSim(after(organ(10, 1), 0.5).sim, 'a1')
    expect(whistle.tone).toBeGreaterThan(16_000)
    expect(whistle.light).toBe(0)
  })

  it('shows an LED at the fast chip as half bright, not as blinking', () => {
    const lit = (uf: number) => after(organ(1000, uf, [part('r2', 'resistor', { ohms: 220 }), part('d1', 'led')], 'u1.2 r2.0', 'r2.1 d1.0', 'd1.1 b1.1'), 2).samples.slice(-40).map((s) => s.light[1])
    const steady = lit(1)
    expect(Math.max(...steady) - Math.min(...steady)).toBeLessThan(0.15)
    expect(steady.at(-1)).toBeGreaterThan(0.1)
  })
})
