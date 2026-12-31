import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Box } from '../circuit/geometry'
import type { Point } from '../circuit/types'

/** How far a bench can be enlarged. */
const MOST = 5
/** One notch of a mouse wheel is 100. */
const PER_WHEEL = 0.002
const PER_KEY = 1.4
/** Below this, nobody sees a difference to the whole bench. */
const BARELY = 1.03
/** Pixels that a finger may tremble before it moves the bench. */
const STILL = 8

/** What of the bench is shown: how much larger than usual, and the middle in circuit units. */
export interface Zoom {
  by: number
  at: Point
}

/** The visible part of a bench, which never leaves it. */
export function part(whole: Box, zoom: Zoom | null): Box {
  if (!zoom) return whole
  const [width, height] = [whole.width / zoom.by, whole.height / zoom.by]
  const inside = (v: number, from: number, room: number) => Math.max(from, Math.min(from + room, v))
  return { x: inside(zoom.at.x - width / 2, whole.x, whole.width - width), y: inside(zoom.at.y - height / 2, whole.y, whole.height - height), width, height }
}

/**
 * Enlarges by a factor, so that the circuit under `from` ends up under `to`. Both are places on the bench, as shares of its size.
 * Null stands for the whole bench.
 */
export function zoomBy(whole: Box, zoom: Zoom | null, factor: number, from: Point, to: Point = from): Zoom | null {
  const now = part(whole, zoom)
  const by = Math.max(1, Math.min(MOST, (zoom?.by ?? 1) * factor))
  if (by < BARELY) return null
  const spot = { x: now.x + from.x * now.width, y: now.y + from.y * now.height }
  const [width, height] = [whole.width / by, whole.height / by]
  const next = part(whole, { by, at: { x: spot.x + (0.5 - to.x) * width, y: spot.y + (0.5 - to.y) * height } })
  return { by, at: { x: next.x + width / 2, y: next.y + height / 2 } }
}

/** Two fingers, the wheel, and + and − enlarge a bench. While it is large, a finger on an empty spot moves it. */
export function useZoom(el: RefObject<SVGSVGElement | null>, whole: { scale: number; viewBox: Box }, busy: () => boolean, cancel: () => void) {
  const [zoom, setZoom] = useState<Zoom | null>(null)
  const now = useRef({ zoom, whole, busy, cancel })
  useEffect(() => void (now.current = { zoom, whole, busy, cancel }))

  useLayoutEffect(() => {
    const svg = el.current!
    const fingers = new Map<number, Point>()
    /** From the second finger until the last one is lifted, nothing reaches the bench. */
    let pinching = false
    let start: Point | null = null
    const share = (p: Point): Point => {
      const r = svg.getBoundingClientRect()
      return { x: (p.x - r.left) / r.width, y: (p.y - r.top) / r.height }
    }
    const apply = (factor: number, from: Point, to?: Point) => {
      const next = zoomBy(now.current.whole.viewBox, now.current.zoom, factor, share(from), to && share(to))
      now.current.zoom = next
      setZoom(next)
    }
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, distance: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }
    }

    const down = (e: PointerEvent) => {
      if (e.isPrimary) fingers.clear()
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      start = { x: e.clientX, y: e.clientY }
      if (fingers.size === 2) {
        pinching = true
        now.current.cancel()
      }
      if (e.isPrimary) pinching = false
      if (pinching) e.stopPropagation()
    }
    const move = (e: PointerEvent) => {
      const last = fingers.get(e.pointerId)
      if (!last) return
      const here = { x: e.clientX, y: e.clientY }
      if (pinching) {
        e.stopPropagation()
        if (fingers.size !== 2) return void fingers.set(e.pointerId, here)
        const before = spread()
        fingers.set(e.pointerId, here)
        const after = spread()
        apply(after.distance / before.distance, before.middle, after.middle)
        return
      }
      if (!now.current.zoom || now.current.busy() || !start) return
      if (Math.hypot(here.x - start.x, here.y - start.y) < STILL && last.x === start.x && last.y === start.y) return
      fingers.set(e.pointerId, here)
      apply(1, last, here)
    }
    const up = (e: PointerEvent) => {
      if (pinching) e.stopPropagation()
      fingers.delete(e.pointerId)
      if (fingers.size === 0) pinching = false
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      // Trackpads report a pinch as a wheel with Ctrl, in much smaller steps.
      const lines = e.deltaMode === 1 ? 33 : 1
      apply(Math.exp(-e.deltaY * lines * PER_WHEEL * (e.ctrlKey ? 5 : 1)), { x: e.clientX, y: e.clientY })
    }
    const touch = (e: TouchEvent) => {
      if (e.touches.length > 1 || now.current.zoom) e.preventDefault()
    }
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !['+', '-', '0'].includes(e.key)) return
      const r = svg.getBoundingClientRect()
      const middle = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
      if (e.key === '0') setZoom((now.current.zoom = null))
      else apply(e.key === '+' ? PER_KEY : 1 / PER_KEY, middle)
    }
    const bench = svg.parentElement!
    const gone = new AbortController()
    const { signal } = gone
    svg.addEventListener('pointerdown', down, { capture: true, signal })
    svg.addEventListener('pointermove', move, { capture: true, signal })
    svg.addEventListener('pointerup', up, { capture: true, signal })
    svg.addEventListener('pointercancel', up, { capture: true, signal })
    svg.addEventListener('wheel', wheel, { passive: false, signal })
    svg.addEventListener('touchstart', touch, { passive: false, signal })
    bench.addEventListener('keydown', key, { signal })
    return () => gone.abort()
  }, [el])

  const viewBox = part(whole.viewBox, zoom)
  return { viewBox, scale: whole.scale * (zoom?.by ?? 1), zoomed: !!zoom, showAll: () => setZoom(null) }
}
