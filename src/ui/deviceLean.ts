import { useEffect, useRef, useSyncExternalStore } from 'react'
import { leanOf, setLean } from '../circuit/tilt'
import type { Circuit } from '../circuit/types'

/** Nobody wants to turn a phone upside down, so a small movement counts for more. */
const STRONGER = 1.6
/** Smaller changes than this are only a trembling hand. */
const TREMBLE = 0.08

const listeners = new Set<() => void>()
let following = false
const tell = (on: boolean) => {
  following = on
  for (const listener of listeners) listener()
}

export const useFollowing = () => useSyncExternalStore((listener) => (listeners.add(listener), () => void listeners.delete(listener)), () => following, () => false)

/** Only something that is held in the hand can lean. */
export const canFollow = () => typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(pointer: coarse)').matches

/** Starts or stops to follow the device. Some browsers ask for permission first, and only right after a press. */
export async function followDevice(on: boolean) {
  const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission
  if (on && ask) {
    const answer = await ask.call(DeviceOrientationEvent).catch(() => 'denied')
    // Some browsers do not decide. Then the device may still tell how it leans.
    if (answer === 'denied') return
  }
  tell(on)
}

/** How far the lower edge of the screen leans, from −1 for a quarter turn to the left to 1 for one to the right. The angles are those of the browser, in degrees. */
export function leanFrom(beta: number, gamma: number, screenAngle: number): number {
  const [b, g] = [beta, gamma].map((degrees) => (degrees * Math.PI) / 180)
  // How far down each side of the screen points: the right one of a device that is held upright, and its top.
  const [right, top] = [Math.cos(b) * Math.sin(g), -Math.sin(b)]
  const down = screenAngle === 90 ? -top : screenAngle === 270 ? top : screenAngle === 180 ? -right : right
  return Math.max(-1, Math.min(1, (STRONGER * Math.asin(Math.max(-1, Math.min(1, down)))) / (Math.PI / 2)))
}

/** While somebody wants that, everything on the bench leans with the device. */
export function useDeviceLean(circuit: Circuit, onLean: (c: Circuit) => void, paused = false) {
  const on = useFollowing()
  const now = useRef({ circuit, onLean })
  useEffect(() => void (now.current = { circuit, onLean }))
  const listens = on && !paused && leanOf(circuit) !== undefined
  useEffect(() => {
    if (!listens) return
    const listen = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return
      const { circuit, onLean } = now.current
      const lean = leanFrom(beta, gamma, screen.orientation?.angle ?? 0)
      if (Math.abs(lean - (leanOf(circuit) ?? 0)) > TREMBLE) onLean(setLean(circuit, lean))
    }
    addEventListener('deviceorientation', listen)
    return () => removeEventListener('deviceorientation', listen)
  }, [listens])
}
