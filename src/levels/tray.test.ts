import { describe, expect, it } from 'vitest'
import { newPart, spare } from '../circuit/edit'
import type { Circuit } from '../circuit/types'
import { evaluate } from './evaluate'
import { levels, type Level } from './levels'
import { solutions } from './solutions'
import { starLevel, stars } from './stars'

/** A solution as somebody builds it who connects everything rightly, but leaves each part as it comes out of the tray. */
function asItComes(level: Level, design: Circuit): Circuit {
  const kept = [...level.start.parts.filter((p) => p.unmarked || p.tint), ...(level.tray ?? []), ...(level.plan?.parts ?? [])]
  const bench: Circuit = { parts: [...level.start.parts], wires: [] }
  const parts = design.parts.map((p) => {
    const here = level.start.parts.find((q) => q.id === p.id)
    const given = here ?? spare(bench, p.type, kept) ?? newPart(bench, p.type)
    if (!here) bench.parts.push(given)
    return { ...p, ohms: given.ohms, uf: given.uf, knob: given.knob ?? p.knob }
  })
  return { ...design, parts }
}

/** Here the problem is to find the right value, or to turn a knob. */
const CHOOSING = ['set-current', 'add-ohms', 'longer', 'weak-blue', 'fridge-alarm', 'board-dusk', 'too-early', 'click-to-tone', 'star-click-to-tone']

describe('the tray', () => {
  it('gives parts with which the right idea works at once, unless the value is the problem', () => {
    const all = [...levels, ...stars.map((s) => starLevel(s).level)]
    const stuck = all.filter((l) => solutions[l.id](l).every((design) => !evaluate(asItComes(l, design), l.rows, l.plan, l.most).passed))
    expect(stuck.map((l) => l.id)).toEqual(all.map((l) => l.id).filter((id) => CHOOSING.includes(id)))
  }, 60_000)

  it('only prepares parts that belong to the level', () => {
    for (const l of levels) for (const p of l.tray ?? []) expect(l.stock[p.type], l.id).toBeGreaterThan(l.start.parts.filter((q) => q.type === p.type).length)
  })
})
