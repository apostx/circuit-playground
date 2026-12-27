import { backwardsLimit, burn, readPart, readWire, statusOf, type PartSim, type Sim, type Status } from './simulate'
import { solve, type Memory } from './solver'
import { TIMER, type Circuit } from './types'

/**
 * A timer chip compares two of its legs with parts of the supply voltage. A low `start` turns it on, a high `stop` turns it off,
 * and in between it stays as it is. `tune` holds the upper mark, and the lower one is half of that. A low `reset` always wins.
 */
const RESET_BELOW = 0.16
function isOn(levels: number[], was: boolean): boolean {
  if (levels.length === 0 || levels[TIMER.reset] < RESET_BELOW) return false
  if (levels[TIMER.start] < levels[TIMER.tune] / 2) return true
  return was && levels[TIMER.stop] < levels[TIMER.tune]
}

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
  /** Lamps, LEDs and buzzers, in the order used by the samples. */
  lights: string[] = []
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

  constructor(private circuit: Circuit) {
    this.load(circuit)
  }

  load(circuit: Circuit) {
    this.circuit = circuit
    const ids = new Set(circuit.parts.map((p) => p.id))
    for (const record of [this.memory.charge, this.memory.pulled, this.memory.junction, this.travel, this.heat, this.shown]) {
      // Transistors and number displays have several junctions, as in "t1.be".
      for (const id of Object.keys(record)) if (!ids.has(id.split('.')[0])) delete record[id]
    }
    this.flow = Object.fromEntries(circuit.wires.map((w) => [w.id, this.flow[w.id] ?? 0]))
    const lights = circuit.parts.filter((p) => p.type === 'lamp' || p.type === 'led' || p.type === 'buzzer').map((p) => p.id)
    if (lights.join() !== this.lights.join()) this.samples = []
    this.lights = lights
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
    return this.circuit.parts.some((p) => p.id === id && p.type === 'buzzer')
  }

  get rate(): number | null {
    return this.pulse?.rate ?? null
  }

  get rattling(): boolean {
    return this.clicks.filter((t) => t > this.time - RATTLE_WINDOW).length >= RATTLE_CLICKS
  }

  private advance(dt: number): boolean {
    const { memory } = this
    memory.dt = dt
    const solution = solve(this.circuit, memory)
    if (!solution.ok) {
      this.sim = { status: 'unknown', parts: {}, wires: {} }
      return false
    }
    this.time += dt
    memory.junction = solution.junction
    const follow = (from: number, to: number, lag: number) => from + (to - from) * (1 - Math.exp(-dt / lag))

    const surges = this.circuit.parts.some((p) => p.type === 'capacitor')
    const backwards = backwardsLimit(this.circuit)
    for (const p of this.circuit.parts) {
      const now = readPart(p, solution.parts[p.id], backwards)
      const was = this.shown[p.id]
      if (p.type === 'capacitor') memory.charge[p.id] = now.volts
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
      if (p.type === 'timer') now.pulled = memory.pulled[p.id] = isOn(now.levels, memory.pulled[p.id] ?? false)
      this.heat[p.id] = Math.max(0, Math.min(HEAT_MAX, (this.heat[p.id] ?? 0) + (now.over ? dt : -dt)))
      now.over = this.heat[p.id] > (surges || p.type !== 'battery' ? HEAT_LIMIT : 0)
      if (was) {
        now.light = follow(was.light, now.light, p.type === 'lamp' ? LAMP_LAG : LED_LAG)
        if (p.type !== 'buzzer') now.halo = follow(was.halo, now.light, HALO_LAG)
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
      this.samples.push({ t: this.time, light: this.lights.map((id) => (this.shown[id].over ? 0 : this.shown[id].light)) })
      while (this.samples[0].t < this.time - TAPE_SECONDS - 0.5) this.samples.shift()
    }
    return true
  }

  private publish() {
    const { rattling } = this
    const parts = Object.fromEntries(
      this.circuit.parts.map((p) => [p.id, burn({ ...this.shown[p.id], rattling: rattling && !this.slow && p.type === 'relay' })]),
    )
    let status: Status = statusOf(this.circuit, parts)
    const calm = status === 'closed' || status === 'open' || status === 'stored' || status === 'measuring'
    const { pulse } = this
    if (calm && pulse) status = this.isBuzzer(pulse.id) ? 'beeping' : 'blinking'
    else if (calm && rattling) status = 'rattling'
    const short = status === 'short'
    const wires = Object.fromEntries(
      this.circuit.wires.map((w) => {
        const wire = readWire(this.flow[w.id])
        return [w.id, { ...wire, hot: wire.hot && short }]
      }),
    )
    this.sim = { status, parts, wires }
  }
}
