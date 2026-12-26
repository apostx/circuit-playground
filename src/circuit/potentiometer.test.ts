import { describe, expect, it } from 'vitest'
import { board, pcb, wires } from '../levels/levels'
import { contactAt, knobTowards, onKnob, TRACK } from '../parts/knob'
import { addToBoard, looseParts, moveOnBoard, plug, schematicOf, schematicSim, selfShorted, turnOnBoard } from './board'
import { historyReducer, parseCircuit, press, startHistory, stepValue, turnKnob } from './edit'
import { Engine } from './engine'
import { toPart } from './geometry'
import { hole, stripOf } from './holes'
import { readingOf } from './meter'
import { addToPcb, checkPcb, looseOnPcb, moveOnPcb, positionOf, turnOf, turnOnPcb } from './pcb'
import { intake, looseTerminals, simulate } from './simulate'
import { BATTERY_OHMS, BATTERY_VOLTS, LAMP_OHMS, solve } from './solver'
import { EMPTY_BOARD, EMPTY_PCB, POTENTIOMETER_VALUES, type Circuit, type Part, type PartType, type Rotation } from './types'

const part = (id: string, type: PartType, extra: Partial<Part> = {}): Part => ({ id, type, x: 0, y: 0, rot: 0, ...extra })
const circuit = (parts: Part[], ...list: string[]): Circuit => ({ parts, wires: wires(...list) })

const b1 = part('b1', 'battery')
const l1 = part('l1', 'lamp')
const v1 = (knob: number, ohms = 50) => part('v1', 'potentiometer', { ohms, knob })
/** Turning right brings the lamp closer to the battery. */
const SERIES = ['b1.0 v1.2', 'v1.1 l1.0', 'l1.1 b1.1']
const DIVIDER = [...SERIES, 'v1.0 b1.1']
const POSITIONS = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]

describe('potentiometer', () => {
  it('lets more current through the shorter the way on its resistor is', () => {
    const light = POSITIONS.map((knob) => simulate(circuit([b1, v1(knob), l1], ...SERIES)).parts.l1.light)
    expect(light).toEqual(light.toSorted((a, b) => a - b))
    expect(new Set(light.map((n) => n.toFixed(4))).size).toBe(POSITIONS.length)
    expect(light[0]).toBeGreaterThan(0.04)
    expect(light.at(-1)).toBeGreaterThan(0.95)
    const { current } = simulate(circuit([b1, v1(0.5, 100), l1], ...SERIES)).parts.l1
    expect(current).toBeCloseTo(BATTERY_VOLTS / (50 + LAMP_OHMS + BATTERY_OHMS), 3)
  })

  it('divides the voltage when all three legs are connected', () => {
    for (const ohms of POTENTIOMETER_VALUES) {
      const volts = POSITIONS.map((knob) => {
        const c = circuit([b1, v1(knob, ohms), part('m1', 'meter', { mode: 'V' })], 'b1.0 v1.2', 'v1.0 b1.1', 'm1.0 v1.1', 'm1.1 b1.1')
        return simulate(c).parts.m1.volts / BATTERY_VOLTS
      })
      volts.forEach((v, i) => expect(Math.abs(v - POSITIONS[i]), `${ohms} Ω`).toBeLessThan(0.01))
    }
    const dark = simulate(circuit([b1, v1(0), l1], ...DIVIDER)).parts.l1.light
    expect(dark).toBeLessThan(1e-5)
  })

  it('has its full resistance from end to end, wherever the knob points', () => {
    for (const knob of POSITIONS) {
      const measured = (pins: string) => {
        const c = circuit([v1(knob, 1000), part('m1', 'meter', { mode: 'Ω' })], ...pins.split(' ').map((pin, i) => `m1.${i} v1.${pin}`))
        return readingOf(c.parts[1], simulate(c).parts.m1)
      }
      expect(measured('0 2')).toBe('1 kΩ')
      if (knob === 0.25) expect([measured('0 1'), measured('1 2')]).toEqual(['250 Ω', '750 Ω'])
    }
  })

  it('has as much current leaving as entering, and smokes when it gets too much', () => {
    for (const knob of POSITIONS) {
      const p = v1(knob)
      const amps = intake(p, simulate(circuit([b1, p, l1], ...DIVIDER)).parts.v1)
      expect(amps.reduce((a, b) => a + b)).toBeCloseTo(0, 12)
      expect(amps[2]).toBeGreaterThan(0)
      expect(amps[1]).toBeLessThanOrEqual(0)
    }
    const across = (knob: number) => simulate(circuit([b1, v1(knob)], 'b1.0 v1.2', 'v1.1 b1.1'))
    expect(across(0.5).status).toBe('closed')
    expect(across(0.96)).toMatchObject({ status: 'overload', parts: { v1: { over: true } } })
    expect(across(1).status).toBe('short')
  })

  it('sets the speed of something that changes with time', () => {
    const flash = (knob: number) => {
      const c = circuit([b1, v1(knob, 1000), part('c1', 'capacitor', { uf: 1000 })], 'b1.0 v1.2', 'v1.1 c1.0', 'c1.1 b1.1')
      const engine = new Engine(c)
      engine.run(0.3)
      return engine.sim.parts.c1.volts
    }
    expect(flash(0)).toBeLessThan(1.5)
    expect(flash(0.8)).toBeGreaterThan(3)
  })

  it('is turned without an undo step, and undo leaves the knob alone', () => {
    const c = circuit([b1, v1(0.5), l1], ...SERIES)
    expect(turnKnob(c, 'v1', 0.501)).toBe(c)
    expect(turnKnob(c, 'v1', 7).parts[1].knob).toBe(1)
    let h = startHistory(c)
    h = historyReducer(h, { type: 'edit', circuit: stepValue(h.present, 'v1', 1) })
    h = historyReducer(h, { type: 'operate', circuit: turnKnob(h.present, 'v1', 0.2) })
    h = historyReducer(h, { type: 'undo' })
    expect(h.present.parts[1]).toMatchObject({ ohms: 50, knob: 0.2 })
    expect(h.past).toHaveLength(0)
    // Whoever turns a knob has let go of the button.
    const pressed = press(circuit([v1(0.5), part('p1', 'button')]), 'p1')
    expect(turnKnob(pressed, 'v1', 1).parts[1].closed).toBeUndefined()
  })

  it('is saved with its value and its knob', () => {
    const c = circuit([b1, v1(0.37, 1000), l1], ...DIVIDER)
    expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
    for (const broken of [{ knob: 1.5 }, { knob: undefined }, { knob: '0.5' }, { knob: NaN }, { ohms: 51 }]) {
      expect(parseCircuit({ ...c, parts: [b1, { ...v1(0.5), ...broken }, l1] }), JSON.stringify(broken)).toBeNull()
    }
  })

  it('needs only two of its legs', () => {
    expect(looseTerminals(circuit([b1, v1(0.5), l1], ...SERIES))).toEqual([])
    expect(looseTerminals(circuit([b1, v1(0.5), l1], 'b1.0 v1.2', 'l1.0 b1.0', 'l1.1 b1.1')).map((t) => t.pin)).toEqual([0, 1])
  })
})

