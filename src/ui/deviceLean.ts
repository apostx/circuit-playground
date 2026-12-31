import { useEffect, useRef, useSyncExternalStore } from 'react'
import { leanOf, setLean } from '../circuit/tilt'
import type { Circuit } from '../circuit/types'
import { ui } from '../texts'
import { announce } from './notice'

/** Nobody wants to turn a phone upside down, and beyond half a right angle many of them turn the picture. So a small movement counts for more. */
const STRONGER = 2
/** Smaller changes than this are only a trembling hand. */
const TREMBLE = 0.08
/** How much of a new measurement counts at once. */
const TRUST = 0.35
/** Milliseconds after which a device that says nothing has nothing to say. */
const PATIENCE = 2000

const listeners = new Set<() => void>()
let following = false
const tell = (on: boolean) => {
  following = on
  for (const listener of [...listeners]) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useFollowing = () => useSyncExternalStore(subscribe, () => following, () => false)

/** Only something that is held in the hand can lean. */
export const canFollow = () => typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(pointer: coarse)').matches

/** Starts or stops to follow the device. Some browsers ask for permission first, and only right after a press. */
export async function followDevice(on: boolean) {
  const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission
  if (on && ask) {
    const answer = await ask.call(DeviceOrientationEvent).catch(() => 'denied')
    // Some browsers do not decide. Then the device may still tell how it leans.
    if (answer === 'denied') return announce(ui.noLean)
  }
  tell(on)
}

/** How far the right side of the screen is below the left one, in radians. The angles are those of the browser, in degrees. */
export function slopeOf(beta: number, gamma: number, screenAngle: number): number {
  const [b, g] = [beta, gamma].map((degrees) => (degrees * Math.PI) / 180)
  // How far down each side of the device points: the right one, and the top.
  const [right, top] = [Math.cos(b) * Math.sin(g), -Math.sin(b)]
  const down = screenAngle === 90 ? -top : screenAngle === 270 ? top : screenAngle === 180 ? -right : right
  return Math.asin(Math.max(-1, Math.min(1, down)))
}

/**
 * Turns the measurements of a device into how far everything leans, from −1 for a quarter turn to the left to 1 for one to the right.
 * However somebody holds the device at first, that is straight. When the picture turns, it stands straight again.
 */
export function follower(): (beta: number, gamma: number, screenAngle: number) => number {
  let straight = 0
  let smooth = 0
  let angle: number | null = null
  return (beta, gamma, screenAngle) => {
    const slope = slopeOf(beta, gamma, screenAngle)
    if (angle !== screenAngle) {
      angle = screenAngle
      straight = smooth = slope
    }
    smooth += (slope - smooth) * TRUST
    return Math.max(-1, Math.min(1, (STRONGER * (smooth - straight)) / (Math.PI / 2)))
  }
}

/** How the picture is turned on the device: 0, 90, 180 or 270 degrees. Older iPhones only know −90 for the last one. */
const pictureAngle = () => ((screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0) + 360) % 360

/** While somebody wants that, everything on the bench leans with the device. */
export function useDeviceLean(circuit: Circuit, onLean: (c: Circuit) => void, paused = false) {
  const on = useFollowing()
  const now = useRef({ circuit, onLean, paused })
  useEffect(() => void (now.current = { circuit, onLean, paused }))
  const listens = on && leanOf(circuit) !== undefined
  useEffect(() => {
    if (!listens) return
    const follow = follower()
    const silent = setTimeout(() => {
      announce(ui.noLean)
      tell(false)
    }, PATIENCE)
    const listen = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return
      clearTimeout(silent)
      const lean = follow(beta, gamma, pictureAngle())
      const { circuit, onLean, paused } = now.current
      if (!paused && Math.abs(lean - (leanOf(circuit) ?? 0)) > TREMBLE) onLean(setLean(circuit, lean))
    }
    addEventListener('deviceorientation', listen)
    return () => {
      clearTimeout(silent)
      removeEventListener('deviceorientation', listen)
    }
  }, [listens])
}
