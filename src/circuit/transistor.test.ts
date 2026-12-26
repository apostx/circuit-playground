import { describe, expect, it } from 'vitest'
import { board, pcb, wires } from '../levels/levels'
import { addToBoard, moveOnBoard, plug, schematicOf, schematicSim, stripCurrents, turnOnBoard } from './board'
import { parseCircuit, press, release } from './edit'
import { Engine } from './engine'
import { pinsOf } from './geometry'
import { hole, stripOf } from './holes'
import { addToPcb, checkPcb, moveOnPcb, turnOf, turnOnPcb } from './pcb'
import { intake, simulate } from './simulate'
import { solve } from './solver'
import { EMPTY_BOARD, EMPTY_PCB, type Circuit, type Part, type PartType } from './types'

const part = (id: string, type: PartType, extra: Partial<Part> = {}): Part => ({ id, type, x: 0, y: 0, rot: 0, ...extra })
const circuit = (parts: Part[], ...list: string[]): Circuit => ({ parts, wires: wires(...list) })

const b1 = part('b1', 'battery')
const l1 = part('l1', 'lamp')
const l2 = part('l2', 'lamp')
const t1 = part('t1', 'transistor')
const t2 = part('t2', 'transistor')
const r = (ohms: number, id = 'r1') => part(id, 'resistor', { ohms })

/** Battery, lamp and transistor, the lamp on the collector. */
const LOAD = ['b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1']
const DRIVE = ['b1.0 r1.0', 'r1.1 t1.1']
const [C, B, E] = [0, 1, 2]

/** Repeatable random numbers. */
function randomOf(seed: number) {
  let s = seed
  return (n: number) => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % n
  }
}

/** What flows into a pin has to flow out of it again. Returns the largest difference. */
function leftOver(c: Circuit): number {
  const s = simulate(c)
  const sums = new Map<string, number>()
  const add = (key: string, amps: number) => sums.set(key, (sums.get(key) ?? 0) + amps)
  for (const p of c.parts) intake(p, s.parts[p.id]).forEach((amps, pin) => add(`${p.id}.${pin}`, amps))
  for (const w of c.wires) {
    add(`${w.a.part}.${w.a.pin}`, s.wires[w.id].current)
    add(`${w.b.part}.${w.b.pin}`, -s.wires[w.id].current)
  }
  return Math.max(...[...sums.values()].map(Math.abs))
}

