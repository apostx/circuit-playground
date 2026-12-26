import { describe, expect, it } from 'vitest'
import { schematicOf, schematicSim } from './board'
import { flipPart, parseCircuit, setMode, toggleSwitch } from './edit'
import { readingOf } from './meter'
import { addToPcb, checkPcb, crack, cut, draw, extend, looseOnPcb, moveOnPcb, netsOf, padNear, pointAt, positionOf, runsOf, takeOff, touch, turnOf, turnOnPcb } from './pcb'
import { simulate } from './simulate'
import { EMPTY_PCB, type Circuit, type Part } from './types'
import { lines, pcb, wires } from '../levels/levels'

const battery: Part = { id: 'b1', type: 'battery', x: -200, y: 0, rot: 90 }
const lamp: Part = { id: 'l1', type: 'lamp', x: 200, y: 0, rot: 90 }
const plan: Circuit = { parts: [battery, lamp], wires: wires('b1.0 l1.0', 'l1.1 b1.1') }
/** Pads: battery at 3,0 and 7,0, lamp at 3,4 and 7,4. */
const bare = pcb([11, 8, 2], [battery, lamp], ['3 0', '3 4'])
const loop = lines(bare, '3,0 3,4', '7,0 7,4')
const at = (col: number, row: number) => pointAt(bare.pcb!, col, row)
const light = (c: Circuit) => simulate(c).parts.l1.light

describe('copper', () => {
  it('conducts like wires', () => {
    expect(light(bare)).toBe(0)
    expect(light(lines(bare, '3,0 3,4'))).toBe(0)
    expect(light(loop)).toBeCloseTo(1, 1)
    expect(simulate(lines(loop, '3,2 7,2')).status).toBe('short')
  })

  it('crosses on different sides without touching, and meets in the pads', () => {
    const crossed = lines(bare, '3,0 3,4', '_7,0 9,0 9,2 1,2 1,6 7,6 7,4')
    expect(light(crossed)).toBeCloseTo(1, 1)
    expect(checkPcb(crossed, plan)).toMatchObject({ rats: [], bridges: [] })
    // Without a pad the two sides have no contact.
    expect(light(lines(bare, '3,0 3,4', '7,0 7,2', '_7,2 7,4'))).toBeCloseTo(0, 6)
  })

  it('splits into lines at pads, crossings and loose ends', () => {
    expect(runsOf(loop).map((r) => r.points.length)).toEqual([5, 5])
    const branch = lines(loop, '3,2 1,2')
    expect(runsOf(branch).map((r) => r.points.length).sort()).toEqual([3, 3, 3, 5])
    const loose = runsOf(branch).find((r) => r.points.includes(at(1, 2)))!
    expect(runsOf(cut(branch, loose.id))).toHaveLength(2)
    // A ring that touches nothing is one line.
    expect(runsOf(draw(bare, 0, [at(5, 5), at(6, 5), at(6, 6), at(5, 6), at(5, 5)]))).toHaveLength(1)
  })

  it('is added once, however often it is drawn', () => {
    expect(draw(loop, 0, [at(3, 0), at(3, 1), at(3, 2)])).toBe(loop)
  })
})

describe('drawing a line', () => {
  const friend = (point: number) => point === at(7, 4)

  it('follows, goes back and cuts off its own loops', () => {
    const down = extend(bare, 0, [at(7, 0)], at(7, 3), friend)
    expect(down).toEqual([at(7, 0), at(7, 1), at(7, 2), at(7, 3)])
    expect(extend(bare, 0, down, at(7, 1), friend)).toEqual([at(7, 0), at(7, 1)])
    let path = [at(7, 0)]
    for (const [col, row] of [[7, 2], [9, 2], [9, 1], [8, 1], [8, 2], [8, 3]]) path = extend(bare, 0, path, at(col, row), friend)
    expect(path).toEqual([at(7, 0), at(7, 1), at(7, 2), at(8, 2), at(8, 3)])
  })

  it('goes around other copper after a quick movement, but touches it when asked to', () => {
    const one = lines(bare, '3,0 3,4')
    expect(extend(one, 0, [at(2, 5)], at(4, 5), friend)).toEqual([at(2, 5), at(3, 5), at(4, 5)])
    expect(extend(one, 0, [at(2, 4)], at(4, 4), friend)).toEqual([at(2, 4), at(2, 5), at(3, 5), at(4, 5), at(4, 4)])
    expect(extend(one, 0, [at(2, 4)], at(3, 4), friend)).toEqual([at(2, 4), at(3, 4)])
    // The other side is free.
    expect(extend(one, 1, [at(2, 2)], at(4, 2), friend)).toEqual([at(2, 2), at(3, 2), at(4, 2)])
  })
})

