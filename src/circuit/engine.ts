import { beatOf, isOn, type Beat } from './beat'
import { backwardsLimit, burn, readPart, readWire, SPEAKER_FULL_AMPS, statusOf, type PartSim, type Sim, type Status } from './simulate'
import { solve, type Memory, type Solution } from './solver'
import { ballIn } from './tilt'
import type { Circuit } from './types'

export const STEP = 0.004

// A small 5 V relay: it needs a good push to pull in, holds on with much less, and the lever takes a moment to travel.
const PULL_IN = 3
const DROP_OUT = 0.8
const TRAVEL = 0.016

// Seconds it takes a filament, an LED (or a buzzer) and the glow on the bench to follow a change.
const LAMP_LAG = 0.05
const LED_LAG = 0.015
const HALO_LAG = 0.2
const CURRENT_LAG = 0.03
const MOTOR_LAG = 0.12
const CLICK_LAG = 0.03
// Colors change softly, so that a fast chip does not make them flicker.
const COLOR_LAG = 0.15

// Up to here the ear hears single clicks, and from here on a tone. High above it, there is nothing to hear any more.
const TONE_SECONDS = 0.04
const HIGHEST_HZ = 16_000
/** A timer chip that switches this often within the window may be faster than the steps of the clock. */
const HASTY_FLIPS = 3
const HASTY_WINDOW = 0.048
/** Steps after which a beat is measured again, in case something else in the circuit bends it. */
const BEAT_STEPS = 5

// Charging a capacitor draws a brief surge. Only what lasts is a short circuit.
// Without a capacitor even a brief one is, as when a button cuts a relay off by shorting the battery.
const HEAT_LIMIT = 0.1
const HEAT_MAX = 0.6

const SAMPLE_EVERY = 0.02
/** How far back the light tape reaches, in seconds. */
export const TAPE_SECONDS = 6

export interface Sample {
  t: number
  /** One value per entry of `lights`. */
  light: number[]
  /** For speakers, how high the tone is. */
  tone: number[]
  /** What the multimeters measured, in the order of `meters`. */
  read?: { volts: number; current: number }[]
}

const BLINK_ON = 0.12
const BLINK_OFF = 0.06

/** Clicks in the last half second from which a relay counts as rattling. */
const RATTLE_CLICKS = 4
const RATTLE_WINDOW = 0.5

/** Times at which a light came on after having been dark. */
export function flashes(samples: Sample[], index: number): number[] {
  const times: number[] = []
  let dark = false
  for (const s of samples) {
    if (s.light[index] < BLINK_OFF) dark = true
    else if (dark && s.light[index] > BLINK_ON) {
      times.push(s.t)
      dark = false
    }
  }
  return times
}

export function rateOf(times: number[]): number | null {
  return times.length < 2 ? null : (times.length - 1) / (times[times.length - 1] - times[0])
}

/** Runs a circuit through time. Capacitor charge and relay levers carry over when the circuit is edited. */
export class Engine {
  time = 0
  samples: Sample[] = []
  /** Lamps, LEDs, buzzers and speakers, in the order used by the samples. */
  lights: string[] = []
  meters: string[] = []
  sim: Sim = { status: 'open', parts: {}, wires: {} }
  /** Times at which a relay lever was pulled down, most recent last. */
  clicks: number[] = []
  /** In slow motion every single move of the lever can be shown. */
  slow = false

  private memory: Memory = { dt: STEP, charge: {}, pulled: {}, junction: {} }
  private travel: Record<string, number> = {}
  private heat: Record<string, number> = {}
  private shown: Record<string, PartSim> = {}
  private flow: Record<string, number> = {}
  private rest = 0
  /** Timer chips that switch too fast to follow, and when the others last switched. */
  private beats: Record<string, Beat> = {}
  private phase: Record<string, number> = {}
  private flips: Record<string, number[]> = {}
  private sinceBeat = 0
  /** The last current through each speaker. */
  private pushes: Record<string, number> = {}
  private levels: Solution['volts'] = () => ({})
  /** The voltages as they were last shown. */
  private seen: { time: number; volts: Record<string, number> } = { time: 0, volts: {} }

  constructor(private circuit: Circuit) {
    this.load(circuit)
  }

  load(circuit: Circuit) {
    this.circuit = circuit
    const ids = new Set(circuit.parts.map((p) => p.id))
    for (const record of [this.memory.charge, this.memory.pulled, this.memory.junction, this.travel, this.heat, this.shown, this.beats, this.phase, this.flips, this.pushes]) {
      // Transistors and number displays have several junctions, as in "t1.be".
      for (const id of Object.keys(record)) if (!ids.has(id.split('.')[0])) delete record[id]
    }
    this.flow = Object.fromEntries(circuit.wires.map((w) => [w.id, this.flow[w.id] ?? 0]))
    const lights = circuit.parts.filter((p) => p.type === 'lamp' || p.type === 'led' || p.type === 'buzzer' || p.type === 'speaker').map((p) => p.id)
    const meters = circuit.parts.filter((p) => p.type === 'meter').map((p) => p.id)
    if (lights.join() !== this.lights.join() || meters.join() !== this.meters.join()) this.samples = []
    this.lights = lights
    this.meters = meters
    this.sinceBeat = BEAT_STEPS
  }

