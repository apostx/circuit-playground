import { describe, expect, it } from 'vitest'
import { removeWire } from '../circuit/edit'
import type { Circuit } from '../circuit/types'
import { toCode } from '../share'
import { evaluate } from './evaluate'
import { chapters, levels } from './levels'
import { fromPuzzle, toBreak, toPuzzle } from './puzzle'
import { solutions } from './solutions'
import { breakIt, dice } from './workshop'

const byId = (id: string) => levels.find((l) => l.id === id)!
const plain = (value: unknown) => JSON.parse(JSON.stringify(value))

describe('puzzles for a friend', () => {
  it.each(chapters)('arrive as they were sent, from every level of $title', async ({ levels }) => {
    for (const level of levels) {
      const start = breakIt(level, 1, dice(level.id.length)) ?? level.start
      const link = await toPuzzle(level.id, start)
      expect(link, level.id).toMatch(/^\d+\.[\w-]+$/)
      const job = await fromPuzzle(link)
      expect(job?.level).toBe(level.id)
      expect(plain(job!.start.parts), level.id).toEqual(plain(start.parts))
    }
  })

  it('bring nothing that does not belong to their level', async () => {
    const lamp = await toCode(byId('first-light').start)
    const board = await toCode(byId('strips').start)
    const tooMany: Circuit = { ...byId('first-light').start, parts: [1, 2, 3].map((n) => ({ id: `l${n}`, type: 'lamp', x: n * 100, y: 0, rot: 0 })) }
    expect(await fromPuzzle(`0.${lamp}`)).not.toBeNull()
    for (const code of ['', '0', '0.', `9999.${lamp}`, `x.${lamp}`, `0.${board}`, `0.${await toCode(tooMany)}`, '0.abc', `0.${lamp}.1`]) expect(await fromPuzzle(code), code).toBeNull()
  })

  it.each(chapters)('start from a circuit that works, on every level of $title', ({ levels }) => {
    for (const level of levels) expect(evaluate(toBreak(level, null), level.rows, level.plan).passed, level.id).toBe(true)
  })

  it('start from the own circuit when it works', () => {
    const level = byId('switch')
    const own = solutions.switch(level)[1]
    expect(toBreak(level, own)).toBe(own)
    expect(toBreak(level, removeWire(own, own.wires[0].id))).not.toBe(own)
    expect(toBreak(level, byId('strips').start)).toEqual(toBreak(level, null))
  })
})