describe('parts on a board', () => {
  it('move and turn only to free places, and let go of their lines', () => {
    const moved = moveOnPcb(loop, 'l1', 0, 40)
    expect(moved.parts[1].pads).toEqual([at(3, 6), at(7, 6)])
    expect(moved.pcb!.copper).toEqual([])
    expect(turnOf(loop.pcb!, turnOnPcb(loop, 'l1').parts[1].pads!)).toBe(90)
    expect(moveOnPcb(loop, 'b1', 40, 0)).toBe(loop)
    expect(takeOff(loop, 'l1')).toMatchObject({ parts: [{ id: 'b1' }], wires: [] })
  })

  it('leave a line behind that runs straight on under a pad', () => {
    // The lamp first stands beside the line, then on it, and then beside it again.
    const line = lines(pcb([11, 9], [battery, lamp], ['3 0', '3 6']), '1,3 9,3', '3,3 3,5')
    const on = moveOnPcb(line, 'l1', 0, -60)
    expect(on.parts[1].pads).toEqual([3, 7].map((col) => pointAt(line.pcb!, col, 3)))
    const off = moveOnPcb(on, 'l1', 0, 60)
    expect(off.parts[1].pads).toEqual(line.parts[1].pads)
    // Only the line that ended at the pad is gone.
    expect(off.pcb!.copper).toEqual(lines(pcb([11, 9], [battery, lamp], ['3 0', '3 6']), '1,3 9,3').pcb!.copper)
    expect(takeOff(on, 'l1').pcb!.copper).toEqual(off.pcb!.copper)
  })

  it('come from the plan, in a place of their own', () => {
    const c = addToPcb(takeOff(bare, 'l1'), 'lamp', { x: 0, y: -1000 }, plan)
    expect(c.parts[1]).toMatchObject({ id: 'l1', x: 200, y: 0, rot: 90 })
    expect(new Set(c.parts.flatMap((p) => p.pads)).size).toBe(4)
    let full: Circuit = EMPTY_PCB
    for (let i = 0; i < 30; i++) full = addToPcb(full, i % 2 ? 'relay' : 'lamp')
    expect(new Set(full.parts.flatMap((p) => p.pads)).size).toBe(full.parts.flatMap((p) => p.pads).length)
    expect(full.parts.length).toBeLessThan(30)
  })

  it('can be flipped in place, which leaves the copper alone', () => {
    const flipped = flipPart(loop, 'l1')
    expect(flipped.pcb).toBe(loop.pcb)
    expect(simulate(flipped).parts.l1.current).toBeCloseTo(-simulate(loop).parts.l1.current, 6)
    expect(checkPcb(flipped, plan).bridges).toHaveLength(2)
  })
})