describe('knob', () => {
  it('points at the pointer, in every turn of the part', () => {
    for (const rot of [0, 90, 180, 270] as Rotation[]) {
      const p: Part = { ...v1(0.5), x: 40, y: -60, rot }
      for (const knob of POSITIONS) {
        const { x, y } = contactAt(knob)
        const turned = { 0: { x, y }, 90: { x: -y, y: x }, 180: { x: -x, y: -y }, 270: { x: y, y: -x } }[rot]
        const local = toPart(p, { x: p.x + turned.x, y: p.y + turned.y })
        expect(onKnob(local, 'picture')).toBe(true)
        expect(knobTowards(local, 'picture', 0.5)).toBeCloseTo(knob, 9)
      }
    }
  })

  it('stays at its end when the pointer goes on below it', () => {
    expect(knobTowards({ x: 30, y: 20 }, 'picture', 0.9)).toBe(1)
    expect(knobTowards({ x: -30, y: 20 }, 'picture', 1)).toBe(1)
    expect(knobTowards({ x: -30, y: 20 }, 'picture', 0.1)).toBe(0)
    expect(knobTowards({ x: 1, y: 1 }, 'picture', 0.4)).toBe(0.4)
  })

  it('leaves room on the part to move it', () => {
    for (const [x, y] of [[0, 40], [40, 40], [-40, 40], [44, -44], [-44, -44]]) expect(onKnob({ x, y }, 'picture'), `${x}, ${y}`).toBe(false)
    expect(onKnob({ x: TRACK, y: 0 }, 'picture')).toBe(true)
  })

  it('slides along the symbol', () => {
    expect([-40, -24, 0, 12, 24, 60].map((x) => knobTowards({ x, y: 0 }, 'schematic', 0.5))).toEqual([0, 0, 0.5, 0.75, 1, 1])
  })
})

