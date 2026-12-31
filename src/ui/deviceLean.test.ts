import { describe, expect, it } from 'vitest'
import { follower, slopeOf } from './deviceLean'

const degrees = (radians: number) => (radians * 180) / Math.PI

describe('the slope of the screen', () => {
  it('is found however the device is held', () => {
    // Flat on the table, and upright.
    expect(slopeOf(0, 0, 0)).toBeCloseTo(0)
    expect(slopeOf(90, 0, 0)).toBeCloseTo(0)
    expect(degrees(slopeOf(0, 30, 0))).toBeCloseTo(30)
    expect(degrees(slopeOf(0, -30, 0))).toBeCloseTo(-30)
    expect(degrees(slopeOf(45, 45, 0))).toBeCloseTo(30)
  })

  it('knows how the picture is turned', () => {
    // Turned to the left, the top of the device is on the left side of the picture. Its lower end goes down when beta grows.
    expect(degrees(slopeOf(30, 0, 90))).toBeCloseTo(30)
    expect(degrees(slopeOf(30, 0, 270))).toBeCloseTo(-30)
    expect(degrees(slopeOf(0, 30, 180))).toBeCloseTo(-30)
  })
})

/** Holds the device still until the measurements have settled. */
const hold = (follow: ReturnType<typeof follower>, beta: number, gamma: number, angle = 0) =>
  Array.from({ length: 30 }, () => follow(beta, gamma, angle)).at(-1)!

describe('following a device', () => {
  it('starts straight, however it is held', () => {
    for (const [beta, gamma] of [[0, 0], [40, 12], [60, -20], [10, 25]]) {
      const follow = follower()
      expect(follow(beta, gamma, 0)).toBe(0)
      expect(hold(follow, beta, gamma)).toBeCloseTo(0)
    }
  })

  it('needs only a small movement', () => {
    const follow = follower()
    follow(40, 5, 0)
    // The ball of a tube that lies flat reaches its contacts at a third.
    expect(hold(follow, 40, 27)).toBeGreaterThan(1 / 3)
    expect(hold(follow, 40, -17)).toBeLessThan(-1 / 3)
    expect(hold(follow, 40, 5)).toBeCloseTo(0)
  })

  it('stays calm in a trembling hand', () => {
    const follow = follower()
    follow(40, 0, 0)
    // Three degrees to and fro, many times per second.
    const seen = Array.from({ length: 200 }, (_, i) => follow(40 + 3 * Math.sin(i * 2.1), 3 * Math.sin(i * 1.7), 0))
    expect(Math.max(...seen.map(Math.abs))).toBeLessThan(0.08)
  })

  it('stands straight again when the picture turns', () => {
    const follow = follower()
    follow(50, 0, 0)
    expect(hold(follow, 20, 60)).toBeGreaterThan(0.8)
    // The device turns the picture, so that it is upright once more.
    expect(follow(20, 60, 90)).toBe(0)
    expect(hold(follow, 20, 60, 90)).toBeCloseTo(0)
    expect(hold(follow, 45, 60, 90)).toBeGreaterThan(0.3)
  })
})
