import { describe, expect, it } from 'vitest'
import { board, pcb, wires } from '../levels/levels'
import { addToBoard, schematicOf, schematicSim } from './board'
import { historyReducer, newPart, parseCircuit, press, setShine, startHistory, tap, updatePart } from './edit'
import { readingOf } from './meter'
import { addToPcb } from './pcb'
import { simulate } from './simulate'
import { EMPTY, EMPTY_BOARD, EMPTY_PCB, SENSOR_OHMS, sensorOhms, type Circuit, type Part, type PartType } from './types'

const part = (id: string, type: PartType, extra: Partial<Part> = {}): Part => ({ id, type, x: 0, y: 0, rot: 0, ...extra })
const circuit = (parts: Part[], ...list: string[]): Circuit => ({ parts, wires: wires(...list) })
const o1 = (shine: number) => part('o1', 'sensor', { shine })
const [b1, d1] = [part('b1', 'battery'), part('d1', 'led')]
const LOOP = ['b1.0 o1.0', 'o1.1 d1.0', 'd1.1 b1.1']
const STEPS = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]

describe('light sensor', () => {
  it('has less resistance the more light falls on it', () => {
    const ohms = STEPS.map((shine) => sensorOhms(o1(shine)))
    expect(ohms).toEqual([...new Set(ohms)].sort((a, b) => b - a))
    expect(ohms[0]).toBe(SENSOR_OHMS.dark)
    expect(ohms.at(-1)).toBe(SENSOR_OHMS.bright)
    const light = STEPS.map((shine) => simulate(circuit([b1, o1(shine), d1], ...LOOP)).parts.d1.light)
    expect(light).toEqual(light.toSorted((a, b) => a - b))
    expect(light[0]).toBeLessThan(0.01)
    expect(light.at(-1)).toBeGreaterThan(0.9)
  })

  it('shows the multimeter the same resistance as the page', () => {
    const measured = (shine: number) => {
      const c = circuit([o1(shine), part('m1', 'meter', { mode: 'Ω' })], 'o1.0 m1.0', 'o1.1 m1.1')
      return readingOf(c.parts[1], simulate(c).parts.m1)
    }
    expect([1, 0.5, 0].map(measured)).toEqual(['100 Ω', '3.2 kΩ', '100 kΩ'])
  })

  it('works the same both ways round and never overheats', () => {
    const flipped = simulate(circuit([b1, o1(1), d1], 'b1.0 o1.1', 'o1.0 d1.0', 'd1.1 b1.1'))
    expect(flipped.parts.d1.light).toBeCloseTo(simulate(circuit([b1, o1(1), d1], ...LOOP)).parts.d1.light, 9)
    const alone = simulate(circuit([b1, o1(1)], 'b1.0 o1.0', 'o1.1 b1.1'))
    expect(alone).toMatchObject({ status: 'closed', parts: { o1: { over: false } } })
  })

  it('is not a gap in the circuit when it is dark', () => {
    expect(simulate(circuit([b1, o1(0), d1], ...LOOP)).status).toBe('blocked')
    expect(simulate(circuit([b1, o1(0), d1], ...LOOP.slice(1))).status).toBe('open')
    expect(simulate(circuit([b1, o1(1), d1], ...LOOP)).status).toBe('closed')
  })

  it('goes dark and bright with a tap, from wherever the slider stands', () => {
    const c = { ...EMPTY, parts: [newPart(EMPTY, 'sensor')] }
    const shine = (d: Circuit | null) => d?.parts[0].shine
    expect(shine(c)).toBe(1)
    expect(shine(tap(c, 'o1'))).toBe(0)
    expect(shine(tap(tap(c, 'o1')!, 'o1'))).toBe(1)
    expect(shine(tap(setShine(c, 'o1', 0.3), 'o1'))).toBe(1)
    expect(shine(setShine(c, 'o1', 0.337))).toBe(0.34)
    expect(shine(setShine(c, 'o1', 7))).toBe(1)
    expect(setShine(c, 'o1', 1)).toBe(c)
  })

  it('leaves parts alone that a tap only selects', () => {
    const c = circuit([b1, d1, part('p1', 'button'), part('s1', 'switch', { closed: false })])
    expect(['b1', 'd1', 'p1', 'nothing'].map((id) => tap(c, id))).toEqual([null, null, null, null])
    expect(tap(c, 's1')?.parts[3].closed).toBe(true)
  })

  it('lets go of a pressed button when the light changes', () => {
    const c = press(circuit([o1(1), part('p1', 'button')]), 'p1')
    expect(setShine(c, 'o1', 0.2).parts[1].closed).toBeUndefined()
  })

  it('keeps the light when a change of the circuit is undone', () => {
    const before = circuit([b1, o1(1), d1], ...LOOP)
    const cut = { ...before, wires: before.wires.slice(1) }
    let h = historyReducer(startHistory(before), { type: 'edit', circuit: cut })
    h = historyReducer(h, { type: 'operate', circuit: tap(cut, 'o1')! })
    h = historyReducer(h, { type: 'undo' })
    expect(h.present.wires).toEqual(before.wires)
    expect(h.present.parts).toEqual([b1, o1(0), d1])
  })

  it('rejects saved circuits without a sensible light', () => {
    const c = circuit([o1(0.4)])
    expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
    for (const shine of [undefined, null, 'bright', -0.1, 1.1]) expect(parseCircuit(updatePart(c, 'o1', (p) => ({ ...p, shine: shine as number })))).toBeNull()
  })

  it('works on both kinds of boards', () => {
    const parts = (shine: number) => [b1, o1(shine), d1]
    const table = simulate(circuit(parts(1), ...LOOP)).parts.d1.light
    const onBoard = (shine: number) => board(parts(shine), ['+1 -1', 'c5 c8', 'd8 d10'], '+5 a5', 'a10 -10')
    const onPcb = (shine: number) => pcb([13, 6], parts(shine), ['4 0', '4 4', '8 2 1'], '4,0 4,4', '8,0 11,0 11,5 8,5')
    expect(simulate(onBoard(1)).parts.d1.light).toBeCloseTo(table, 3)
    expect(simulate(onBoard(0)).parts.d1.light).toBeLessThan(0.01)
    const drawn = schematicOf(onBoard(0.5))
    expect(drawn.parts.find((p) => p.id === 'o1')?.shine).toBe(0.5)
    expect(schematicSim(drawn, simulate(onBoard(0.5))).parts.d1.light).toBeGreaterThan(0.02)
    expect(onPcb(1).parts[1].pads).toHaveLength(2)
    expect(addToBoard(EMPTY_BOARD, 'sensor')?.parts[0].holes).toHaveLength(2)
    expect(addToPcb(EMPTY_PCB, 'sensor')?.parts[0].pads).toHaveLength(2)
  })
})
