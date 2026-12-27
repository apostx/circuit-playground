import { describe, expect, it } from 'vitest'
import { evaluate } from '../levels/evaluate'
import { levels, part, wires } from '../levels/levels'
import { extra, more, solutions } from '../levels/solutions'
import { addToBoard } from './board'
import { Engine } from './engine'
import { hole, holePosition, holesUnder } from './holes'
import { partSim, simulate } from './simulate'
import { EMPTY_BOARD, TIMER, type Circuit } from './types'

const level = (id: string) => levels.find((l) => l.id === id)!
const solved = (id: string) => solutions[id](level(id))[0]
const [b1, u1] = [part('b1', 'battery', -200, 0, 90), part('u1', 'timer', 0, 0)]
/** The voltages at `start` and `stop` come from a knob, so nothing happens by itself. */
const knob = (at: number): Circuit => ({
  parts: [b1, u1, part('v1', 'potentiometer', 200, 0, 0, { ohms: 1000, knob: at })],
  wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'b1.0 v1.2', 'b1.1 v1.0', 'v1.1 u1.1', 'v1.1 u1.5'),
})
const run = (c: Circuit, seconds = 0.1) => {
  const engine = new Engine(c)
  engine.run(seconds)
  return engine
}

describe('timer chip', () => {
  it('turns on below one third and off above two thirds, and remembers in between', () => {
    const engine = run(knob(0.5))
    const turn = (at: number) => (engine.load(knob(at)), engine.run(0.02), partSim(engine.sim, 'u1').pulled)
    expect([0.5, 0.3, 0.5, 0.6, 0.7, 0.5, 0.35, 0.3].map(turn)).toEqual([false, true, true, true, false, false, false, true])
    expect(partSim(engine.sim, 'u1').levels[TIMER.tune]).toBeCloseTo(2 / 3, 2)
  })

  it('takes as long as the resistor and the capacitor say', () => {
    const c = solved('first-chip')
    const { rate } = run(c, 5)
    // 0.69 · R · C for each half, and a little more, because the LED takes some of the voltage.
    expect(1 / rate!).toBeGreaterThan(1.39 * 220 * 2.2e-3)
    expect(1 / rate!).toBeLessThan(1.7 * 220 * 2.2e-3)
  })

  it('needs power the right way round, and smokes when its out leg is shorted', () => {
    expect(partSim(run({ ...knob(0), wires: knob(0).wires.slice(1) }).sim, 'u1').levels).toEqual([])
    const backwards = run({ ...knob(0.1), wires: wires('b1.1 u1.7', 'b1.0 u1.0') }).sim
    expect(partSim(backwards, 'u1')).toMatchObject({ pulled: false, reversed: true, over: false })
    const shorted = run({ ...knob(0), wires: [...knob(0).wires, ...wires('u1.2 b1.1').map((w) => ({ ...w, id: 'w9' }))] }, 0.5).sim
    expect(shorted.status).toBe('overload')
    expect(partSim(shorted, 'u1').over).toBe(true)
  })

  it('stops while reset is at −, and the current adds up', () => {
    const base = knob(0.1)
    expect(partSim(run(base).sim, 'u1').pulled).toBe(true)
    const stopped = run({ ...base, wires: [...base.wires, ...wires('u1.3 b1.1').map((w) => ({ ...w, id: 'w9' }))] }).sim
    expect(partSim(stopped, 'u1').pulled).toBe(false)
    const { pins } = simulate(base).parts.u1
    expect(pins.reduce((sum, i) => sum + i, 0)).toBeCloseTo(0, 9)
  })

  it('sits across the trench of a breadboard and covers no holes', () => {
    const { holes } = addToBoard(EMPTY_BOARD, 'timer').parts[0]
    expect(new Set(holes!.map((h) => holePosition(h).y))).toEqual(new Set([10, 50]))
    expect(holesUnder('timer', holes!)).toEqual([])
  })
})

describe('what goes wrong with a timer chip', () => {
  const failure = (id: string, c: Circuit) => evaluate(c, level(id).rows, level(id).plan).failure

  it('explains lights that do not blink', () => {
    const { start } = level('first-chip')
    expect(failure('first-chip', start)).toEqual({ row: 0, reason: 'noBlink' })
    // Filled by the battery instead of the chip, the capacitor stays full.
    expect(failure('first-chip', more(start, [extra('r2', 'resistor')], 'b1.0 r2.0', 'r2.1 u1.5'))).toEqual({ row: 0, reason: 'noBlink' })
  })

  it('needs the second LED between + and out', () => {
    const { start } = level('take-turns-chip')
    const parts = [extra('r3', 'resistor'), extra('d2', 'led')]
    expect(failure('take-turns-chip', more(start, parts, 'u1.2 r3.0', 'r3.1 d2.0', 'd2.1 b1.1'))).toEqual({ row: 0, reason: 'together' })
  })

  it('needs the empty leg to work more than once', () => {
    const design = solved('stairway-light')
    const once = { ...design, wires: design.wires.filter((w) => !(w.a.pin === hole('d7') && w.b.pin === hole('d8'))) }
    expect(once.wires).toHaveLength(design.wires.length - 1)
    expect(failure('stairway-light', once)).toEqual({ row: 2, reason: 'tooShort' })
  })
})
