import { useEffect, useRef, useSyncExternalStore } from 'react'
import { partSim, type Sim } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'
import { loadSound, saveSound } from '../storage'

/** Lower than most real buzzers, because those are hard to listen to for long. */
const TONE_HZ = 988
const LOUDEST = 0.09
/** Fast enough for short beeps, slow enough not to click. */
const FADE_SECONDS = 0.008
/** Nobody can think next to a tone that never ends, so a sound that stays the same becomes softer after a while. */
const PATIENCE_SECONDS = 6
const SOFTER = 0.25

let on = loadSound()
const listeners = new Set<() => void>()

/** One entry for each circuit on the screen. Only the last one is heard: an explanation covers the bench. */
const players: { loudness: number }[] = []

let audio: AudioContext | null = null
let volume: GainNode | null = null
/** How loud the tone was last set to be. */
let aim = 0

function apply() {
  const loudness = on && !document.hidden ? (players.at(-1)?.loudness ?? 0) : 0
  const next = LOUDEST * Math.min(1.5, loudness)
  // Tiny changes must not make a soft tone loud again.
  if (!audio || (next > 0 && Math.abs(next - aim) < 0.02 * LOUDEST) || next === aim) return
  aim = next
  const gain = volume!.gain
  gain.cancelScheduledValues(audio.currentTime)
  gain.setTargetAtTime(next, audio.currentTime, FADE_SECONDS)
  gain.setTargetAtTime(SOFTER * next, audio.currentTime + PATIENCE_SECONDS, 0.6)
}

/** Browsers stay silent until someone clicks or presses a key, and Safari wants to hear about it during the click itself. */
function wake() {
  if (!on || players.length === 0) return
  try {
    if (!audio) {
      audio = new AudioContext()
      volume = new GainNode(audio, { gain: 0 })
      const tone = new OscillatorNode(audio, { type: 'triangle', frequency: TONE_HZ })
      tone.connect(volume).connect(audio.destination)
      tone.start()
    }
    if (audio.state !== 'running') audio.resume().catch(() => {})
    apply()
  } catch {
    // Without sound, the picture still shows how loud a buzzer is.
  }
}

const GESTURES = ['pointerdown', 'pointerup', 'click', 'keydown'] as const

const buzzersOf = (circuit: Circuit) => circuit.parts.filter((p) => p.type === 'buzzer')

/** Makes the buzzers of a circuit audible, as loud as the simulation says. */
export function useSound(circuit: Circuit, sim: Sim, paused = false) {
  const buzzers = buzzersOf(circuit)
  const loudness = paused ? 0 : Math.max(0, ...buzzers.map((p) => partSim(sim, p.id).light))
  const player = useRef({ loudness: 0 })

  useEffect(() => {
    const own = player.current
    players.push(own)
    apply()
    return () => {
      players.splice(players.indexOf(own), 1)
      apply()
    }
  }, [])

  useEffect(() => {
    player.current.loudness = loudness
    apply()
  }, [loudness])

  const present = buzzers.length > 0
  useEffect(() => {
    if (!present) return
    // Each circuit needs its own signal. Otherwise closing a card would also take away the listeners of the bench.
    const gone = new AbortController()
    for (const type of GESTURES) addEventListener(type, () => wake(), { capture: true, signal: gone.signal })
    document.addEventListener('visibilitychange', () => apply(), { signal: gone.signal })
    return () => gone.abort()
  }, [present])
}

export function setSound(to: boolean) {
  on = to
  saveSound(to)
  wake()
  apply()
  for (const tell of listeners) tell()
}

const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

export const useSoundOn = () => useSyncExternalStore(subscribe, () => on, () => on)
export const isAudible = (circuit: Circuit) => buzzersOf(circuit).length > 0