  run(seconds: number, step = STEP) {
    // Whatever does not fill a whole step is kept for the next call.
    const steps = Math.floor((this.rest + seconds) / step + 1e-6)
    this.rest += seconds - steps * step
    for (let i = 0; i < steps; i++) if (!this.advance(step)) return
    if (steps > 0) this.publish()
  }

  /** The light or buzzer that goes on and off fastest, and how often per second. Null when nothing blinks or beeps. */
  get pulse(): { id: string; rate: number } | null {
    let best: { id: string; rate: number } | null = null
    for (let i = 0; i < this.lights.length; i++) {
      const times = flashes(this.samples, i)
      const rate = rateOf(times)
      if (rate === null || this.time - times[times.length - 1] > 1.8 / rate) continue
      // A lamp may blink along, but the beeps are what everybody notices.
      const sound = this.isBuzzer(this.lights[i])
      if (best === null || (sound === this.isBuzzer(best.id) ? rate > best.rate : sound)) best = { id: this.lights[i], rate }
    }
    return best
  }

  private isBuzzer(id: string): boolean {
    return this.circuit.parts.some((p) => p.id === id && (p.type === 'buzzer' || p.type === 'speaker'))
  }

  /** The tone of the loudest speaker, in hertz. */
  get tone(): number | null {
    const speakers = this.circuit.parts.filter((p) => p.type === 'speaker').map((p) => this.shown[p.id]).filter((s) => s && !s.over && s.tone > 0)
    return speakers.length === 0 ? null : speakers.reduce((a, b) => (b.light > a.light ? b : a)).tone
  }

  /** How fast the tone, the beeps or the flashes come. */
  get rate(): number | null {
    return this.tone ?? this.pulse?.rate ?? null
  }

  get rattling(): boolean {
    return this.clicks.filter((t) => t > this.time - RATTLE_WINDOW).length >= RATTLE_CLICKS
  }

  private advance(dt: number): boolean {
    const { memory } = this
    memory.dt = dt
    this.keepBeats()
    const solution = solve(this.circuit, memory)
    if (!solution.ok) {
      this.sim = { status: 'unknown', parts: {}, wires: {} }
      return false
    }
    this.time += dt
    memory.junction = solution.junction
    this.levels = solution.volts
    const follow = (from: number, to: number, lag: number) => from + (to - from) * (1 - Math.exp(-dt / lag))

    const surges = this.circuit.parts.some((p) => p.type === 'capacitor')
    const backwards = backwardsLimit(this.circuit)
    for (const p of this.circuit.parts) {
      const now = readPart(p, solution.parts[p.id], backwards)
      const was = this.shown[p.id]
      if (p.type === 'capacitor') {
        // While it swings between two marks, the middle is all that can be seen.
        const beat = Object.values(this.beats).find((b) => b.capacitor === p.id)
        if (beat) now.volts = beat.middle
        memory.charge[p.id] = now.volts
      }
      if (p.type === 'relay') {
        const pulled = memory.pulled[p.id] ?? false
        const wants = Math.abs(now.volts) > (pulled ? DROP_OUT : PULL_IN)
        this.travel[p.id] = wants === pulled ? 0 : (this.travel[p.id] ?? 0) + dt
        if (this.travel[p.id] >= TRAVEL - 1e-9) {
          memory.pulled[p.id] = wants
          this.travel[p.id] = 0
          if (wants) this.clicks = [...this.clicks.filter((t) => t > this.time - TAPE_SECONDS), this.time]
        }
        now.pulled = memory.pulled[p.id] ?? false
      }
      if (p.type === 'timer') {
        const beat = this.beats[p.id]
        if (beat) {
          now.tone = 1 / beat.seconds
          now.pulled = true
          now.levels = now.levels.map((level, i) => follow(was?.levels[i] ?? level, level, HALO_LAG))
        } else {
          now.pulled = isOn(now.levels, memory.pulled[p.id] ?? false)
          if (now.pulled !== (memory.pulled[p.id] ?? false)) this.flip(p.id, now)
          memory.pulled[p.id] = now.pulled
        }
      }
      if (p.type === 'tilt') now.ball = ballIn(this.circuit, p)
      if (p.type === 'speaker') this.hear(p.id, now, was, dt)
      this.heat[p.id] = Math.max(0, Math.min(HEAT_MAX, (this.heat[p.id] ?? 0) + (now.over ? dt : -dt)))
      now.over = this.heat[p.id] > (surges || p.type !== 'battery' ? HEAT_LIMIT : 0)
      if (was) {
        if (p.type !== 'speaker') now.light = follow(was.light, now.light, p.type === 'lamp' ? LAMP_LAG : LED_LAG)
        if (p.type !== 'buzzer' && p.type !== 'speaker') now.halo = follow(was.halo, now.light, HALO_LAG)
        now.speed = follow(was.speed, now.speed, MOTOR_LAG)
        now.current = follow(was.current, now.current, CURRENT_LAG)
        now.contact = follow(was.contact, now.contact, CURRENT_LAG)
        now.middle = follow(was.middle, now.middle, CURRENT_LAG)
        now.pins = now.pins.map((current, i) => follow(was.pins[i], current, CURRENT_LAG))
        now.segments = now.segments.map((light, i) => follow(was.segments[i], light, LED_LAG))
      }
      this.shown[p.id] = now
    }
    for (const w of this.circuit.wires) this.flow[w.id] = follow(this.flow[w.id] ?? 0, solution.wires[w.id] ?? 0, CURRENT_LAG)

    const last = this.samples[this.samples.length - 1]
    if (!last || this.time - last.t >= SAMPLE_EVERY - 1e-9) {
      this.samples.push({
        t: this.time, light: this.lights.map((id) => (this.shown[id].over ? 0 : this.shown[id].light)), tone: this.lights.map((id) => (this.shown[id].over ? 0 : this.shown[id].tone)),
        read: this.meters.map((id) => ({ volts: this.shown[id].volts, current: this.shown[id].current })),
      })
      while (this.samples[0].t < this.time - TAPE_SECONDS - 0.5) this.samples.shift()
    }
    return true
  }

