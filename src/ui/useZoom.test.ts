import { describe, expect, it } from 'vitest'
import { part, zoomBy, type Zoom } from './useZoom'

const whole = { x: -400, y: -200, width: 800, height: 400 }
const middle = { x: 0.5, y: 0.5 }
/** What lies at a place of the bench, given as a share of its size. */
const under = (zoom: Zoom | null, at: { x: number; y: number }) => {
  const box = part(whole, zoom)
  return { x: box.x + at.x * box.width, y: box.y + at.y * box.height }
}

describe('enlarging', () => {
  it('keeps what is under the fingers', () => {
    const at = { x: 0.3, y: 0.6 }
    const once = zoomBy(whole, null, 2, at)
    expect(part(whole, once)).toMatchObject({ width: 400, height: 200 })
    expect(under(once, at)).toEqual(under(null, at))
    const twice = zoomBy(whole, once, 1.5, { x: 0.8, y: 0.4 })
    expect(under(twice, { x: 0.8, y: 0.4 }).x).toBeCloseTo(under(once, { x: 0.8, y: 0.4 }).x)
  })

  it('takes it along when the fingers move', () => {
    const start = zoomBy(whole, null, 3, middle)
    const moved = zoomBy(whole, start, 1, middle, { x: 0.6, y: 0.45 })
    expect(under(moved, { x: 0.6, y: 0.45 }).x).toBeCloseTo(under(start, middle).x)
    expect(under(moved, { x: 0.6, y: 0.45 }).y).toBeCloseTo(under(start, middle).y)
  })

  it('never leaves the bench, and has an end', () => {
    const far = zoomBy(whole, zoomBy(whole, null, 2, middle), 1, { x: 0, y: 0 }, { x: 5, y: 5 })
    expect(part(whole, far)).toEqual({ x: -400, y: -200, width: 400, height: 200 })
    expect(zoomBy(whole, null, 100, middle)!.by).toBe(5)
  })

  it('goes back to the whole bench', () => {
    expect(zoomBy(whole, null, 0.5, middle)).toBeNull()
    expect(zoomBy(whole, zoomBy(whole, null, 2, middle), 0.505, middle)).toBeNull()
    expect(part(whole, null)).toBe(whole)
  })

  it('stays inside when the bench changes its size', () => {
    const zoom = zoomBy(whole, null, 2, { x: 1, y: 1 })
    const small = { x: -100, y: -100, width: 200, height: 200 }
    const box = part(small, zoom)
    expect(box.x + box.width).toBeLessThanOrEqual(100)
    expect(box.y + box.height).toBeLessThanOrEqual(100)
  })
})
