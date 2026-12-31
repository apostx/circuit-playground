import { expect, it } from 'vitest'
import { evaluate } from './evaluate'
import { levels } from './levels'
import { solutions } from './solutions'
import { atWork, otherWay } from './ways'

it('shows another way for many levels, and it always works', () => {
  let count = 0
  for (const level of levels) {
    const designs = solutions[level.id](level)
    for (const mine of designs) {
      const other = otherWay(level, mine)
      if (!other) continue
      expect(evaluate(other, level.rows, level.plan).passed, level.id).toBe(true)
      expect(evaluate(atWork(level, other), level.rows, level.plan).passed, level.id).toBe(true)
    }
    if (otherWay(level, designs[0])) count++
  }
  expect(count).toBeGreaterThan(40)
})

it('shows nothing when only a value differs, or when there is a single design', () => {
  const level = (id: string) => levels.find((l) => l.id === id)!
  const [first, second] = solutions['save-led'](level('save-led'))
  expect(second).not.toEqual(first)
  expect(otherWay(level('save-led'), first)).toBeNull()
  expect(otherWay(level('series'), solutions.series(level('series'))[0])).toBeNull()
})

it('has an answer for a learner with a design of their own', () => {
  const level = levels.find((l) => l.id === 'both')!
  const [first, second] = solutions.both(level)
  expect(otherWay(level, second)!.wires.length).toBe(first.wires.length)
  expect(otherWay(level, first)!.wires.length).toBe(second.wires.length)
})
