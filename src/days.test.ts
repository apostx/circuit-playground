import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dailyJob } from './levels/daily'
import { evaluate } from './levels/evaluate'
import { solve } from './levels/follow'
import { levels } from './levels/levels'
import { levelOf } from './levels/workshop'
import { dayOf, loadDays, rowOf, saveDay, weekOf } from './days'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
beforeEach(() => store.clear())

describe('days', () => {
  it('change at midnight, also when the clocks change', () => {
    expect(dayOf(new Date(2027, 0, 6, 0, 0))).toBe(dayOf(new Date(2027, 0, 6, 23, 59)))
    expect(dayOf(new Date(2027, 0, 7, 0, 0))).toBe(dayOf(new Date(2027, 0, 6)) + 1)
    const year = Array.from({ length: 366 }, (_, i) => dayOf(new Date(2027, 0, 1 + i, 1)))
    expect(year.every((d, i) => d === year[0] + i)).toBe(true)
  })

  it('make weeks from Monday to Sunday', () => {
    for (let i = 0; i < 20; i++) {
      const date = new Date(2027, 1, 1 + i)
      const week = weekOf(dayOf(date))
      expect(week[(date.getDay() + 6) % 7]).toBe(dayOf(date))
      expect(week).toHaveLength(7)
    }
  })

  it('count in a row, and yesterday still holds', () => {
    expect(rowOf([], 10)).toBe(0)
    expect(rowOf([8, 9, 10], 10)).toBe(3)
    expect(rowOf([8, 9], 10)).toBe(2)
    expect(rowOf([7, 8], 10)).toBe(0)
    expect(rowOf([5, 6, 8, 9, 10], 10)).toBe(3)
  })

  it('are kept once, and damaged ones are ignored', () => {
    for (const d of [5, 7, 5]) saveDay(d)
    expect(loadDays()).toEqual([5, 7])
    store.set('circuit-playground:days', '{"a":1}')
    expect(loadDays()).toEqual([])
    store.set('circuit-playground:days', '[1,"2",null,3]')
    expect(loadDays()).toEqual([1, 3])
  })
})

describe('the circuit of the day', () => {
  const some = levels.slice(0, 30).map((l) => l.id)
  const all = levels.map((l) => l.id)

  it('is the same all day, and another one tomorrow', () => {
    expect(dailyJob(20000, some)).toEqual(dailyJob(20000, some))
    const levelsSeen = new Set(Array.from({ length: 28 }, (_, i) => dailyJob(20000 + i, all).level))
    expect(levelsSeen.size).toBeGreaterThan(18)
  })

  it('is broken, and hints repair it', () => {
    for (let i = 0; i < 28; i++) {
      const job = dailyJob(20000 + i, i % 2 ? some : all)
      const { origin, level } = levelOf(job, 'today')
      expect(evaluate(job.start, level.rows, level.plan).passed).toBe(false)
      solve(origin, job.start, 60)
    }
  })

  it('exists for somebody who has solved nothing yet', () => {
    expect(levels.some((l) => l.id === dailyJob(20001, []).level)).toBe(true)
  })
})
