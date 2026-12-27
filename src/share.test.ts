import { describe, expect, it } from 'vitest'
import { parseCircuit } from './circuit/edit'
import type { Circuit } from './circuit/types'
import { levels } from './levels/levels'
import { solutions } from './levels/solutions'
import { fromCode, toCode } from './share'

const plain = (value: unknown) => JSON.parse(JSON.stringify(value))
const code = (value: unknown) => toCode(value as Circuit)
const lamp = { id: 'l1', type: 'lamp', x: 0, y: 0, rot: 0 }

describe('links', () => {
  it('bring back every circuit of the levels, also with hidden faults', async () => {
    for (const level of levels) {
      for (const c of [level.start, solutions[level.id](level)[0]]) {
        const link = await toCode(c)
        expect(link).toMatch(/^[\w-]+$/)
        expect(link.length, level.id).toBeLessThan(1500)
        expect(await fromCode(link), level.id).toEqual(plain(parseCircuit(plain(c))))
      }
    }
  })

  it('bring nothing else', async () => {
    expect(await fromCode(await code({ parts: [lamp], wires: [] }))).toEqual({ parts: [lamp], wires: [] })
    const extra = await fromCode(await code({ parts: [{ ...lamp, html: '<b>', out: 'yes', closed: 1 }], wires: [] }))
    expect(extra).toEqual({ parts: [lamp], wires: [] })
    const bad = [
      { parts: [{ ...lamp, id: 'l1"><script>' }], wires: [] },
      { parts: [{ ...lamp, x: 1e9 }], wires: [] },
      { parts: [{ ...lamp, type: 'bomb' }], wires: [] },
      { parts: Array.from({ length: 500 }, (_, i) => ({ ...lamp, id: `l${i}` })), wires: [] },
      { parts: [lamp], wires: [{ id: 'w1', a: { part: 'l1', pin: 0 }, b: { part: 'l9', pin: 0 }, color: 0 }] },
      { parts: 'x'.repeat(5_000_000), wires: [] },
      null,
    ]
    for (const value of bad) expect(await fromCode(value ? await code(value) : 'bnVsbA'), JSON.stringify(value)?.slice(0, 60)).toBeNull()
    for (const text of ['', 'abc', '%%%', 'ő', 'A'.repeat(5000)]) expect(await fromCode(text), text).toBeNull()
  })
})
