import { describe, expect, it } from 'vitest'
import { evaluate } from '../levels/evaluate'
import { board, levels, part, wires } from '../levels/levels'
import { extra, more, solutions } from '../levels/solutions'
import { fromCode, toCode } from '../share'
import { addToBoard, canPlug, jump, moveOnBoard, plug, turnOnBoard } from './board'
import { flipPart, parseCircuit } from './edit'
import { colOf, hole, holePosition, holesUnder } from './holes'
import { simulate } from './simulate'
import { DISPLAY, EMPTY_BOARD, SEGMENTS, SIGNS, type Circuit } from './types'

const [b1, n1] = [part('b1', 'battery', -200, 0, 90), part('n1', 'display', 60, 0)]
const showing = (sign: string): Circuit => ({ parts: [b1, n1], wires: wires('n1.2 b1.1', ...[...SIGNS[sign]].map((bar) => `b1.0 n1.${DISPLAY[bar]}`)) })
const litOf = (c: Circuit) => SEGMENTS.filter((_, i) => simulate(c).parts.n1.segments[i] > 0.1).join('')
const level = (id: string) => levels.find((l) => l.id === id)!
const failure = (id: string, c: Circuit) => evaluate(c, level(id).rows, level(id).plan).failure

describe('number displays', () => {
  it('lights up exactly the bars that are connected, all equally bright', () => {
    for (const [sign, bars] of Object.entries(SIGNS)) expect(litOf(showing(sign)), sign).toBe(bars)
    const bright = [1, 8].map((n) => simulate(showing(String(n))).parts.n1)
    expect(bright[1].segments[1]).toBeCloseTo(bright[0].segments[1], 1)
    expect(bright[1].segments[1]).toBeGreaterThan(0.8)
    expect(bright[1].current).toBeCloseTo((7 / 2) * bright[0].current, 2)
  })

  it('stays dark the wrong way round, and smokes with too much voltage', () => {
    const backwards: Circuit = { parts: [b1, n1], wires: wires('n1.2 b1.0', 'b1.1 n1.3') }
    expect(simulate(backwards).parts.n1).toMatchObject({ reversed: true, over: false })
    expect(litOf(backwards)).toBe('')
    expect(simulate(backwards).status).toBe('blocked')
    const twice: Circuit = { parts: [b1, { ...b1, id: 'b2' }, n1], wires: wires('n1.2 b1.1', 'b1.0 b2.1', 'b2.0 n1.3') }
    expect(simulate(twice).status).toBe('overload')
    expect(litOf(twice)).toBe('')
  })

  it('stands across the trench of a breadboard and covers holes there', () => {
    const c = addToBoard(EMPTY_BOARD, 'display')
    const { holes, id } = c.parts[0]
    expect(new Set(holes!.map((h) => holePosition(h).y))).toEqual(new Set([-30, 90]))
    const [under] = holesUnder('display', holes!)
    expect(canPlug({ ...c, wires: [] }, { part: id, pin: 0 }, hole('j1'))).toBe(false)
    expect(jump(c, under, hole('a1'))).toBe(c)
    expect(plug(c, { part: id, pin: 3 }, hole('j14'))).toBe(c)
    // It moves along the trench only, and turns on the spot.
    const moved = moveOnBoard(c, id, 60, 90).parts[0].holes!
    expect(moved.map((h, i) => colOf(h) - colOf(holes![i]))).toEqual(Array(8).fill(3))
    expect(new Set(turnOnBoard(c, id).parts[0].holes)).toEqual(new Set(holes))
    expect(turnOnBoard(c, id).parts[0].holes![0]).toBe(holes![4])
    expect(flipPart(c, id)).toBe(c)
    // What is plugged in on its way stays where it is.
    const blocked = jump(c, hole('d14'), hole('e13'))
    expect(moveOnBoard(blocked, id, 400, 0).parts[0].holes!.every((h) => colOf(h) < 12)).toBe(true)
  })

  it('travels in links, and legs in impossible holes are refused', async () => {
    const c = board([b1, n1], ['+1 -1', 'h5 h6 h7 h8 c8 c7 c6 c5'], '-7 j7')
    expect(await fromCode(await toCode(c))).toMatchObject({ parts: [{}, { holes: c.parts[1].holes }] })
    expect(parseCircuit(board([b1, n1], ['+1 -1', 'g5 g6 g7 g8 b8 b7 b6 b5']))).toBeNull()
    expect(parseCircuit(board([b1, n1], ['+1 -1', 'h5 h6 h7 h9 c8 c7 c6 c5']))).toBeNull()
  })
})

describe('what goes wrong with a number display', () => {
  it('names bars that are missing or too many', () => {
    const { start } = level('two-or-three')
    expect(failure('two-or-three', start)).toEqual({ row: 0, reason: 'manyBars' })
    expect(failure('two-or-three', showing('7'))).toEqual({ row: 0, reason: 'fewBars' })
    expect(failure('two-or-three', { ...start, wires: [] })).toEqual({ row: 0, reason: 'gap' })
    expect(failure('two-or-three', { ...start, wires: wires('b1.0 n1.2', 'b1.1 n1.3') })).toEqual({ row: 0, reason: 'minusLeg' })
  })

  it('needs the diode between two digits', () => {
    const { start } = level('one-to-seven')
    const buttons = [extra('p1', 'button'), extra('p2', 'button')]
    const common = ['b1.0 p1.0', 'b1.0 p2.0', 'p1.1 n1.4', 'n1.4 n1.3', 'p2.1 n1.5']
    const check = (c: Circuit) => evaluate(c, level('two-digits').rows).failure
    expect(check(more(start, buttons, ...common))).toEqual({ row: 1, reason: 'fewBars' })
    // With a wire, the 1 gets the third bar as well.
    expect(check(more(start, buttons, ...common, 'p2.1 p1.1'))).toMatchObject({ reason: expect.stringMatching(/Bars/) })
    expect(check(more(start, [...buttons, extra('g1', 'diode')], ...common, 'p2.1 g1.0', 'g1.1 p1.1'))).toBeNull()
    expect(check(more(start, [...buttons, extra('g1', 'diode')], ...common, 'p2.1 g1.1', 'g1.0 p1.1'))).not.toBeNull()
  })

  it('has one layout for the circuit board that fits', () => {
    const l = level('pcb-cold-hot')
    const [design] = solutions['pcb-cold-hot'](l)
    expect(evaluate(design, l.rows, l.plan)).toMatchObject({ passed: true, layout: { connected: 'pass', apart: 'pass' } })
  })
})
