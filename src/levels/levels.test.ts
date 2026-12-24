import { describe, expect, it } from 'vitest'
import { flipPart, removeWire, rotatePart, toggleSwitch, updatePart } from '../circuit/edit'
import { tooClose } from '../circuit/geometry'
import type { Circuit, Part, PartType } from '../circuit/types'
import { evaluate } from './evaluate'
import { chapters, levels, outcome, stockLeft, wires, type BuildLevel, type PredictLevel } from './levels'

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
/** The circuit with further parts and wires. */
const more = (c: Circuit, parts: Part[], ...list: string[]): Circuit => ({
  parts: [...c.parts, ...parts],
  wires: [...c.wires, ...wires(...list).map((w) => ({ ...w, id: `x${w.id}` }))],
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
  afterglow: (l) => [
    ...[4700, 10000].map((uf) => more(l.start, [extra('c1', 'capacitor', { uf })], 's1.1 c1.0', 'c1.1 b1.1')),
    // Right across the LED it holds less charge, but still enough.
    more(l.start, [extra('c1', 'capacitor', { uf: 10000 })], 'd1.0 c1.0', 'c1.1 d1.1'),
  ],
  longer: (l) => [4700, 10000].map((uf) => ({ ...l.start, parts: l.start.parts.map((p) => (p.type === 'capacitor' ? { ...p, uf } : p)) })),
  'camera-flash': (l) => [
    more(l.start, [s1, s2], 'b1.0 s1.0', 's1.1 c1.0', 'c1.0 s2.0', 's2.1 l1.0'),
    more(l.start, [s1, s2], 'b1.0 s2.0', 's2.1 c1.0', 'c1.0 s1.0', 's1.1 l1.0'),
  ],
  inverse: (l) => [more(l.start, [], 'b1.0 k1.2', 'k1.3 l1.0')],
  changeover: (l) => [
    more(l.start, [], 'b1.0 k1.2', 'k1.3 l1.0', 'k1.4 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
    more(l.start, [], 'b1.0 k1.2', 'k1.4 l1.0', 'k1.3 l2.0', 'l1.1 b1.1', 'l2.1 b1.1'),
    // The lever may just as well sit on the return path.
    more(l.start, [], 'b1.1 k1.2', 'k1.4 l1.0', 'k1.3 l2.0', 'l1.1 b1.0', 'l2.1 b1.0'),
  ],
  blinker: (l) => [4700, 10000].map((uf) => more(l.start, [extra('c1', 'capacitor', { uf })], 'k1.1 c1.0', 'c1.1 k1.0')),
  crossing: (l) => [
    more(l.start, [], 'k1.3 l1.0', 'l1.1 b1.1', 'k1.4 l2.0', 'l2.1 b1.1'),
    more(l.start, [], 'k1.4 l1.0', 'l1.1 b1.1', 'k1.3 l2.0', 'l2.1 b1.1'),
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
    const answer = (id: string) => outcome(levels.find((l) => l.id === id) as PredictLevel)
    expect(answer('what-if-cut')).toBe('dark')
    expect(answer('what-if-unscrew')).toBe('dark')
    expect(answer('what-if-full')).toBe('flash')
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

  it('explains lights that change with time', () => {
    const glow = build('afterglow')
    const wired = solutions.afterglow(glow)[0]
    expect(run(glow, glow.start).failure).toEqual({ row: 1, reason: 'tooShort' })
    expect(run(glow, flipPart(wired, 'c1')).failure).toEqual({ row: 0, reason: 'polarity' })
    expect(run(glow, more(wired, [], 's1.0 s1.1')).failure).toEqual({ row: 1, reason: 'staysOn' })
    expect(run(build('longer'), build('longer').start).failure).toEqual({ row: 1, reason: 'tooShort' })

    const blinker = build('blinker')
    expect(run(blinker, blinker.start).failure).toEqual({ row: 0, reason: 'tooFast' })
    const slow = solutions.blinker(blinker)[0]
    expect(run(blinker, updatePart(slow, 'c1', (p) => ({ ...p, uf: 470 }))).failure).toEqual({ row: 0, reason: 'tooFast' })
    expect(run(blinker, updatePart(slow, 'r1', (p) => ({ ...p, ohms: 220 }))).failure).toEqual({ row: 0, reason: 'noBlink' })
  })

  it('wants the camera flash to work more than once', () => {
    // In one loop the capacitor fills through the lamp: it flashes, but never empties again.
    const flash = build('camera-flash')
    const parts = [...flash.start.parts, s1, s2]
    const report = run(flash, { parts, wires: wires('b1.0 s2.0', 's2.1 c1.0', 'c1.1 l1.0', 'l1.1 b1.1') })
    expect(report.failure).toEqual({ row: 3, reason: 'gap' })
  })

  it('wants the railway lights to take turns', () => {
    const crossing = build('crossing')
    const together = more(crossing.start, [], 'k1.4 l1.0', 'l1.1 b1.1', 'k1.4 l2.0', 'l2.1 b1.1')
    expect(run(crossing, together).failure).toEqual({ row: 0, reason: 'together' })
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
