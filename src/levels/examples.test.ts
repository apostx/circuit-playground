import { describe, expect, it } from 'vitest'
import { parseCircuit, setShine, tap } from '../circuit/edit'
import { Engine } from '../circuit/engine'
import type { Sim } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'
import { fromCode, toCode } from '../share'
import { examples } from './examples'

const find = (title: string) => examples.find((e) => e.title === title)!.circuit
/** What happens to a part over the next seconds: how bright or loud it is, and how often it starts. */
function watch(c: Circuit, seconds = 3): { sims: Sim[]; starts: (id: string) => number; peak: (id: string) => number } {
  const engine = new Engine(c)
  const sims = Array.from({ length: seconds * 50 }, () => {
    engine.run(0.02)
    return engine.sim
  })
  const light = (sim: Sim, id: string) => sim.parts[id]?.light ?? 0
  return {
    sims,
    starts: (id) => sims.slice(1).filter((s, i) => light(s, id) > 0.5 && light(sims[i], id) <= 0.5).length,
    peak: (id) => Math.max(...sims.slice(-50).map((s) => light(s, id))),
  }
}

describe.each(examples)('example $title', ({ title, circuit }) => {
  it('works without smoke, has short words, and survives a link', async () => {
    expect(title).toMatch(/^[A-Z][\w ,]{2,19}$/)
    expect(parseCircuit(JSON.parse(JSON.stringify(circuit)))).not.toBeNull()
    for (const { status, parts } of watch(circuit).sims) {
      expect(['short', 'overload', 'polarity', 'unknown', 'rattling'], title).not.toContain(status)
      expect(Object.values(parts).some((p) => p.over)).toBe(false)
    }
    const back = await fromCode(await toCode(circuit))
    expect(back).toEqual(parseCircuit(JSON.parse(JSON.stringify(circuit))))
  })
})

describe('examples do what their names promise', () => {
  it('Police lights take turns', () => {
    const { starts, sims } = watch(find('Police lights'))
    expect(starts('d1')).toBeGreaterThan(2)
    expect(starts('d2')).toBeGreaterThan(2)
    const red = sims.map((s) => s.parts.d1.light > s.parts.d2.light)
    expect(red.filter((on, i) => i > 0 && on !== red[i - 1]).length).toBeGreaterThan(6)
  })
  it('Sunny beeper beeps faster in more light', () => {
    const [dim, bright] = [0.6, 1].map((shine) => watch(setShine(find('Sunny beeper'), 'o1', shine)).starts('z1'))
    expect(dim).toBeGreaterThan(0)
    expect(bright).toBeGreaterThan(dim)
    expect(watch(setShine(find('Sunny beeper'), 'o1', 0)).starts('z1')).toBe(0)
  })
  it('Treasure alarm goes on after a shadow until the switch opens', () => {
    const c = find('Treasure alarm')
    const engine = new Engine(c)
    const after = (next: Circuit) => {
      engine.load(next)
      engine.run(0.5)
      return engine.sim.parts.z1.light
    }
    expect(after(c)).toBeLessThan(0.05)
    expect(after(setShine(c, 'o1', 0))).toBeGreaterThan(0.3)
    expect(after(c)).toBeGreaterThan(0.3)
    expect(after(tap(c, 's1')!)).toBeLessThan(0.05)
    expect(after(c)).toBeLessThan(0.05)
  })
  it('Sunny fan needs the sun', () => {
    const speed = (shine: number) => Math.abs(watch(setShine(find('Sunny fan'), 'o1', shine), 1).sims.at(-1)!.parts.e1.speed ?? 0)
    expect(speed(1)).toBeGreaterThan(0.5)
    expect(speed(0)).toBeLessThan(0.1)
  })
  it('the curves rise, level off and zigzag', () => {
    const volts = (c: Circuit) => {
      const engine = new Engine(c)
      engine.run(5.9)
      return (t: number) => engine.samples.find((s) => s.t >= t)!.read![0].volts
    }
    const c = find('Charging curve')
    const up = volts({ ...c, parts: c.parts.map((p) => (p.type === 'button' ? { ...p, closed: true } : p)) })
    expect(up(1) - up(0)).toBeGreaterThan(1)
    expect(up(5) - up(4)).toBeLessThan(0.2)
    expect(up(5)).toBeGreaterThan(3.5)
    const zigzag = volts(find('Zigzag curve'))
    const slopes = Array.from({ length: 58 }, (_, i) => Math.sign(zigzag((i + 1) / 10) - zigzag(i / 10)))
    expect(slopes.filter((s, i) => i > 0 && s !== slopes[i - 1]).length).toBeGreaterThan(4)
  })
  it('Mood light has three colors at different strengths', () => {
    const { peak } = watch(find('Mood light'), 1)
    for (const id of ['d1', 'd2', 'd3']) expect(peak(id), id).toBeGreaterThan(0.15)
  })
})