describe('comparing a board with its schematic', () => {
  it('numbers the connections of a schematic', () => {
    expect(Object.fromEntries(netsOf(plan))).toEqual({ 'b1.0': 0, 'l1.0': 0, 'l1.1': 1, 'b1.1': 1 })
  })

  it('shows what is still missing', () => {
    expect(checkPcb(bare, plan)).toMatchObject({ rats: [{ net: 0, from: at(3, 0), to: at(3, 4) }, { net: 1, from: at(7, 0), to: at(7, 4) }], bridges: [], absent: [] })
    // From the end of a line that has been started.
    expect(checkPcb(lines(bare, '3,0 3,3'), plan).rats[0]).toEqual({ net: 0, from: at(3, 3), to: at(3, 4) })
    expect(checkPcb(loop, plan)).toMatchObject({ rats: [], bridges: [], absent: [] })
    expect(checkPcb(takeOff(loop, 'l1'), plan)).toMatchObject({ rats: [], absent: ['l1'] })
  })

  it('points at the line that joins two connections', () => {
    const wrong = lines(loop, '3,2 7,2')
    const { bridges } = checkPcb(wrong, plan)
    expect(bridges).toHaveLength(1)
    expect(runsOf(wrong).find((r) => r.id === bridges[0])!.points).toContain(at(5, 2))
  })

  it('blames the line that nobody needs, wherever it ends', () => {
    // It starts close to one pad, but far from the pads of the line that it runs into.
    const c = lines(bare, '3,0 3,4', '7,0 10,0 10,7 7,7 7,4', '3,3 1,3 1,7 7,7')
    const { bridges, rats } = checkPcb(c, plan)
    expect(rats).toEqual([])
    expect(bridges.map((id) => runsOf(c).find((r) => r.id === id)!.points)).toEqual([expect.arrayContaining([at(3, 3), at(1, 5), at(7, 7)])])
  })

  it('finds several wrong lines, also when each of them alone would be enough', () => {
    const c = lines(loop, '3,1 7,1', '3,3 7,3')
    const { bridges, rats } = checkPcb(c, plan)
    expect(rats).toEqual([])
    expect(bridges.map((id) => runsOf(c).find((r) => r.id === id)!.points.length)).toEqual([5, 5])
    // A connection that only exists through a wrong line is still missing.
    expect(checkPcb(lines(bare, '3,0 7,0'), plan)).toMatchObject({ rats: [{ net: 0 }, { net: 1 }], bridges: [expect.any(String)] })
  })

  it('draws the schematic of a board, with the currents of a relay', () => {
    const relay: Part = { id: 'k1', type: 'relay', x: 0, y: 0, rot: 0 }
    const c = pcb([13, 11], [battery, relay, lamp], ['4 0', '4 7', '10 3 90'], '4,0 4,3', '8,3 10,3', '10,7 12,7 12,0 8,0')
    const drawn = schematicOf(c)
    expect(drawn.wires.map((w) => w.id).sort()).toEqual(['b1.0-k1.2', 'b1.1-l1.1', 'k1.3-l1.0'])
    const sim = schematicSim(drawn, simulate(c))
    for (const w of drawn.wires) expect(Math.abs(sim.wires[w.id].current)).toBeCloseTo(0.3, 2)
  })
})