describe('transistor', () => {
  it('lets the lamp shine only while a small current flows into the base', () => {
    const off = simulate(circuit([b1, l1, t1], ...LOAD))
    expect(off.parts.l1.light).toBeLessThan(0.001)
    expect(off.parts.t1.open).toBe(0)
    for (const ohms of [47, 100, 220, 1000]) {
      const on = simulate(circuit([b1, l1, t1, r(ohms)], ...LOAD, ...DRIVE))
      expect(on.status).toBe('closed')
      expect(on.parts.l1.light).toBeGreaterThan(0.9)
      expect(on.parts.t1.open).toBe(1)
    }
    const { t1: weak } = simulate(circuit([b1, l1, t1, r(1000)], ...LOAD, ...DRIVE)).parts
    expect(weak.middle).toBeLessThan(0.004)
    expect(weak.current).toBeGreaterThan(70 * weak.middle)
  })

  it('has as much current leaving the emitter as enters the other two legs', () => {
    const on = simulate(circuit([b1, l1, t1, r(1000)], ...LOAD, ...DRIVE)).parts.t1
    const amps = intake(t1, on)
    expect(amps[C]).toBeGreaterThan(0)
    expect(amps[B]).toBeGreaterThan(0)
    expect(amps[E]).toBeCloseTo(-amps[C] - amps[B], 12)
  })

  it('is destroyed without a resistor at the base, or straight across the battery', () => {
    expect(simulate(circuit([b1, l1, t1], ...LOAD, 'b1.0 t1.1')).status).toBe('overload')
    expect(simulate(circuit([b1, t1, r(220)], 'b1.0 t1.0', 't1.2 b1.1', ...DRIVE)).status).toBe('overload')
  })

  it('blocks when the base is tied to the emitter, and when C and E are swapped', () => {
    const tied = simulate(circuit([b1, l1, t1, r(1000)], ...LOAD, ...DRIVE, 't1.1 t1.2'))
    expect(tied.parts.l1.light).toBeLessThan(0.001)
    const swapped = simulate(circuit([b1, l1, t1, r(1000)], 'b1.0 l1.0', 'l1.1 t1.2', 't1.0 b1.1', ...DRIVE))
    expect(swapped.parts.l1.light).toBeLessThan(0.05)
    expect(swapped.parts.t1.reversed).toBe(true)
  })

  it('remembers in a pair which button was pressed last', () => {
    const parts = [b1, l1, l2, t1, t2, r(1000), r(1000, 'r2'), part('p1', 'button'), part('p2', 'button')]
    let c = circuit(parts, ...LOAD, 'b1.0 l2.0', 'l2.1 t2.0', 't2.2 b1.1', 't1.0 r2.0', 'r2.1 t2.1', 't2.0 r1.0', 'r1.1 t1.1', 't1.1 p1.0', 'p1.1 b1.1', 't2.1 p2.0', 'p2.1 b1.1')
    const engine = new Engine(c)
    const wait = (next: Circuit) => {
      c = next
      engine.load(c)
      engine.run(0.5)
      return [engine.sim.parts.l1.light > 0.8, engine.sim.parts.l2.light > 0.8]
    }
    engine.run(0.5)
    // One of the two wins right away. They never stay balanced halfway.
    expect([engine.sim.parts.l1.light, engine.sim.parts.l2.light].filter((light) => light > 0.8)).toHaveLength(1)
    for (let round = 0; round < 2; round++) {
      wait(press(c, 'p1'))
      expect(wait(release(c))).toEqual([false, true])
      wait(press(c, 'p2'))
      expect(wait(release(c))).toEqual([true, false])
    }
  })

  it('blinks by itself in a pair with two capacitors', () => {
    const cap = (id: string) => part(id, 'capacitor', { uf: 1000 })
    const c = circuit([b1, l1, l2, t1, t2, r(1000), r(1000, 'r2'), cap('c1'), cap('c2')],
      ...LOAD, ...DRIVE, 'b1.0 l2.0', 'l2.1 t2.0', 't2.2 b1.1', 'b1.0 r2.0', 'r2.1 t2.1', 't1.0 c1.0', 'c1.1 t2.1', 't2.0 c2.0', 'c2.1 t1.1')
    const engine = new Engine(c)
    engine.run(6)
    // Each half lasts about ln 2 · R · C.
    const expected = 1 / (2 * Math.LN2 * 1000 * 0.001)
    expect(engine.rate).toBeGreaterThan(0.85 * expected)
    expect(engine.rate).toBeLessThan(1.15 * expected)
  })

  it('converges and conserves current in random circuits', () => {
    const random = randomOf(1)
    const types: PartType[] = ['transistor', 'transistor', 'transistor', 'resistor', 'resistor', 'lamp', 'led', 'switch', 'motor', 'battery']
    for (let run = 0; run < 600; run++) {
      const parts = Array.from({ length: 4 + random(8) }, (_, i) =>
        part(`p${i}`, i === 0 ? 'battery' : types[random(types.length)], { closed: random(2) === 0, ohms: [10, 100, 1000][random(3)] }))
      const pins = parts.flatMap(pinsOf).map((p) => `${p.part}.${p.pin}`)
      const list = Array.from({ length: 2 * parts.length }, () => [pins[random(pins.length)], pins[random(pins.length)]])
      const c = circuit(parts, ...list.filter(([a, z]) => a !== z).map((pair) => pair.join(' ')))
      expect(solve(c).ok, `run ${run}`).toBe(true)
      expect(leftOver(c), `run ${run}`).toBeLessThan(1e-6)
    }
  })

  it('is saved with its three pins', () => {
    const c = circuit([b1, l1, t1, r(1000)], ...LOAD, ...DRIVE)
    expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
    expect(parseCircuit(circuit([t1, l1], 't1.3 l1.0'))).toBeNull()
  })
})

