import { useEffect, useMemo, useRef, useState } from 'react'
import { Engine } from '../circuit/engine'
import { isTimed, simulate, type Sim } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'

export type Pace = 'normal' | 'slow' | 'paused'

/** Slow enough to follow the lever of a rattling relay. */
const SLOW = 1 / 8
const FRAME = 1 / 32

export interface Live {
  sim: Sim
  /** Flashes per second, or null when nothing blinks. */
  rate: number | null
  /** The running engine, or null for circuits in which nothing changes with time. */
  engine: Engine | null
  /** Empties all capacitors and starts the clock again. */
  restart: () => void
}

/** Simulates what is on the bench. Capacitors and relays run in real time, everything else settles at once. */
export function useSim(circuit: Circuit, pace: Pace = 'normal'): Live {
  const timed = isTimed(circuit)
  const settled = useMemo(() => (timed ? null : simulate(circuit)), [circuit, timed])
  const engine = useRef<Engine | null>(null)
  const [, setFrame] = useState(0)

  if (!timed) engine.current = null
  else engine.current ??= new Engine(circuit)

  useEffect(() => {
    engine.current?.load(circuit)
    if (engine.current?.sim.status === 'unknown') engine.current = new Engine(circuit)
  }, [circuit])

  useEffect(() => {
    if (!timed || pace === 'paused') return
    let last = performance.now()
    let request = requestAnimationFrame(function tick(now) {
      request = requestAnimationFrame(tick)
      // Half the display rate is plenty for the eye and leaves slow phones room to breathe.
      if (now - last < FRAME * 1000 - 4) return
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
      last = now
      const e = engine.current
      if (!e) return
      e.slow = pace === 'slow'
      e.run(dt * (pace === 'slow' ? SLOW : 1))
      setFrame((n) => n + 1)
    })
    return () => cancelAnimationFrame(request)
  }, [timed, pace])

  const e = engine.current
  return {
    sim: settled ?? e!.sim,
    rate: e?.rate ?? null,
    engine: e,
    restart: () => {
      if (timed) engine.current = new Engine(circuit)
    },
  }
}
