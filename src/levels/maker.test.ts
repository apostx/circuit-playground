import { describe, expect, it } from 'vitest'
import { parseCircuit, stepValue, updatePart } from '../circuit/edit'
import { designFor } from '../circuit/design'
import { covered, plugged } from '../circuit/holes'
import { checkPcb, validPads } from '../circuit/pcb'
import { isTimed, simulate } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'
import { evaluate } from './evaluate'
import { examples } from './examples'
import { solve } from './follow'
import { levels, part, wires } from './levels'
import { sameCircuit } from './match'
import { nameOf, obstacleFor, ownLevel, planFor } from './maker'
import { solutions } from './solutions'

const works = levels.map((level) => ({ level, circuit: solutions[level.id](level)[0] }))
const LOOP: Circuit = { parts: [part('b1', 'battery', -100, 0, 90), part('s1', 'switch', 0, -100), part('l1', 'lamp', 100, 0, 90)], wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1') }
const ask = (c: Circuit) => obstacleFor(c, simulate(c), 'pcb')

describe('boards for own circuits', () => {
  it('exist for every circuit of the page that has one battery', () => {
    const all = [...examples.map((e) => e.circuit), ...works.map((w) => w.circuit)]
    const fit = all.filter((c) => planFor(c).parts.filter((p) => p.type === 'battery').length === 1)
    expect(fit.length).toBeGreaterThan(130)
    for (const circuit of fit) {
      const level = ownLevel(circuit, 'pcb')!
      const [design] = level.designs!
      const { rats, bridges, absent } = checkPcb(design, level.plan!)
      expect([...rats, ...bridges, ...absent]).toEqual([])
      expect(design.parts.every((p) => validPads(design.pcb!, p))).toBe(true)
      expect(parseCircuit(JSON.parse(JSON.stringify(level.start)))).not.toBeNull()
      expect(level.start.parts.map((p) => p.type)).toEqual(['battery'])
      expect(evaluate(level.start, level.rows, level.plan).passed).toBe(false)
      expect(evaluate(design, level.rows, level.plan).passed).toBe(true)
    }
  })

  it('do the same as the circuit', () => {
    // Circuits that change with time take longer to judge, and they work the same way.
    const quick = works.filter(({ level, circuit }) => !isTimed(circuit) && !level.rows.some((r) => r.meters) && planFor(circuit).parts.filter((p) => p.type === 'battery').length === 1)
    expect(quick.length).toBeGreaterThan(60)
    for (const { level, circuit } of quick) expect(evaluate(ownLevel(circuit, 'pcb')!.designs![0], level.rows).passed, level.id).toBe(true)
  })

  it.each(examples)('are solved by following the hints: $title', ({ circuit }) => {
    const level = ownLevel(circuit, 'pcb')
    // Two batteries do not fit on a board.
    if (!level) return expect(ask(circuit)).toBe('batteries')
    solve(level, level.start, 60)
  })

  it('exist as breadboards, too, for every circuit without a relay', () => {
    const all = [...examples.map((e) => e.circuit), ...works.map((w) => w.circuit)]
    const fit = all.filter((c) => {
      const count = (type: string) => planFor(c).parts.filter((p) => p.type === type).length
      return planFor(c).parts.length > count('battery') && [1, 2].includes(count('battery')) && count('relay') === 0
    })
    expect(fit.length).toBeGreaterThan(115)
    for (const circuit of fit) {
      const level = ownLevel(circuit, 'plug')!
      const [design] = level.designs!
      expect(sameCircuit(design, level.plan!)).toBe(true)
      expect(parseCircuit(JSON.parse(JSON.stringify(design)))).not.toBeNull()
      expect(new Set(plugged(design).keys()).size).toBe(design.parts.flatMap((p) => p.holes!).length + 2 * design.wires.length)
      expect([...plugged(design).keys()].some((h) => covered(design).has(h))).toBe(false)
      expect(evaluate(level.start, level.rows, level.plan).passed).toBe(false)
      expect(evaluate(design, level.rows, level.plan).passed).toBe(true)
    }
  })

  it('leave out what does not belong on them', () => {
    const measured: Circuit = {
      parts: [...LOOP.parts.map((p) => (p.type === 'lamp' ? { ...p, out: true, fault: true } : p)), part('m1', 'meter', 0, 200, 0, { mode: 'V' }), part('r1', 'resistor', 0, 300)],
      wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1', 'm1.0 l1.0', 'm1.1 l1.1').map((w, i) => (i === 1 ? { ...w, fault: true } : w)),
    }
    const plan = planFor(measured)
    expect(plan.parts.map((p) => p.id)).toEqual(['b1', 's1', 'l1'])
    expect(plan.wires).toHaveLength(3)
    expect(JSON.stringify(plan)).not.toMatch(/fault|out/)
  })

  it('are the same for the same circuit', () => {
    const moved: Circuit = { parts: LOOP.parts.toReversed().map((p) => ({ ...p, x: p.x + 40, closed: true })), wires: wires('l1.1 b1.1', 'b1.0 s1.0', 'l1.0 s1.1') }
    const name = (c: Circuit) => nameOf(planFor(c))
    expect(name(moved)).toBe(name(LOOP))
    expect(ownLevel(moved, 'pcb')!.designs![0].pcb).toMatchObject({ cols: 13, rows: 11 })
    expect(JSON.stringify(designFor(planFor(LOOP)))).toBe(JSON.stringify(designFor(planFor(LOOP))))
    const dim: Circuit = { parts: [...LOOP.parts, part('r1', 'resistor', 0, 100)], wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 r1.0', 'r1.1 b1.1') }
    expect(new Set([LOOP, dim, stepValue(dim, 'r1', 1), { ...LOOP, wires: wires('b1.0 s1.0', 's1.1 l1.1', 'l1.0 b1.1') }].map(name)).size).toBe(4)
  })

  it('say what is missing', () => {
    expect(ask(LOOP)).toBeNull()
    const plug = (c: Circuit) => obstacleFor(c, simulate(c), 'plug')
    expect(plug(LOOP)).toBeNull()
    expect(plug({ parts: [...LOOP.parts, part('k1', 'relay', 0, 200)], wires: [...LOOP.wires, ...wires('k1.0 l1.0').map((w) => ({ ...w, id: 'w9' }))] })).toBe('relay')
    expect(plug({ parts: [...LOOP.parts, part('b2', 'battery', 0, 200), part('b3', 'battery', 0, 300)], wires: [...LOOP.wires, ...wires('b2.0 l1.0', 'b3.0 l1.0').map((w, i) => ({ ...w, id: `x${i}` }))] })).toBe('plugBatteries')
    expect(ask({ ...LOOP, wires: [] })).toBe('loose')
    expect(ask({ parts: LOOP.parts, wires: wires('s1.1 l1.0') })).toBe('noBattery')
    expect(ask({ parts: [...LOOP.parts, part('b2', 'battery', 0, 200)], wires: [...LOOP.wires, ...wires('b2.0 l1.0')] })).toBe('batteries')
    expect(ask(updatePart({ ...LOOP, wires: [...LOOP.wires, { ...wires('l1.0 l1.1')[0], id: 'w9' }] }, 's1', (p) => ({ ...p, closed: true })))).toBe('hot')
    const many = Array.from({ length: 23 }, (_, i) => part(`t${i}`, 'motor', 0, 0))
    expect(ask({ parts: [part('b1', 'battery', 0, 0), ...many], wires: wires(...many.flatMap((p) => [`b1.0 ${p.id}.0`, `b1.1 ${p.id}.1`])).map((w, i) => ({ ...w, id: `w${i}` })) })).toBe('tooBig')
  })
})
