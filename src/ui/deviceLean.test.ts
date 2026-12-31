import { expect, it } from 'vitest'
import { leanFrom } from './deviceLean'

const DEGREES = 90

it('leans with a device, however it is held', () => {
  // Flat on the table, and held upright.
  expect(leanFrom(0, 0, 0)).toBeCloseTo(0)
  expect(leanFrom(90, 0, 0)).toBeCloseTo(0)
  // The right side goes down by 30°, and that counts for more.
  expect(leanFrom(0, 30, 0) * DEGREES).toBeCloseTo(48)
  expect(leanFrom(0, -30, 0) * DEGREES).toBeCloseTo(-48)
  expect(leanFrom(45, 45, 0) * DEGREES).toBeCloseTo(48)
  expect(leanFrom(0, 80, 0)).toBe(1)
})

it('knows how the screen is turned', () => {
  // Turned to the left, the top of the device is on the left side of the screen. Its lower end goes down when beta grows.
  expect(leanFrom(30, 0, 90) * DEGREES).toBeCloseTo(48)
  expect(leanFrom(30, 0, 270) * DEGREES).toBeCloseTo(-48)
  expect(leanFrom(0, 30, 180) * DEGREES).toBeCloseTo(-48)
})