describe('transistor on the breadboard', () => {
  const parts = [b1, r(1000), t1, l1]
  // Battery on the rails, the legs C, B and E in the columns 10, 11 and 12.
  const c = board(parts, ['+1 -1', 'g4 g11', 'h10 h11 h12', 'c7 c10'], '+4 j4', '+7 a7', 'e10 f10', 'j12 -12')

  it('works like the wired one, and its strips carry the currents of three legs', () => {
    const wired = simulate(circuit(parts, ...LOAD, ...DRIVE))
    const sim = simulate(c)
    expect(sim.parts.l1.light).toBeCloseTo(wired.parts.l1.light, 4)
    expect(sim.parts.t1.middle).toBeCloseTo(wired.parts.t1.middle, 5)
    const drawn = schematicOf(c)
    expect(simulate(drawn).parts.l1.light).toBeCloseTo(wired.parts.l1.light, 4)
    expect(Object.values(schematicSim(drawn, sim).wires).every((w) => Number.isFinite(w.current))).toBe(true)
    const strip = (name: string) => Math.max(...stripCurrents(c, sim).filter((s) => stripOf(s.from) === stripOf(hole(name))).map((s) => Math.abs(s.current)))
    expect(strip('h11')).toBeCloseTo(sim.parts.t1.middle, 6)
    expect(strip('h12')).toBeCloseTo(sim.parts.t1.current + sim.parts.t1.middle, 6)
  })

  it('is plugged in with three legs in three strips, and turns by half a turn', () => {
    const one = addToBoard(EMPTY_BOARD, 'transistor')
    const { holes } = one.parts[0]
    expect(new Set(holes!.map(stripOf)).size).toBe(3)
    expect(turnOnBoard(one, 't1').parts[0].holes).toEqual([...holes!].reverse())
    const moved = moveOnBoard(one, 't1', 60, 0).parts[0].holes!
    expect(new Set(moved.map(stripOf)).size).toBe(3)
    expect(moved).not.toEqual(holes)
    expect(parseCircuit(JSON.parse(JSON.stringify(one)))).toEqual(one)
    expect(parseCircuit({ ...one, parts: [{ ...one.parts[0], holes: holes!.slice(0, 2) }] })).toBeNull()
  })

  it('bends each leg only so far', () => {
    expect(plug(c, { part: 't1', pin: E }, hole('i12')).parts[2].holes).toEqual([hole('h10'), hole('h11'), hole('i12')])
    expect(plug(c, { part: 't1', pin: E }, hole('g11'))).toBe(c)
  })
})

describe('transistor on the circuit board', () => {
  const parts = [b1, r(1000), t1, l1]
  const plan = circuit(parts, ...LOAD, ...DRIVE)

  it('has pads in a triangle that keep their shape in every turn', () => {
    let c = addToPcb(EMPTY_PCB, 'transistor')
    const seen = new Set<string>()
    const turns = Array.from({ length: 4 }, () => {
      const { pads } = c.parts[0]
      expect(new Set(pads).size).toBe(3)
      seen.add(pads!.map((p) => p - pads![0]).join())
      const turn = turnOf(c.pcb!, pads!)
      c = turnOnPcb(c, 't1')
      return turn
    })
    expect(turns.toSorted((a, b) => a - b)).toEqual([0, 90, 180, 270])
    expect(seen.size).toBe(4)
    expect(moveOnPcb(c, 't1', 40, 20).parts[0].pads).toHaveLength(3)
    expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
  })

  it('works once all three pads are connected', () => {
    const bare = pcb([13, 11, 2], parts, ['4 0', '6 9', '8 6', '2 4'])
    expect(checkPcb(bare, plan).rats.length).toBeGreaterThan(0)
    const c = pcb([13, 11, 2], parts, ['4 0', '6 9', '8 6', '2 4'], '4,0 4,2 2,2 2,4', '6,4 6,6 8,6', '12,6 12,0 8,0', '10,7 10,9', '2,4 1,4 1,9 6,9')
    expect(checkPcb(c, plan)).toMatchObject({ rats: [], bridges: [] })
    const wired = simulate(plan)
    expect(simulate(c).parts.l1.light).toBeCloseTo(wired.parts.l1.light, 4)
  })
})
