import { describe, expect, it } from 'vitest'
import { flipPart, removeWire, rotatePart, toggleBulb, toggleSwitch } from '../circuit/edit'
import { tooClose } from '../circuit/geometry'
import { partSim, simulate } from '../circuit/simulate'
import type { Circuit, Part, PartType } from '../circuit/types'
import { evaluate, lightName } from './evaluate'
import { chapters, levels, stockLeft, wires, type BuildLevel, type PredictLevel } from './levels'

const build = (id: string) => {
  const level = levels.find((l) => l.id === id)
  if (level?.kind !== 'build') throw new Error(`no build level ${id}`)
  return level
}
const extra = (id: string, type: PartType, more: Partial<Part> = {}): Part => ({ id, type, x: 0, y: 200, rot: 0, ...more })
const make = (level: BuildLevel, parts: Part[], ...list: string[]): Circuit => ({
  parts: [...level.start.parts, ...parts],
  wires: wires(...list),
})
const run = (level: BuildLevel, c: Circuit) => evaluate(c, level.rows)
const s1 = extra('s1', 'switch', { closed: false })
const s2 = extra('s2', 'switch', { closed: true })

/** At least one working design per level, plus different designs that must be accepted too. */
const solutions: Record<string, (l: BuildLevel) => Circuit[]> = {
  'first-light': (l) => [make(l, [], 'b1.0 l1.0', 'l1.1 b1.1'), make(l, [], 'b1.0 l1.1', 'l1.0 b1.1')],
  'full-loop': (l) => [make(l, [], 'b1.0 l1.0', 'l1.1 b1.1')],
  'short-circuit': (l) => [removeWire(l.start, 'w3')],
  switch: (l) => [
    make(l, [s1], 'b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
    make(l, [s1], 'b1.0 l1.0', 'l1.1 s1.0', 's1.1 b1.1'),
  ],
  bypass: (l) => [removeWire(l.start, 'w4')],
  both: (l) => [
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 s2.0', 's2.1 l1.0', 'l1.1 b1.1'),
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 l1.0', 'l1.1 s2.0', 's2.1 b1.1'),
  ],
  either: (l) => [make(l, [s1, s2], 'b1.0 s1.0', 'b1.0 s2.0', 's1.1 l1.0', 's2.1 l1.0', 'l1.1 b1.1')],
  parallel: (l) => [
    make(l, [], 'b1.0 l1.0', 'l1.1 b1.1', 'b1.0 l2.0', 'l2.1 b1.1'),
    make(l, [], 'b1.0 l1.0', 'l1.0 l2.1', 'l2.0 l1.1', 'l1.1 b1.1'),
  ],
  'own-switch': (l) => [
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 l1.0', 'b1.0 s2.0', 's2.1 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 l2.0', 'b1.0 s2.0', 's2.1 l1.0', 'l1.1 b1.1', 'l2.1 b1.1'),
  ],
  'main-switch': (l) => [
    make(l, [s1, s2], 'b1.0 s1.0', 's1.1 l1.0', 's1.1 s2.0', 's2.1 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
    make(l, [s1, s2], 'b1.0 s2.0', 's2.1 l2.0', 's2.1 s1.0', 's1.1 l1.0', 'l1.1 b1.1', 'l2.1 b1.1'),
  ],
  dimmer: (l) => [10, 22, 47].map((ohms) => make(l, [extra('r1', 'resistor', { ohms })], 'b1.0 r1.0', 'r1.1 l1.0', 'l1.1 b1.1')),
  'one-way': (l) => [flipPart(l.start, 'd1'), flipPart(l.start, 'b1')],
  'save-led': (l) => [100, 220, 470].map((ohms) => make(l, [extra('r1', 'resistor', { ohms })], 'b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1')),
  'night-light': (l) => [
    make(l, [s1, extra('r1', 'resistor', { ohms: 22 })], 'b1.0 r1.0', 'r1.1 l1.0', 's1.0 r1.0', 's1.1 r1.1', 'l1.1 b1.1'),
  ],
}

describe('levels', () => {
  it('are unique, tidy and within their stock', () => {
    expect(new Set(levels.map((l) => l.id)).size).toBe(levels.length)
    expect(chapters.every((c) => c.levels.length === 4)).toBe(true)
    for (const l of levels) {
      for (const p of l.start.parts) for (const q of l.start.parts) if (p !== q) expect(tooClose(p, q), l.id).toBe(false)
      for (const lang of ['hu', 'en'] as const) {
        expect(l.task[lang].length, `${l.id} ${lang}`).toBeLessThanOrEqual(42)
        expect(l.title[lang].length, `${l.id} ${lang}`).toBeLessThanOrEqual(20)
      }
      if (l.kind === 'build') for (const p of l.start.parts) expect(stockLeft(l, l.start, p.type), l.id).toBeGreaterThanOrEqual(0)
    }
  })

  for (const level of levels.filter((l) => l.kind === 'build')) {
    it(`${level.id}: starts unsolved and accepts every working design`, () => {
      expect(run(level, level.start).passed).toBe(false)
      const designs = solutions[level.id](level)
      expect(designs.length).toBeGreaterThan(0)
      for (const design of designs) {
        expect(run(level, design)).toMatchObject({ passed: true, failure: null, safe: 'pass' })
        for (const p of design.parts) expect(stockLeft(level, design, p.type)).toBeGreaterThanOrEqual(0)
        // The result does not depend on how the learner left the switches.
        for (const s of design.parts.filter((p) => p.type === 'switch')) expect(run(level, toggleSwitch(design, s.id)).passed).toBe(true)
      }
    })
  }

  it('rotating the LED moves its wires along and changes nothing, turning it around does', () => {
    const level = build('one-way')
    const rotated = rotatePart(rotatePart(level.start, 'd1'), 'd1')
    expect(run(level, rotated).failure).toEqual({ row: 0, reason: 'reversed' })
    expect(run(level, flipPart(rotated, 'd1')).passed).toBe(true)
  })

  it('predictions follow the simulator', () => {
    const outcome = (id: string) => {
      const l = levels.find((x) => x.id === id) as PredictLevel
      const before = simulate(l.start)
      const after = simulate(l.event.kind === 'cut' ? removeWire(l.start, l.event.wire) : toggleBulb(l.start, l.event.lamp))
      return [lightName(partSim(before, l.watch).light), lightName(partSim(after, l.watch).light)]
    }
    expect(outcome('what-if-cut')).toEqual(['bright', 'dark'])
    expect(outcome('what-if-unscrew')).toEqual(['dim', 'dark'])
  })
})

describe('evaluator feedback', () => {
  it('names the reason a design fails', () => {
    const sw = build('switch')
    expect(run(sw, sw.start).failure).toEqual({ row: 0, reason: 'missing' })
    expect(run(sw, make(sw, [s1], 'b1.0 s1.0', 's1.1 l1.0')).failure).toEqual({ row: 1, reason: 'gap' })
    const bypass = build('bypass')
    expect(run(bypass, bypass.start).failure).toEqual({ row: 0, reason: 'bypass' })
    expect(run(build('short-circuit'), build('short-circuit').start).failure).toEqual({ row: 0, reason: 'short' })
    expect(run(build('one-way'), build('one-way').start).failure).toEqual({ row: 0, reason: 'reversed' })
    expect(run(build('save-led'), build('save-led').start).failure).toEqual({ row: 0, reason: 'overload' })
    const parallel = build('parallel')
    expect(run(parallel, make(parallel, [], 'b1.0 l1.0', 'l1.1 l2.0', 'l2.1 b1.1')).failure).toEqual({ row: 0, reason: 'tooDim' })
    const dimmer = build('dimmer')
    expect(run(dimmer, make(dimmer, [], 'b1.0 l1.0', 'l1.1 b1.1')).failure).toEqual({ row: 0, reason: 'tooBright' })
    expect(run(dimmer, make(dimmer, [extra('r1', 'resistor', { ohms: 220 })], 'b1.0 r1.0', 'r1.1 l1.0', 'l1.1 b1.1')).failure)
      .toEqual({ row: 0, reason: 'tooDim' })
  })

  it('rejects a switch that turns the lamp off by shorting the battery', () => {
    const sw = build('switch')
    const report = run(sw, make(sw, [s1], 'b1.0 l1.0', 'l1.1 b1.1', 's1.0 l1.0', 's1.1 l1.1'))
    expect(report.passed).toBe(false)
    expect(report.safe).toBe('fail')
  })

  it('reports a short even when all the lights are right', () => {
    // Open: lit. Closed: dark, but only because the battery is shorted.
    const c = make(build('switch'), [s1], 'b1.0 l1.0', 'l1.1 b1.1', 's1.0 l1.0', 's1.1 l1.1')
    const report = evaluate(c, [{ switches: [false], lamps: ['lit'] }, { switches: [true], lamps: ['dark'] }])
    expect(report.rows.every((r) => r.verdict === 'pass')).toBe(true)
    expect(report).toMatchObject({ passed: false, safe: 'fail', failure: { row: 1, reason: 'short' } })
  })
})