describe('probes', () => {
  const m: Part = { id: 'm1', type: 'meter', x: 0, y: 100, rot: 0, mode: 'V' }
  const withMeter = (tips: string, ...copper: string[]) => pcb([11, 8, 2], [battery, lamp, m], ['3 0', '3 4', tips], ...copper)
  const shows = (c: Circuit) => readingOf(c.parts.find((p) => p.id === 'm1')!, simulate(c).parts.m1)
  const good = ['3,0 3,4', '7,0 7,4']

  it('measure on the pads, whichever part they belong to', () => {
    expect(shows(withMeter('- -', ...good))).toBe('0 V')
    expect(shows(withMeter('3,0 7,0', ...good))).toBe('4.5 V')
    expect(shows(withMeter('7,4 3,4', ...good))).toBe('-4.5 V')
    expect(shows(withMeter('3,0 3,4', ...good))).toBe('0 V')
    expect(shows(withMeter('3,0 -', ...good))).toBe('0 V')
    expect(shows(setMode(withMeter('3,4 7,4', '7,0 7,4'), 'm1', 'Ω'))).toBe('15 Ω')
  })

  it('close a gap in the copper on A', () => {
    const c = setMode(withMeter('3,0 3,4', '7,0 7,4'), 'm1', 'A')
    expect(shows(c)).toBe('300 mA')
    expect(looseOnPcb(c)).toEqual([])
    expect(looseOnPcb(touch(c, 'm1', 1, -1))).toEqual([{ part: 'l1', pin: 0 }, { part: 'm1', pin: 1 }])
  })

  it('touch only pads, and only one each', () => {
    const c = withMeter('3,0 -', ...good)
    expect(touch(c, 'm1', 1, at(3, 2))).toBe(c)
    expect(touch(c, 'm1', 1, at(3, 0))).toBe(c)
    expect(touch(c, 'm1', 1, at(7, 0)).parts[2].tips).toEqual([at(3, 0), at(7, 0)])
    const near = positionOf(c.pcb!, at(3, 0))
    expect(padNear(c, 'm1', 1, near, 26)).toBe(-1)
    expect(padNear(c, 'm1', 0, { x: near.x + 9, y: near.y }, 26)).toBe(at(3, 0))
    expect(padNear(c, 'm1', 0, { x: near.x + 30, y: near.y }, 26)).toBe(-1)
  })

  it('follow a part that moves, and are put aside when it goes', () => {
    const c = withMeter('3,0 3,4', ...good)
    const moved = moveOnPcb(c, 'l1', 0, 40)
    expect(moved.parts[2].tips).toEqual([at(3, 0), at(3, 6)])
    expect(takeOff(c, 'l1').parts.at(-1)!.tips).toEqual([at(3, 0), -1])
    expect(flipPart(c, 'm1').parts[2].tips).toEqual([at(3, 4), at(3, 0)])
    // The multimeter itself stands beside the board and does not move.
    expect(moveOnPcb(c, 'm1', 40, 0)).toBe(c)
    expect(turnOnPcb(c, 'm1')).toBe(c)
  })

  it('belong to one multimeter, which is saved with them', () => {
    const c = addToPcb(loop, 'meter')
    expect(c.parts.at(-1)).toMatchObject({ type: 'meter', mode: 'V', tips: [-1, -1] })
    expect(addToPcb(c, 'meter')).toBe(c)
    const used = withMeter('3,0 7,4', ...good)
    expect(parseCircuit(JSON.parse(JSON.stringify(used)))).toEqual(used)
    const saved = (tips: unknown) => parseCircuit({ ...used, parts: [battery, lamp, m].map((p, i) => (i === 2 ? { ...p, tips } : { ...p, pads: used.parts[i].pads })) })
    expect(saved([-1, -1])).not.toBeNull()
    for (const tips of [undefined, [1], [at(3, 2), -1], [at(3, 0), at(3, 0)], ['x', -1]]) expect(saved(tips), String(tips)).toBeNull()
    const drawn = schematicOf(used)
    expect(simulate(drawn).parts.m1.volts).toBeCloseTo(4.5, 1)
    expect(drawn.parts.at(-1)!.tips).toBeUndefined()
  })
})

describe('cracks', () => {
  const cracked = crack(loop, 0, [at(3, 1), at(3, 2)])

  it('stop the current but leave no trace', () => {
    expect(light(cracked)).toBe(0)
    expect(checkPcb(cracked, plan)).toEqual(checkPcb(loop, plan))
    expect(schematicOf(cracked)).toEqual(schematicOf(loop))
    expect(parseCircuit(JSON.parse(JSON.stringify(cracked)))).toEqual(cracked)
    expect(parseCircuit({ ...cracked, pcb: { ...cracked.pcb, cracks: [5] } })).toBeNull()
  })

  it('go away with their line or when someone draws over them', () => {
    expect(light(draw(cracked, 0, [at(3, 1), at(3, 2)]))).toBeCloseTo(1, 1)
    expect(draw(cracked, 0, [at(3, 2), at(3, 3)])).toBe(cracked)
    const line = runsOf(cracked).find((r) => r.points.includes(at(3, 1)))!
    const redrawn = lines(cut(cracked, line.id), '3,0 3,4')
    expect(redrawn.pcb!.cracks).toBeUndefined()
    expect(light(redrawn)).toBeCloseTo(1, 1)
    // Work elsewhere on the board does not repair it.
    expect(light(lines(cracked, '1,6 9,6'))).toBe(0)
    expect(takeOff(cracked, 'l1').pcb!.cracks).toBeUndefined()
  })
})

