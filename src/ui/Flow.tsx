import { useEffect, useRef } from 'react'
import { FLOW_MIN } from '../circuit/simulate'
import type { Point } from '../circuit/types'
import { everyFrame, reducedMotion } from '../parts/ticker'

const GAP = 20

/** Speed follows the current on a square-root curve, so weak currents still visibly crawl. */
const speedOf = (current: number) => Math.sign(current) * Math.min(240, Math.max(7, 165 * Math.sqrt(Math.abs(current))))

/** Moving dots showing the direction and strength of the current along a path. */
export function Flow({ d, length, current, hot, arrowAt }: { d: string; length: number; current: number; hot?: boolean; arrowAt?: { p: Point; angle: number } }) {
  const ref = useRef<SVGPathElement>(null)
  const speed = useRef(0)
  const active = Math.abs(current) > FLOW_MIN
  const still = reducedMotion()

  useEffect(() => {
    const el = ref.current
    if (!active || still || !el) return
    let phase = 0
    return everyFrame((dt) => {
      phase = (phase + speed.current * dt) % GAP
      el.style.strokeDashoffset = String(-phase)
    })
  }, [active, still])

  useEffect(() => void (speed.current = speedOf(current)), [current])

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
