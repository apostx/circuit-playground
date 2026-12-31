import { describe, expect, it } from 'vitest'
import { board, part, pcb, wires } from '../levels/levels'
import { schematicOf } from './board'
import { flipPart, historyReducer, newPart, parseCircuit, startHistory, tap } from './edit'
import { partSim, simulate } from './simulate'
import { ballIn, facingOf, LEANS, setLean, type Lean } from './tilt'
import type { Circuit, Rotation } from './types'

const loop = (rot: Rotation): Circuit => ({
  parts: [part('b1', 'battery', -100, 0, 90), part('f1', 'tilt', 0, -100, rot, { lean: 0 }), part('l1', 'lamp', 100, 0, 90)], wires: wires('b1.0 f1.0', 'f1.1 l1.0', 'l1.1 b1.1'),
})
const lit = (c: Circuit) => (['left', 'level', 'right'] as Lean[]).filter((lean) => partSim(simulate(setLean(c, LEANS[lean])), 'l1').light > 0.5)

describe('a tilt switch', () => {
  it('closes when its contacts are at the lower end', () => {
    expect(lit(loop(0))).toEqual(['right'])
    expect(lit(loop(180))).toEqual(['left'])
    // Upright, it stays closed until it falls over. Upside down, it never closes.
    expect(lit(loop(90))).toEqual(['level'])
    expect(lit(loop(270))).toEqual([])
  })

  it('closes on the other side after it is turned around', () => {
    expect(lit(flipPart(loop(0), 'f1'))).toEqual(['left'])
  })

  it('has a ball that rolls', () => {
    const c = loop(0)
    const at = [-1, -0.2, 0, 0.2, 0.3, 0.34, 1].map((lean) => ballIn(c, { ...c.parts[1], lean }))
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(at[0]).toBe(-1)
    expect(at[2]).toBe(0)
    // 27° are not enough, 31° are.
    expect(at[4]).toBeLessThan(1)
    expect(at[5]).toBe(1)
    expect(simulate(setLean(c, 1)).parts.f1.ball).toBe(1)
  })

  it('lies on a board as its legs do', () => {
    const plugged = (holes: string) => board(loop(0).parts, ['+1 -1', holes, 'c9 c12'], '-12 a12')
    const facing = (c: Circuit) => facingOf(c, c.parts[1])
    expect(['c4 c7', 'c7 c4', 'd4 g4', 'g4 d4', 'c4 d7'].map((holes) => facing(plugged(holes)))).toEqual([0, 180, 90, 270, 0])
    expect(schematicOf(plugged('c7 c4')).parts[1].rot).toBe(180)
    const soldered = pcb([13, 11], loop(0).parts, ['4 0', '8 4 180', '6 8'])
    expect(facing(soldered)).toBe(180)
  })
})

describe('leaning', () => {
  it('is the same for all tilt switches', () => {
    const c = loop(0)
    const two: Circuit = { ...c, parts: [...c.parts, { ...part('f2', 'tilt', 0, 100, 180, { lean: 0 }) }] }
    expect(tap(two, 'f2')!.parts.filter((p) => p.type === 'tilt').map((p) => p.lean)).toEqual([LEANS.right, LEANS.right])
    expect(newPart(setLean(c, -1), 'tilt').lean).toBe(-1)
    // A part from the tray of a level comes with a lean of its own.
    const h = historyReducer(startHistory(setLean(c, LEANS.left)), { type: 'edit', circuit: two })
    expect(h.present.parts.filter((p) => p.type === 'tilt').map((p) => p.lean)).toEqual([LEANS.left, LEANS.left])
  })

  it('goes on with every tap: right, left, straight', () => {
    let c = loop(0)
    const seen = [1, 2, 3].map(() => (c = tap(c, 'f1')!).parts[1].lean)
    expect(seen).toEqual([LEANS.right, LEANS.left, LEANS.level])
  })

  it('survives saving, and nothing else gets in', () => {
    expect(parseCircuit(JSON.parse(JSON.stringify(setLean(loop(0), 0.4))))!.parts[1].lean).toBe(0.4)
    for (const lean of [undefined, null, 2, 'x']) expect(parseCircuit(JSON.parse(JSON.stringify({ ...loop(0), parts: loop(0).parts.map((p) => (p.id === 'f1' ? { ...p, lean } : p)) })))).toBeNull()
  })
})
