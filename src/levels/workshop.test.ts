import { describe, expect, it } from 'vitest'
import { parseCircuit } from '../circuit/edit'
import { tooClose } from '../circuit/geometry'
import { evaluate } from './evaluate'
import { solve } from './follow'
import { levels, stockLeft } from './levels'
import { breakIt, dice, isHidden, levelOf, newJob } from './workshop'

/** How often every level is broken. */
const ROUNDS = 4

describe('repairs', () => {
  it.each(levels)('of $id are broken, and hints lead to a repaired circuit', (l) => {
    for (let round = 0; round < ROUNDS; round++) {
      const start = breakIt(l, 1 + (round % 3), dice(l.id.length + 100 * round), round === 3)
      if (!start) continue
      const { origin, level } = levelOf({ level: l.id, start })
      expect(origin).toBe(l)
      expect(parseCircuit(JSON.parse(JSON.stringify(start)))).toEqual(JSON.parse(JSON.stringify(start)))
      expect(evaluate(start, level.rows, level.plan).passed).toBe(false)
      if (!start.board && !start.pcb) for (const p of start.parts) for (const q of start.parts) if (p !== q) expect(tooClose(p, q), `${p.id} ${q.id}`).toBe(false)
      for (const p of start.parts) expect(stockLeft(level, start, p.type)).toBeGreaterThanOrEqual(0)
      solve(origin, start, 30)
    }
  })

  it('come from solved levels, and never twice in a row from the same one', () => {
    const done = levels.slice(8, 40).map((l) => l.id)
    let last: string | undefined
    for (let i = 0; i < 60; i++) {
      const { level } = newJob(done, i, last, dice(i))
      expect(done).toContain(level)
      expect(level).not.toBe(last)
      last = level
    }
  })

  it('are there for beginners too, without faults that cannot be seen', () => {
    for (let i = 0; i < 40; i++) {
      const { level, start } = newJob([], 0, undefined, dice(i))
      expect(levels.slice(0, 4).map((l) => l.id)).toContain(level)
      expect(isHidden(start)).toBe(false)
    }
  })

  it('bring a multimeter when the fault is hidden', () => {
    const l = levels.find((l) => l.id === 'switch')!
    const start = breakIt(l, 1, dice(3), true)!
    expect(isHidden(start)).toBe(true)
    expect(levelOf({ level: l.id, start }).level.stock.meter).toBe(1)
  })
})
