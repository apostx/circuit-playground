import { describe, expect, it } from 'vitest'
import { removeWire } from '../circuit/edit'
import { tooClose } from '../circuit/geometry'
import { middle } from '../circuit/board'
import { advise } from '../ui/advice'
import { evaluate } from './evaluate'
import { solve } from './follow'
import { chapterOf, levels, stockLeft, type Level } from './levels'
import { solutions } from './solutions'
import { isStar, nextStar, starLevel, starOf, stars } from './stars'

const run = (l: Level, c = l.start) => evaluate(c, l.rows, l.plan, l.most)
/** Whoever knows how to do it with less has solved such a star, so hints only give a thought. */
const isLimited = (l: Level) => l.most?.wires !== undefined || l.most?.copper !== undefined

describe('stars', () => {
  it('belong to one level each, in the order of the map', () => {
    const places = stars.map((s) => levels.findIndex((l) => l.id === s.level))
    expect(places).not.toContain(-1)
    expect(places).toEqual([...new Set(places)].toSorted((a, b) => a - b))
    expect(new Set(stars.map((s) => chapterOf(levels.find((l) => l.id === s.level)!))).size).toBeGreaterThan(15)
  })

  for (const star of stars) {
    const { origin, level } = starLevel(star)
    it(`${level.id}: starts with a working circuit that does not win it, and can be won`, () => {
      expect(level.task.length).toBeLessThanOrEqual(56)
      expect(evaluate(level.start, origin.rows, origin.plan).passed).toBe(true)
      expect(run(level).passed).toBe(false)
      const designs = solutions[level.id](level)
      for (const c of designs) {
        expect(run(level, c)).toMatchObject({ passed: true, failure: null, safe: 'pass' })
        for (const p of c.parts) expect(stockLeft(level, c, p.type)).toBeGreaterThanOrEqual(0)
        for (const p of c.parts) for (const q of c.parts) if (p.id < q.id && !c.board && !c.pcb && level.start.parts.includes(p) && level.start.parts.includes(q)) expect(tooClose(p, q)).toBe(false)
        if (c.board) for (const p of c.parts.slice(1)) for (const q of c.parts.slice(1)) if (p.id < q.id && p.type !== 'meter' && q.type !== 'meter') expect(Math.hypot(middle(p.holes!).x - middle(q.holes!).x, middle(p.holes!).y - middle(q.holes!).y)).toBeGreaterThan(24)
        expect(isStar(star.level, c)).toBe(!star.rows)
      }
      expect(isStar(star.level, level.start)).toBe(false)
    })

    it(`${level.id}: hints help`, () => {
      if (!isLimited(level)) solve(level, level.start, 40)
      else {
        expect(run(level).failure?.reason).toBe('tooMany')
        const advice = advise(level, level.start, run(level))
        expect(advice.text).toMatch(/^[A-Z].*\.$/)
        expect(advice.hand).toBeUndefined()
      }
    })
  }

  it('go on with the own circuit, but only if that one works', () => {
    const level = levels.find((l) => l.id === 'rails')!
    const own = solutions.rails(level)[1]
    const star = starOf('rails')!
    expect(starLevel(star, own).level.start).toBe(own)
    expect(starLevel(star, removeWire(own, own.wires[0].id)).level.start).toEqual(starLevel(star).level.start)
    expect(isStar('rails', solutions.rails(level)[2])).toBe(true)
    expect(isStar('first-light', levels[0].start)).toBe(false)
  })

  it('follow each other', () => {
    const done = ['main-switch', 'night-light', 'rails', 'first-light']
    expect(nextStar(done, [], 'main-switch')?.level).toBe('night-light')
    expect(nextStar(done, ['night-light'], 'main-switch')?.level).toBe('rails')
    expect(nextStar(done, ['rails'], 'night-light')?.level).toBe('main-switch')
    expect(nextStar(done, ['main-switch', 'night-light'], 'rails')).toBeUndefined()
  })
})
