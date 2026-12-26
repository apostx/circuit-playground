/** One animation loop drives everything on the page that moves by itself. */
const moving = new Set<(dt: number) => void>()
let frame = 0
let last = 0

function tick(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  for (const move of moving) move(dt)
  frame = moving.size > 0 ? requestAnimationFrame(tick) : 0
}

/** Calls `move` with the seconds since the last picture until the returned function is called. */
export function everyFrame(move: (dt: number) => void): () => void {
  moving.add(move)
  if (!frame) {
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  return () => void moving.delete(move)
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
