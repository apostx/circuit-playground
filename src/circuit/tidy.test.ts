import { expect, it } from 'vitest'
import { examples } from '../levels/examples'
import { levels, part, wires } from '../levels/levels'
import { sameCircuit } from '../levels/match'
import { solutions } from '../levels/solutions'
import { parseCircuit } from './edit'
import { tooClose } from './geometry'
import { clutter, tidy } from './tidy'
import { PART_TYPES, type Circuit, type Part, type Wire } from './types'

const solved = (id: string) => solutions[id](levels.find((l) => l.id === id)!)[0]
const table = [...examples.map((e) => e.circuit).filter((c) => !c.board && !c.pcb), ...['siren', 'kettle', 'code-lock', 'three-notes', 'crossing', 'bike-alarm'].map(solved)]

it('keeps the circuit, and makes the drawing easier to read', () => {
  for (const c of table) {
    const next = tidy(c)
    expect(sameCircuit(next, c)).toBe(true)
    expect(clutter(next)).toBeLessThanOrEqual(clutter(c))
    expect(parseCircuit(JSON.parse(JSON.stringify(next)))).not.toBeNull()
    for (const p of next.parts) for (const q of next.parts) if (p !== q && next !== c) expect(tooClose(p, q)).toBe(false)
  }
  expect(clutter(tidy(solved('kettle')))).toBeLessThan(0.6 * clutter(solved('kettle')))
})

it('leaves a tidy circuit alone, also its own work', () => {
  const loop: Circuit = { parts: [part('b1', 'battery', -120, 0, 90), part('l1', 'lamp', 60, 0, 90)], wires: wires('b1.0 l1.0', 'l1.1 b1.1') }
  for (const c of [loop, ...table]) {
    const done = tidy(c)
    expect(tidy(done)).toBe(done)
  }
  expect(tidy({ parts: [], wires: [] }).parts).toEqual([])
})

it('does not tell where a broken wire is, and keeps tilt switches as they lie', () => {
  const kettle = solved('kettle')
  const broken: Circuit = { ...kettle, wires: kettle.wires.map((w, i) => (i === 3 ? { ...w, fault: true } : w)) }
  expect(tidy(broken).wires).toEqual(broken.wires)
  const alarm = solved('bike-alarm')
  expect(tidy(alarm).parts.find((p) => p.type === 'tilt')!.rot).toBe(alarm.parts.find((p) => p.type === 'tilt')!.rot)
})

it('is quick enough for the largest table', () => {
  let s = 7
  const roll = (n: number) => (s = (s * 48271) % 2147483647) % n
  const types = PART_TYPES.filter((t) => t !== 'battery')
  const parts = Array.from({ length: 24 }, (_, i): Part => ({ ...part(`p${i}`, i === 0 ? 'battery' : types[roll(types.length)], (i % 6) * 240 - 600, Math.floor(i / 6) * 240 - 360), lean: 0, shine: 1, heat: 0, knob: 0.5, ohms: 100, uf: 100 }))
  const list: Wire[] = Array.from({ length: 34 }, (_, i) => ({ id: `w${i}`, a: { part: `p${roll(24)}`, pin: roll(2) }, b: { part: `p${roll(24)}`, pin: roll(2) }, color: 0 }))
  const messy: Circuit = { parts, wires: list.filter((w) => w.a.part !== w.b.part) }
  const start = performance.now()
  const next = tidy(messy)
  // Alone, it takes less than a second. All tests together keep the computer busy.
  expect(performance.now() - start).toBeLessThan(12_000)
  expect(clutter(next)).toBeLessThan(clutter(messy))
})
