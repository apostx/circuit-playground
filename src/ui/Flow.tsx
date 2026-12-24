import { useEffect, useRef } from 'react'
import { FLOW_MIN } from '../circuit/simulate'
import type { Point } from '../circuit/types'

const GAP = 20

interface Stream {
  el: SVGPathElement
  speed: number
  phase: number
}

// One animation loop drives every stream on the page.
const streams = new Set<Stream>()
let frame = 0
let last = 0

function tick(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  for (const s of streams) {
    s.phase = (s.phase + s.speed * dt) % GAP
    s.el.style.strokeDashoffset = String(-s.phase)
  }
  frame = streams.size > 0 ? requestAnimationFrame(tick) : 0
}

/** Speed follows the current on a square-root curve, so weak currents still visibly crawl. */
const speedOf = (current: number) => Math.sign(current) * Math.min(240, Math.max(7, 165 * Math.sqrt(Math.abs(current))))

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Moving dots showing the direction and strength of the current along a path. */
export function Flow({ d, length, current, hot, arrowAt }: { d: string; length: number; current: number; hot?: boolean; arrowAt?: { p: Point; angle: number } }) {
  const ref = useRef<SVGPathElement>(null)
  const stream = useRef<Stream | null>(null)
  const active = Math.abs(current) > FLOW_MIN
  const still = reducedMotion()

  useEffect(() => {
    if (!active || still || !ref.current) return
    const s: Stream = { el: ref.current, speed: 0, phase: 0 }
    stream.current = s
    streams.add(s)
    if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    return () => {
      streams.delete(s)
      stream.current = null
    }
  }, [active, still])

  useEffect(() => {
    if (stream.current) stream.current.speed = speedOf(current)
  }, [current, active])

  if (!active) return null
  return (
    <g className={hot ? 'flow hot' : 'flow'}>
      <path className="flow-edge" d={d} pathLength={length} />
      <path className="flow-dots" d={d} pathLength={length} strokeDasharray={`0 ${GAP}`} ref={ref} />
      {still && arrowAt && (
        <path className="flow-arrow" d="M-7-8L7 0L-7 8Z" transform={`translate(${arrowAt.p.x} ${arrowAt.p.y}) rotate(${arrowAt.angle + (current < 0 ? 180 : 0)})`} />
      )}
    </g>
  )
}