  /** A chip that switches again and again within a few steps is really much faster. Then only its rhythm is worked out. */
  private flip(id: string, { volts }: PartSim) {
    const recent = [...(this.flips[id] ?? []).filter((t) => t > this.time - HASTY_WINDOW), this.time]
    this.flips[id] = recent
    if (recent.length < HASTY_FLIPS) return
    this.flips[id] = []
    const beat = beatOf(this.circuit, this.memory, id, volts)
    if (beat && beat.seconds < TONE_SECONDS) this.beats[id] = beat
  }

  /** Holds the capacitors of fast chips in the middle, and lets the chips be on for their share of the steps. */
  private keepBeats() {
    const { beats, memory } = this
    if (++this.sinceBeat > BEAT_STEPS) {
      this.sinceBeat = 0
      for (const [id, { capacitor }] of Object.entries(beats)) {
        const beat = beatOf(this.circuit, memory, id, this.shown[id].volts, capacitor)
        if (beat && beat.seconds < TONE_SECONDS) beats[id] = beat
        else delete beats[id]
      }
    }
    for (const [id, beat] of Object.entries(beats)) {
      memory.charge[beat.capacitor] = beat.middle
      this.phase[id] = (this.phase[id] ?? 0) + beat.share
      memory.pulled[id] = this.phase[id] >= 1
      if (memory.pulled[id]) this.phase[id] -= 1
    }
  }

  /** A speaker makes a tone when a chip pushes it back and forth quickly. Otherwise it clicks each time it gets a new push. */
  private hear(id: string, now: PartSim, was: PartSim | undefined, dt: number) {
    const pushes = Object.values(this.beats).map((beat) => ({ hz: 1 / beat.seconds, light: beat.swing[id] / SPEAKER_FULL_AMPS })).filter((p) => p.light > 0.01)
    if (pushes.length > 0) {
      const loudest = pushes.reduce((a, b) => (b.light > a.light ? b : a))
      now.tone = loudest.hz
      now.light = loudest.hz > HIGHEST_HZ ? 0 : loudest.light
      return
    }
    const push = (Math.abs(this.pushes[id] ?? 0) < Math.abs(now.current) ? Math.abs(now.current - (this.pushes[id] ?? 0)) : 0) / SPEAKER_FULL_AMPS
    this.pushes[id] = now.current
    now.light = Math.max(push, (was?.tone ? 0 : (was?.light ?? 0)) * Math.exp(-dt / CLICK_LAG))
  }

  private volts = () => {
    const share = 1 - Math.exp(-(this.time - this.seen.time) / COLOR_LAG)
    if (share > 0 || Object.keys(this.seen.volts).length === 0) {
      const was = this.seen.volts
      this.seen = { time: this.time, volts: Object.fromEntries(Object.entries(this.levels()).map(([id, v]) => [id, id in was ? was[id] + (v - was[id]) * share : v])) }
    }
    return this.seen.volts
  }

  private publish() {
    const { rattling } = this
    const parts = Object.fromEntries(
      this.circuit.parts.map((p) => [p.id, burn({ ...this.shown[p.id], rattling: rattling && !this.slow && p.type === 'relay' })]),
    )
    let status: Status = statusOf(this.circuit, parts)
    const calm = status === 'closed' || status === 'open' || status === 'stored' || status === 'measuring'
    const { pulse } = this
    const speaker = pulse && this.circuit.parts.some((p) => p.id === pulse.id && p.type === 'speaker')
    if (calm && this.tone) status = 'sounding'
    else if (calm && pulse) status = speaker ? 'clicking' : this.isBuzzer(pulse.id) ? 'beeping' : 'blinking'
    else if (calm && rattling) status = 'rattling'
    const short = status === 'short'
    const wires = Object.fromEntries(
      this.circuit.wires.map((w) => {
        const wire = readWire(this.flow[w.id])
        return [w.id, { ...wire, hot: wire.hot && short }]
      }),
    )
    this.sim = { status, parts, wires, volts: this.volts }
  }
}
