import { useEffect, useRef, useSyncExternalStore } from 'react'
import { type Sim } from '../circuit/simulate'
import { partSim } from '../circuit/idle'
import type { Circuit } from '../circuit/types'
import { loadSound, saveSound } from '../storage'
import { cueFor, NOTES, type Cue } from './cues'

/** Lower than most real buzzers, because those are hard to listen to for long. */
const TONE_HZ = 988
const LOUDEST = 0.09
/** Fast enough for short beeps, slow enough not to click. */
const FADE_SECONDS = 0.008
/** Nobody can think next to a tone that never ends, so a sound that stays the same becomes softer after a while. */
const PATIENCE_SECONDS = 6
const SOFTER = 0.25

/** A low tone needs its overtones, because the speaker of a phone hardly plays the tone itself. Without the highest ones it is easier on the ears. */
const MELLOW_HZ = 2200
const SPEAKER_SHARE = 0.5
/** One buzzer or speaker pushes the air once. */
const CLICK_HZ = 150
const CLICK_SECONDS = 0.045
/** Lets a tone slide a little instead of jumping, which would click. */
const SLIDE_SECONDS = 0.006
const SPEAKERS = 3

interface Voice {
  hz: number
  loudness: number
}

/** The first voice belongs to the buzzers, which all have the same tone, and the others to one speaker each. */
type Voices = Voice[]
const QUIET: Voices = []

let on = loadSound()
const listeners = new Set<() => void>()

/** One entry for each circuit on the screen. Only the last one is heard: an explanation covers the bench. */
const players: { voices: Voices }[] = []

let audio: AudioContext | null = null
/** What makes each voice, and what it was last set to. */
let channels: { tone: OscillatorNode; volume: GainNode; aim: number; hz: number }[] = []

const audible = () => on && !document.hidden

function apply() {
  if (!audio) return
  const now = audio.currentTime
  for (const [i, channel] of channels.entries()) {
    const { hz, loudness } = (audible() ? players.at(-1)?.voices[i] : undefined) ?? { hz: channel.hz, loudness: 0 }
    const next = LOUDEST * Math.min(1.5, loudness) * (i > 0 ? SPEAKER_SHARE : 1)
    // Tiny changes must not make a soft tone loud again.
    const bent = next > 0 && Math.abs(hz - channel.hz) > 0.004 * channel.hz
    if (!bent && ((next > 0 && Math.abs(next - channel.aim) < 0.02 * LOUDEST) || next === channel.aim)) continue
    if (bent) channel.tone.frequency.setTargetAtTime(hz, now, channel.aim > 0 ? SLIDE_SECONDS : 0)
    channel.hz = hz
    channel.aim = next
    const { gain } = channel.volume
    gain.cancelScheduledValues(now)
    gain.setTargetAtTime(next, now, FADE_SECONDS)
    gain.setTargetAtTime(SOFTER * next, now + PATIENCE_SECONDS, 0.6)
  }
}

/** The cone of a speaker moves once and stays there. */
function click(loudness: number) {
  if (!audio || !audible() || audio.state !== 'running') return
  const [from, to] = [audio.currentTime, audio.currentTime + CLICK_SECONDS]
  const tone = new OscillatorNode(audio, { type: 'triangle', frequency: CLICK_HZ })
  const volume = new GainNode(audio, { gain: 2 * LOUDEST * Math.min(1.2, loudness) })
  volume.gain.setTargetAtTime(0, from, CLICK_SECONDS / 4)
  tone.connect(volume).connect(audio.destination)
  tone.start(from)
  tone.stop(to)
}

/** Louder than this, a short sound would startle. */
const CUE_LOUDNESS = 0.07

/** Answers what somebody has just done. Call it while a press is still going on, at least the first time. */
export function play(cue: Cue) {
  wake(true)
  if (!audio || !audible()) return
  const start = audio.currentTime + 0.01
  for (const [at, hz, fade, loudness] of NOTES[cue]) {
    const tone = new OscillatorNode(audio, { type: 'triangle', frequency: hz })
    const volume = new GainNode(audio, { gain: 0 })
    volume.gain.setTargetAtTime(CUE_LOUDNESS * loudness, start + at, 0.004)
    volume.gain.setTargetAtTime(0, start + at + 0.02, fade / 2)
    tone.connect(volume).connect(audio.destination)
    tone.start(start + at)
    tone.stop(start + at + 4 * fade)
  }
}

/** Plays the sound for a change of the circuit, if it has one. */
export function answer(before: Circuit, after: Circuit) {
  const cue = cueFor(before, after)
  if (cue) play(cue)
}

/** Browsers stay silent until someone clicks or presses a key, and Safari wants to hear about it during the click itself. */
export function wake(anyway = false) {
  if (!on || (players.length === 0 && !anyway)) return
  try {
    if (!audio) {
      const context = new AudioContext()
      channels = Array.from({ length: 1 + SPEAKERS }, (_, i) => {
        const volume = new GainNode(context, { gain: 0 })
        const tone = new OscillatorNode(context, { type: i === 0 ? 'triangle' : 'square', frequency: TONE_HZ })
        if (i === 0) tone.connect(volume)
        else tone.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: MELLOW_HZ })).connect(volume)
        volume.connect(context.destination)
        tone.start()
        return { tone, volume, aim: 0, hz: TONE_HZ }
      })
      audio = context
    }
    if (audio.state !== 'running') audio.resume().catch(() => {})
    apply()
  } catch {
    // Without sound, the picture still shows how loud a buzzer is.
  }
}

const GESTURES = ['pointerdown', 'pointerup', 'click', 'keydown'] as const

const soundsOf = (circuit: Circuit, type: 'buzzer' | 'speaker') => circuit.parts.filter((p) => p.type === type)

/** Makes the buzzers and speakers of a circuit audible, as loud and as high as the simulation says. */
export function useSound(circuit: Circuit, sim: Sim, paused = false) {
  const speakers = soundsOf(circuit, 'speaker').map((p) => partSim(sim, p.id))
  const beeping = Math.max(0, ...soundsOf(circuit, 'buzzer').map((p) => partSim(sim, p.id).light))
  const voices = paused ? QUIET : [{ hz: TONE_HZ, loudness: beeping }, ...speakers.slice(0, SPEAKERS).map((s) => ({ hz: s.tone, loudness: s.tone > 0 ? s.light : 0 }))]
  const player = useRef<{ voices: Voices }>({ voices: QUIET })
  /** How far the cones are pushed out right now, without those that make a tone. */
  const pushed = paused ? 0 : Math.max(0, ...speakers.map((s) => (s.tone > 0 ? 0 : s.light)))
  const before = useRef(0)

  useEffect(() => {
    const own = player.current
    players.push(own)
    apply()
    return () => {
      players.splice(players.indexOf(own), 1)
      apply()
    }
  }, [])

  const score = voices.map((voice) => `${voice.hz.toFixed(1)} ${voice.loudness.toFixed(3)}`).join()
  useEffect(() => {
    player.current.voices = voices
    apply()
  }, [score])

  useEffect(() => {
    if (pushed > before.current + 0.1 && players.at(-1) === player.current) click(pushed)
    before.current = pushed
  }, [pushed])

  const present = isAudible(circuit)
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
  if (to) play('connect')
  apply()
  for (const tell of listeners) tell()
}

const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

export const useSoundOn = () => useSyncExternalStore(subscribe, () => on, () => on)
export const isAudible = (circuit: Circuit) => circuit.parts.some((p) => p.type === 'buzzer' || p.type === 'speaker')
