import { encode } from 'uqr'
import { describe, expect, it } from 'vitest'
import { levels } from './levels/levels'
import { stars } from './levels/stars'
import { NUMBERS } from './levels/numbers'
import { fromProgress, news, toProgress } from './progress'

const ids = levels.map((l) => l.id)

describe('links with progress', () => {
  it('know every level by one fixed number', () => {
    expect(ids.filter((id) => !NUMBERS.includes(id)), 'Add new levels to the end of numbers.ts').toEqual([])
    expect(new Set(NUMBERS).size).toBe(NUMBERS.length)
    // These are in links that people already have.
    expect([NUMBERS[0], NUMBERS[50], NUMBERS[115]]).toEqual(['first-light', 'stop-and-go', 'pcb-burglar'])
  })

  it('bring back what went in', () => {
    for (const done of [[], ['first-light'], ids.slice(0, 40), ids.filter((_, i) => i % 3 === 0), ids]) {
      const won = stars.map((s) => s.level).filter((id) => done.includes(id))
      const back = fromProgress(toProgress({ done, repairs: done.length, stars: won }))!
      expect(back.done.sort()).toEqual([...done].sort())
      expect(back.stars.sort()).toEqual(won.sort())
      expect(back.repairs).toBe(done.length)
    }
  })

  it('stay short enough for a coarse picture', () => {
    const link = `https://apostx.github.io/circuit-playground/#progress-${toProgress({ done: ids, repairs: 99_999, stars: stars.map((s) => s.level) })}`
    // 45 squares and the margin still leave more than four pixels for each on a small upright phone.
    expect(encode(link, { ecc: 'M' }).version).toBeLessThanOrEqual(7)
  })

  it('bring nothing else', () => {
    for (const code of ['', 'abc', '<b>.1', 'A.', 'A.-1', `${'_'.repeat(500)}.1`, 'A.1.', 'A.1.B.C']) expect(fromProgress(code), code).toBeNull()
    expect(fromProgress('_'.repeat(200) + '.7')).toEqual({ done: [...NUMBERS], repairs: 7, stars: [] })
    // Links from before there were stars.
    expect(fromProgress('B.3')).toEqual({ done: ['first-light'], repairs: 3, stars: [] })
  })

  it('only add', () => {
    const here = { done: ['first-light', 'switch'], repairs: 5, stars: ['rails'] }
    expect(news({ done: ['switch'], repairs: 2, stars: ['rails'] }, here)).toBeNull()
    expect(news({ done: ['switch', 'full-loop'], repairs: 2, stars: [] }, here)).toEqual({ done: ['full-loop'], repairs: 5, stars: [] })
    expect(news({ done: [], repairs: 9, stars: ['board-led'] }, here)).toEqual({ done: [], repairs: 9, stars: ['board-led'] })
  })
})