describe('potentiometer on the breadboard', () => {
  const parts = [b1, v1(0.7), l1]
  // Battery on the rails, the legs in the columns 4, 6 and 8.
  const c = board(parts, ['+1 -1', 'e4 e6 e8', 'h6 h10'], '+8 a8', 'd6 f6', 'j10 -10', '-4 a4')

  it('works like the wired one, and its strips carry its currents', () => {
    const wired = simulate(circuit(parts, ...DIVIDER))
    const sim = simulate(c)
    expect(sim.parts.l1.light).toBeCloseTo(wired.parts.l1.light, 4)
    const drawn = schematicOf(c)
    expect(simulate(drawn).parts.l1.light).toBeCloseTo(wired.parts.l1.light, 4)
    const list = Object.values(schematicSim(drawn, sim).wires)
    expect(Math.max(...list.map((w) => Math.abs(w.current)))).toBeCloseTo(-wired.parts.b1.current, 3)
  })

  it('is plugged in with three legs, two holes apart, and turns by half a turn', () => {
    const one = addToBoard(EMPTY_BOARD, 'potentiometer')
    const { holes } = one.parts[0]
    expect(new Set(holes!.map(stripOf)).size).toBe(3)
    expect([holes![1] - holes![0], holes![2] - holes![1]]).toEqual([2, 2])
    expect(turnOnBoard(one, 'v1').parts[0].holes).toEqual([...holes!].reverse())
    expect(moveOnBoard(one, 'v1', 60, 0).parts[0].holes![0]).toBe(holes![0] + 3)
    expect(parseCircuit(JSON.parse(JSON.stringify(one)))).toEqual(one)
  })

  it('may have its middle leg next to one of its ends', () => {
    const tied = plug(c, { part: 'v1', pin: 1 }, hole('c4'))
    expect(tied).not.toBe(c)
    expect(selfShorted(tied)).toEqual([])
    const ends = plug(plug(c, { part: 'v1', pin: 1 }, hole('d7')), { part: 'v1', pin: 2 }, hole('c4'))
    expect(selfShorted(ends)).toEqual(['v1'])
  })

  it('works with one free leg', () => {
    expect(looseParts({ ...c, wires: c.wires.filter((w) => w.id !== 'w4') })).toEqual([])
    expect(looseParts({ ...c, wires: c.wires.filter((w) => w.id !== 'w4' && w.id !== 'w1') })).toEqual(['b1', 'v1'])
  })
})

describe('potentiometer on the circuit board', () => {
  const parts = [b1, v1(0.7), l1]
  const plan = circuit(parts, ...DIVIDER)

  it('keeps its shape in every turn and never stands out over the edge', () => {
    let c = addToPcb(EMPTY_PCB, 'potentiometer')
    const b = c.pcb!
    const turns = new Set<Rotation>()
    for (let i = 0; i < 4; i++) {
      turns.add(turnOf(b, c.parts[0].pads!))
      for (const [dx, dy] of [[0, -500], [0, 500], [-500, 0], [500, 0]]) {
        const { pads } = moveOnPcb(c, 'v1', dx, dy).parts[0]
        const [first, , last] = pads!.map((p) => positionOf(b, p))
        // The knob stands behind the line between the ends, 19 away from it and 28 in every direction.
        const [ux, uy] = [Math.sign(last.x - first.x), Math.sign(last.y - first.y)]
        const body = { x: (first.x + last.x) / 2 + 19 * uy, y: (first.y + last.y) / 2 - 19 * ux }
        expect(Math.abs(body.x) + 28).toBeLessThanOrEqual(((b.cols - 1) / 2) * 20 + 28)
        expect(Math.abs(body.y) + 28).toBeLessThanOrEqual(((b.rows - 1) / 2) * 20 + 28)
      }
      expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
      c = turnOnPcb(c, 'v1')
    }
    expect(turns.size).toBe(4)
  })

  it('works once its pads are connected', () => {
    const c = pcb([13, 11, 2], parts, ['4 0', '8 5 180', '6 9 180'], '4,0 4,5', '6,4 6,9', '8,0 8,5', '8,5 10,5 10,10 2,10 2,9')
    expect(checkPcb(c, plan)).toMatchObject({ rats: [], bridges: [] })
    expect(simulate(c).parts.l1.light).toBeCloseTo(simulate(plan).parts.l1.light, 4)
    expect(looseOnPcb(c)).toEqual([])
  })
})

it('a chain of potentiometers and transistors always has a solution', () => {
  const t1 = part('t1', 'transistor')
  for (const knob of POSITIONS) {
    const c = circuit([b1, l1, t1, v1(knob, 1000), part('r1', 'resistor', { ohms: 1000 })],
      'b1.0 v1.2', 'v1.0 b1.1', 'v1.1 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1')
    expect(solve(c).ok).toBe(true)
    const { light } = simulate(c).parts.l1
    if (knob === 0) expect(light).toBeLessThan(0.001)
    if (knob === 1) expect(light).toBeGreaterThan(0.9)
  }
})