describe('saved boards', () => {
  it('come back unchanged', () => expect(parseCircuit(JSON.parse(JSON.stringify(loop)))).toEqual(loop))

  it('are rejected when damaged', () => {
    const broken = (change: (c: Circuit) => unknown) => parseCircuit(change(structuredClone(loop)))
    expect(broken((c) => ({ ...c, pcb: { ...c.pcb, copper: [99999] } }))).toBeNull()
    expect(broken((c) => ({ ...c, pcb: { ...c.pcb, copper: [10 * 2] } }))).toBeNull()
    expect(broken((c) => ({ ...c, pcb: { ...c.pcb, cols: 1000 } }))).toBeNull()
    expect(broken((c) => ({ ...c, pcb: undefined }))).toBeNull()
    expect(broken((c) => ({ ...c, board: true }))).toBeNull()
    expect(broken((c) => ({ ...c, parts: c.parts.map((p) => ({ ...p, pads: [at(3, 0), at(4, 1)] })) }))).toBeNull()
    expect(broken((c) => ({ ...c, parts: [c.parts[0], { ...c.parts[1], pads: c.parts[0].pads }] }))).toBeNull()
  })

  it('keep their copper when a switch is operated', () => {
    const s: Part = { id: 's1', type: 'switch', x: 0, y: 0, rot: 0, closed: false }
    const c = pcb([11, 8], [battery, s], ['3 0', '3 4'], '3,0 3,4', '7,0 7,4')
    expect(simulate(toggleSwitch(c, 's1')).status).toBe('short')
  })
})

it('survives scribbling', () => {
  let seed = 7
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  const types = ['lamp', 'switch', 'resistor', 'led', 'capacitor', 'relay', 'transistor', 'battery', 'meter'] as const
  for (let round = 0; round < 12; round++) {
    let c: Circuit = EMPTY_PCB
    const { cols, rows } = EMPTY_PCB.pcb!
    for (let step = 0; step < 60; step++) {
      const part = c.parts[random(c.parts.length || 1)]
      const runs = runsOf(c)
      const point = () => random(cols * rows)
      const action = random(13)
      const meter = c.parts.find((p) => p.type === 'meter')
      if (action < 2) c = addToPcb(c, types[random(types.length)], { x: random(200) - 100, y: random(200) - 100 })
      else if (action === 2 && part) c = moveOnPcb(c, part.id, random(200) - 100, random(200) - 100)
      else if (action === 3 && part) c = turnOnPcb(c, part.id)
      else if (action === 4 && part && random(3) === 0) c = takeOff(c, part.id)
      else if (action === 12 && meter) c = touch(c, meter.id, random(2), c.parts.flatMap((p) => p.pads ?? [])[random(9)] ?? -1)
      else if (action === 5 && runs.length > 0) c = cut(c, runs[random(runs.length)].id)
      else {
        const side = random(2) as 0 | 1
        c = draw(c, side, extend(c, side, [point()], point(), () => false, random(5)))
      }
    }
    expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
    expect(runsOf(c).flatMap((r) => r.pieces).sort()).toEqual([...c.pcb!.copper].sort())
    const pads = c.parts.flatMap((p) => p.pads ?? [])
    expect(new Set(pads).size).toBe(pads.length)
    // Without any planned connection, everything between two pads is wrong. Cutting what is marked, line by line, ends that.
    const nothing: Circuit = { parts: c.parts, wires: [] }
    let left = c
    for (let [wrong] = checkPcb(left, nothing).bridges; wrong; [wrong] = checkPcb(left, nothing).bridges) {
      const less = cut(left, wrong)
      expect(less.pcb!.copper.length).toBeLessThan(left.pcb!.copper.length)
      left = less
    }
    // Probes are the only thing left that may touch a pad.
    left = c.parts.some((p) => p.id === 'm1') ? takeOff(left, 'm1') : left
    const pins = left.parts.flatMap((p) => p.pads!.map((_, pin) => ({ id: p.id, pin })))
    for (const { id, pin } of pins) expect(schematicOf(left).wires.some((w) => w.a.part === id && w.a.pin === pin)).toBe(false)
  }
})
