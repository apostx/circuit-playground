import { looseParts, selfShorted } from '../circuit/board'
import { flipPart } from '../circuit/edit'
import { Engine, flashes, rateOf, type Sample } from '../circuit/engine'
import { amountOf, modeFor, readingOf, type Reading } from '../circuit/meter'
import { checkPcb } from '../circuit/pcb'
import { FLOW_MIN, isTimed, partSim, simulate, UNSAFE, type Sim, type Status } from '../circuit/simulate'
import { sameCircuit } from './match'
import { facingOf, LEANS, type Lean } from '../circuit/tilt'
import { SEGMENTS, SIGNS, type Circuit, type PartType } from '../circuit/types'
import { bendAt, topOf, type Bend, type Zigzag } from './curve'

/**
 * `lit` accepts any visible light; `dim` and `bright` are the two halves worth telling apart by eye.
 * The last three are lights that change: still glowing for a while, one short flash, and blinking.
 */
export type Light = 'dark' | 'lit' | 'dim' | 'bright' | 'fading' | 'flash' | 'blink'

/** Which way a motor turns, seen from the front. */
export type Turn = 'still' | 'right' | 'left'

/** How loud a buzzer is. `beeps` accepts anything that can be heard, `pulses` is a sound that comes and goes. */
export type Sound = 'silent' | 'beeps' | 'quiet' | 'loud' | 'pulses'

/** How high a speaker sounds. A `siren` goes up and down between two tones. */
export type Tone = 'silent' | 'low' | 'middle' | 'high' | 'siren'

/** One line of the pictorial goal: put the circuit in this state and expect these lights. */
export interface Row {
  /** Batteries that somebody has put in the wrong way round. */
  turned?: boolean[]
  switches?: boolean[]
  /** Push buttons that are held down in this state. */
  buttons?: boolean[]
  /** Where the knobs of potentiometers point, from 0 on the left to 1 on the right. */
  knobs?: number[]
  /** How much light falls on the light sensors, from 0 in the dark to 1 in sunshine. */
  sensors?: number[]
  /** How hot it is at the heat sensors, from 0 at 0 °C to 1 at 100 °C. */
  heats?: number[]
  /** How much sun shines on all solar cells. */
  sun?: number
  /** Which way everything leans. */
  lean?: Lean
  /** Indexes of lamps whose bulb is unscrewed. */
  out?: number[]
  lamps?: (Light | null)[]
  leds?: (Light | null)[]
  buzzers?: Sound[]
  tones?: Tone[]
  motors?: Turn[]
  /** What the number displays must show: a digit, a letter, or nothing at all. */
  shows?: string[]
  /** What the multimeters must show, digit for digit. */
  meters?: Reading[]
  /** What the curves of the multimeters must look like. */
  curves?: (Bend | Zigzag)[]
  /** Seconds a fading light must stay visible. */
  glow?: number
  /** Seconds for which a buzzer must stay silent in this state. */
  delay?: number
  /** Seconds to hold this state, when a capacitor needs longer than usual. */
  seconds?: number
  /** Blinking lights take turns. */
  alternate?: boolean
}

export type Verdict = 'pass' | 'fail' | 'unknown'
export type Reason =
  | 'missing' | 'short' | 'overload' | 'polarity' | 'reversed' | 'gap' | 'blocked' | 'held' | 'bypass' | 'tooDim' | 'tooBright'
  | 'tooShort' | 'staysOn' | 'noBlink' | 'tooFast' | 'together' | 'sameStrip' | 'unconnected' | 'touching' | 'loose' | 'joined' | 'facing' | 'wrongMode' | 'swapped'
  | 'tooMany' | 'crossed' | 'backwards' | 'noisy' | 'tooSoon' | 'tooQuiet' | 'tooLoud' | 'noPulse' | 'pulseFast' | 'pulseSlow' | 'mustRest' | 'onlyClicks' | 'steady' | 'toneStops' | 'tooLow' | 'tooHigh' | 'oneTone' | 'sirenSlow' | 'sirenFast' | 'turning' | 'wrongWay' | 'tooSlow' | 'fewBars' | 'manyBars' | 'minusLeg' | 'readsLow' | 'readsHigh' | 'curveLow' | 'curveHigh' | 'noZigzag' | 'zigzagFast' | 'zigzagSlow' | 'around' | 'live' | 'hidden' | 'unknown'

/** What a circuit must not have more of. Copper counts in steps from one grid point to the next. */
export type Most = Partial<Record<PartType | 'wires' | 'copper', number>>

export interface Limit {
  what: keyof Most
  most: number
  used: number
}

export interface RowResult {
  verdict: Verdict
  reason?: Reason
}

/** Which real part plays each role. Learners may swap them: either switch can serve either lamp. */
export interface Roles {
  batteries: string[]
  switches: string[]
  buttons: string[]
  knobs: string[]
  sensors: string[]
  thermistors: string[]
  lamps: string[]
  leds: string[]
  buzzers: string[]
  speakers: string[]
  motors: string[]
  displays: string[]
  meters: string[]
}

export interface Report {
  passed: boolean
  rows: RowResult[]
  /** No short circuit and no overloaded part in any tested state. */
  safe: Verdict
  /** The first state worth looking at when the goal is not met. The checks of a circuit board count as further rows. */
  failure: { row: number; reason: Reason } | null
  roles: Roles
  /** Circuit boards only: every pad is connected as planned, and no lines touch that must not. */
  layout?: { connected: Verdict; apart: Verdict }
  /** Stars only: how much there is, and how much there may be. */
  limit?: Limit
}

const DARK_BELOW = 0.02
const VISIBLE = 0.035
const DIM_BELOW = 0.55
const BRIGHT = 0.8
const FLASH_PEAK = 0.15
const STILL_BELOW = 0.05
const TURNS = 0.25

/** Time a light gets to settle before it is judged as steady. */
const SETTLE = 0.35
const DEFAULT_GLOW = 0.5

export function matches(expected: Light, light: number): boolean {
  switch (expected) {
    case 'dark':
      return light < DARK_BELOW
    case 'dim':
      return light >= VISIBLE && light < DIM_BELOW
    case 'bright':
      return light >= BRIGHT
    default:
      return light >= VISIBLE
  }
}

const lightsOf = (row: Row) => [...(row.lamps ?? []), ...(row.leds ?? [])]

/** Seconds a goal row is watched when the circuit changes with time. */
export function holdOf(row: Row): number {
  if (row.seconds ?? row.delay) return (row.seconds ?? row.delay)!
  if (row.curves) return 5
  const lights = lightsOf(row)
  if (lights.includes('blink') || row.buzzers?.includes('pulses') || row.tones?.includes('siren')) return 4
  if (lights.includes('fading')) return (row.glow ?? DEFAULT_GLOW) + 0.8
  return lights.includes('flash') ? 1.2 : 0.9
}

const idsOf = (c: Circuit, type: PartType) =>
  c.parts.filter((p) => p.type === type).map((p) => p.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))

export const naturalRoles = (c: Circuit): Roles => ({
  batteries: idsOf(c, 'battery'),
  switches: idsOf(c, 'switch'),
  buttons: idsOf(c, 'button'),
  knobs: idsOf(c, 'potentiometer'),
  sensors: idsOf(c, 'sensor'),
  thermistors: idsOf(c, 'thermistor'),
  lamps: idsOf(c, 'lamp'),
  leds: idsOf(c, 'led'),
  buzzers: idsOf(c, 'buzzer'),
  speakers: idsOf(c, 'speaker'),
  motors: idsOf(c, 'motor'),
  displays: idsOf(c, 'display'),
  meters: idsOf(c, 'meter'),
})

export function applyRow(built: Circuit, row: Row, roles: Roles): Circuit {
  const c = roles.batteries.reduce((sofar, id, i) => (row.turned?.[i] ? flipPart(sofar, id) : sofar), built)
  return {
    ...c,
    parts: c.parts.map((p) => {
      if (p.type === 'switch') {
        const i = roles.switches.indexOf(p.id)
        return { ...p, closed: row.switches?.[i] ?? p.closed }
      }
      if (p.type === 'button') return { ...p, closed: row.buttons?.[roles.buttons.indexOf(p.id)] || undefined }
      if (p.type === 'potentiometer') return { ...p, knob: row.knobs?.[roles.knobs.indexOf(p.id)] ?? p.knob }
      if (p.type === 'sensor') return { ...p, shine: row.sensors?.[roles.sensors.indexOf(p.id)] ?? p.shine }
      if (p.type === 'solar') return { ...p, shine: row.sun ?? p.shine }
      if (p.type === 'tilt') return { ...p, lean: row.lean ? LEANS[row.lean] : p.lean }
      if (p.type === 'thermistor') return { ...p, heat: row.heats?.[roles.thermistors.indexOf(p.id)] ?? p.heat }
      if (p.type === 'lamp') return { ...p, out: (row.out ?? []).includes(roles.lamps.indexOf(p.id)) }
      return p
    }),
  }
}

function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) return [items]
  return items.flatMap((item, i) => permutations(items.toSpliced(i, 1)).map((rest) => [item, ...rest]))
}

/** What happened while one goal row was held: the lights over time and the state at the end. */
export interface Trace {
  end: Sim
  /** Short circuit, overload or a wrongly charged capacitor at any moment. */
  danger: Status | null
  lights: string[]
  /** The multimeters, in the order of the samples. */
  meters: string[]
  samples: Sample[]
  /** The lights after some more waiting. A slow fade may take longer than anyone wants to watch. */
  later?: number[]
  /** A relay switched itself on and off too fast to see. */
  rattling: boolean
  /** A timer chip switches too fast to see. */
  humming: boolean
  /** A transistor sits the wrong way round, so it stops the large current. */
  crossed: boolean
  /** A diode stops a voltage. */
  blocked: boolean
}

const isCrossed = (sim: Sim, circuit: Circuit) => circuit.parts.some((p) => p.type === 'transistor' && partSim(sim, p.id).reversed)

const isBlocked = (sim: Sim, circuit: Circuit) => circuit.parts.some((p) => p.type === 'diode' && partSim(sim, p.id).reversed)

const still = (sim: Sim, circuit: Circuit): Trace => {
  const lights = [...idsOf(circuit, 'lamp'), ...idsOf(circuit, 'led'), ...idsOf(circuit, 'buzzer')]
  const light = lights.map((id) => partSim(sim, id).light)
  return {
    end: sim, danger: UNSAFE.includes(sim.status) ? sim.status : null, lights, meters: [], rattling: false, humming: false, crossed: isCrossed(sim, circuit), blocked: isBlocked(sim, circuit),
    samples: [0, 100].map((t) => ({ t, light, tone: light.map(() => 0) })),
  }
}

/** How long a light may take to become dimmer when nobody waits for it, and how much dimmer that has to be. */
const PATIENCE = 30
const FADED = 0.97

/** Holds one state after the other on the same running circuit, so charge carries over as it would by hand. With `fades`, the last one goes on until its lights fade. `enough` can end it early. */
export function watch(states: { circuit: Circuit; seconds: number }[], fades = false, enough: (trace: Trace, n: number) => boolean = () => false): Trace[] {
  if (!states.some((s) => isTimed(s.circuit))) return states.map((s) => still(simulate(s.circuit), s.circuit))
  const engine = new Engine(states[0].circuit)
  const traces: Trace[] = []
  for (const [n, { circuit, seconds }] of states.entries()) {
    engine.load(circuit)
    const from = engine.time
    let danger: Status | null = null
    let rattling = false
    while (engine.time < from + seconds - 1e-6 && engine.sim.status !== 'unknown') {
      engine.run(0.02)
      if (UNSAFE.includes(engine.sim.status)) danger ??= engine.sim.status
      rattling ||= engine.rattling
    }
    const samples = engine.samples.filter((s) => s.t > from).map((s) => ({ ...s, t: s.t - from }))
    const trace: Trace = { end: engine.sim, danger, rattling, humming: circuit.parts.some((p) => p.type === 'timer' && partSim(engine.sim, p.id).tone > 0), crossed: isCrossed(engine.sim, circuit), blocked: isBlocked(engine.sim, circuit), lights: engine.lights, meters: engine.meters, samples }
    if (fades && n === states.length - 1) {
      const now = () => engine.samples.at(-1)?.light ?? []
      const faded = () => now().every((light, i) => light < VISIBLE || light < FADED * samples[0].light[i])
      while (!faded() && engine.time < from + seconds + PATIENCE && engine.sim.status !== 'unknown') engine.run(0.5, 0.02)
      trace.later = now()
    }
    traces.push(trace)
    if (enough(trace, n)) break
  }
  return traces
}

function explain(trace: Trace, id: string, expected: Light): Reason {
  const part = partSim(trace.end, id)
  if (trace.danger === 'short' || trace.danger === 'polarity') return trace.danger
  if (part.over) return 'overload'
  if (expected === 'dark') return 'bypass'
  if (part.light < DARK_BELOW) {
    if (part.reversed) return 'reversed'
    if (trace.crossed) return 'crossed'
    if (Math.abs(part.current) > FLOW_MIN) return 'tooDim'
    // It gets some voltage, but another LED lets the current through long before it is enough for this one.
    return part.volts > 1 && trace.lights.some((other) => other !== id && partSim(trace.end, other).light >= VISIBLE) ? 'held' : trace.blocked ? 'blocked' : 'gap'
  }
  return expected === 'dim' ? 'tooBright' : 'tooDim'
}

/** Judges one light over the whole time its row was held. */
export function judge(trace: Trace, id: string, expected: Light, glow = DEFAULT_GLOW): Reason | null {
  const { samples, end } = trace
  const index = trace.lights.indexOf(id)
  const values = samples.map((s) => s.light[index])
  const settled = samples.filter((s) => s.t > SETTLE).map((s) => s.light[index])
  const peak = Math.max(...values)
  const last = values[values.length - 1]
  const danger = trace.danger === 'short' || trace.danger === 'polarity' ? trace.danger : partSim(end, id).over ? 'overload' : null

  switch (expected) {
    case 'fading': {
      if (danger) return danger
      if (samples.some((s) => s.t <= glow && s.light[index] < VISIBLE)) return 'tooShort'
      return Math.min(last, trace.later?.[index] ?? last) < FADED * values[0] ? null : 'staysOn'
    }
    case 'flash':
      if (danger) return danger
      if (last >= VISIBLE) return 'staysOn'
      return peak >= FLASH_PEAK ? null : peak < DARK_BELOW ? 'gap' : 'tooShort'
    case 'blink': {
      if (danger) return danger
      const times = flashes(samples, index)
      if (times.length >= 2 && rateOf(times) !== null) return null
      return trace.rattling || trace.humming || (peak - Math.min(...settled) > 0.3 && last > DARK_BELOW) ? 'tooFast' : 'noBlink'
    }
    case 'dark':
      // It may still be going out when the row starts, but a light that comes on is not dark, however briefly.
      return settled.every((v) => v < VISIBLE) && last < DARK_BELOW && peak < Math.max(VISIBLE, 1.1 * values[0]) ? null : explain(trace, id, expected)
    default: {
      const steady = settled.slice(-10)
      return steady.every((v) => matches(expected, v)) ? null : explain(trace, id, expected)
    }
  }
}

/** Two lights are on together for a noticeable part of the time. */
function overlap(trace: Trace, ids: string[]): boolean {
  const index = ids.map((id) => trace.lights.indexOf(id))
  // Half of its own brightness, because a green LED never gets as bright as a lamp.
  const half = index.map((i) => Math.max(...trace.samples.map((s) => s.light[i])) / 2)
  const both = trace.samples.filter((s) => index.every((i, n) => s.light[i] > half[n])).length
  return both > 0.08 * trace.samples.length
}

/** A steady buzzer is judged like a light, because loud and quiet come from the current just like bright and dim. */
export const AS_LIGHT: Record<Sound, Light> = { silent: 'dark', beeps: 'lit', quiet: 'dim', loud: 'bright', pulses: 'blink' }
const AS_SOUND: Partial<Record<Reason, Reason>> = { reversed: 'backwards', bypass: 'noisy', tooDim: 'tooQuiet', tooBright: 'tooLoud' }

/** A beep has to be this loud, and a pause between two beeps this quiet. */
const AUDIBLE = 0.4
const PAUSE = 0.2
/** More beeps per second than this sound like one rough tone. */
const FASTEST = 5
/** Capacitors that fill up through a buzzer make it click, but a click is not a beep. */
const CLICK = 0.2

function judgePulses(trace: Trace, id: string): Reason | null {
  if (trace.danger) return dangerReason(trace.danger)
  const index = trace.lights.indexOf(id)
  const beeps: number[] = []
  let paused = false
  for (const { t, light } of trace.samples) {
    if (light[index] < PAUSE) paused = true
    else if (paused && light[index] > AUDIBLE) {
      beeps.push(t)
      paused = false
    }
  }
  const settled = trace.samples.filter((s) => s.t > 1).map((s) => s.light[index])
  const share = settled.filter((v) => v > AUDIBLE).length / settled.length
  if (trace.crossed && share < CLICK) return 'crossed'
  if (trace.rattling || (rateOf(beeps) ?? 0) > FASTEST) return 'pulseFast'
  if (beeps.length >= 2) return null
  if (settled.some((v) => v > PAUSE) && share === 0) return 'tooQuiet'
  return settled.every((v) => v > PAUSE) || settled.every((v) => v < DARK_BELOW) ? 'noPulse' : 'pulseSlow'
}

function judgeBuzzer(trace: Trace, id: string, expected: Sound, delay?: number): Reason | null {
  if (expected === 'pulses') return judgePulses(trace, id)
  const reason = judge(trace, id, AS_LIGHT[expected])
  if (reason === 'bypass' && delay) return 'tooSoon'
  if (reason === 'tooDim' && trace.crossed) return 'crossed'
  return reason && (AS_SOUND[reason] ?? reason)
}

/** Where one kind of tone ends and the next one begins, in hertz. The tape and the goals draw a lane for each. */
export const LANES = [190, 440]
const TONES: Tone[] = ['low', 'middle', 'high']
export const laneOf = (hz: number) => LANES.filter((edge) => hz >= edge).length
/** The two tones of a siren have to differ by at least three keys of a piano. */
const APART = 1.18

function judgeTone(trace: Trace, id: string, expected: Tone): Reason | null {
  if (trace.danger) return dangerReason(trace.danger)
  const index = trace.lights.indexOf(id)
  const heard = trace.samples.filter((s) => s.t > SETTLE).map((s) => ({ hz: s.tone[index], light: s.light[index] }))
  if (expected === 'silent') return heard.every((h) => h.light < VISIBLE) ? null : 'mustRest'
  const tones = heard.filter((h) => h.hz > 0 && h.light >= VISIBLE).map((h) => h.hz)
  if (tones.length === 0) {
    if (heard.some((h) => h.hz > 0)) return 'tooHigh'
    if (heard.some((h) => h.light > CLICK)) return 'onlyClicks'
    return Math.abs(partSim(trace.end, id).current) > FLOW_MIN ? 'steady' : 'gap'
  }
  if (tones.length < 0.9 * heard.length) return 'toneStops'
  if (expected !== 'siren') {
    const step = laneOf(tones.at(-1)!) - TONES.indexOf(expected)
    return step === 0 ? null : step < 0 ? 'tooLow' : 'tooHigh'
  }
  const [lowest, highest] = [Math.min(...tones), Math.max(...tones)]
  if (highest < APART * lowest) return 'oneTone'
  const changes = tones.filter((hz, i) => i > 0 && hz > Math.sqrt(lowest * highest) !== tones[i - 1] > Math.sqrt(lowest * highest)).length
  if (changes < 3) return 'sirenSlow'
  return changes / 2 > FASTEST * holdOf({ tones: [expected] }) ? 'sirenFast' : null
}

function judgeMotor(trace: Trace, id: string, expected: Turn): Reason | null {
  if (trace.danger) return dangerReason(trace.danger)
  const { speed, current } = partSim(trace.end, id)
  if (expected === 'still') return Math.abs(speed) < STILL_BELOW ? null : 'turning'
  if (Math.abs(speed) < TURNS && trace.crossed) return 'crossed'
  if (Math.abs(speed) < TURNS) return Math.abs(current) > FLOW_MIN ? 'tooSlow' : trace.blocked ? 'blocked' : 'gap'
  return speed > 0 === (expected === 'right') ? null : 'wrongWay'
}

function judgeDisplay(trace: Trace, id: string, expected: string): Reason | null {
  if (trace.danger) return dangerReason(trace.danger)
  const { segments, reversed } = partSim(trace.end, id)
  const wanted = SEGMENTS.map((bar) => SIGNS[expected].includes(bar))
  if (reversed) return 'minusLeg'
  if (expected && segments.every((light) => light < DARK_BELOW)) return trace.blocked ? 'blocked' : 'gap'
  if (segments.some((light, i) => !wanted[i] && light >= DARK_BELOW)) return 'manyBars'
  return segments.some((light, i) => wanted[i] && light < VISIBLE) ? 'fewBars' : null
}

function judgeMeter(trace: Trace, circuit: Circuit, id: string, expected: Reading): Reason | null {
  if (trace.danger) return dangerReason(trace.danger)
  const meter = circuit.parts.find((p) => p.id === id)!
  const sim = partSim(trace.end, id)
  const shown = readingOf(meter, sim)
  if (shown === expected) return null
  if (shown === `-${expected}`) return 'swapped'
  if (meter.mode === 'Ω' && !Number.isFinite(sim.ohms)) return Number.isNaN(sim.ohms) ? 'live' : 'gap'
  const value = Math.abs(amountOf(shown))
  if (value === 0 && looseParts(circuit).length > 0) return 'gap'
  return value < amountOf(expected) ? 'readsLow' : 'readsHigh'
}

/** How far a curve may be off, as a share of its highest value. */
const BESIDE = 0.08
/** The needle of a real one needs a moment, too. */
const FIRST_LOOK = 0.15
/** How much faster or slower a zigzag may be. */
const OFF_BEAT = 0.2

function judgeCurve(trace: Trace, circuit: Circuit, id: string, goal: Bend | Zigzag): Reason | null {
  if (trace.danger) return dangerReason(trace.danger)
  const index = trace.meters.indexOf(id)
  const amps = 'unit' in goal && goal.unit === 'mA'
  const valueOf = (read: { volts: number; current: number }) => (amps ? 1000 * read.current : read.volts)
  const seen = trace.samples.filter((s) => s.t >= FIRST_LOOK).map((s) => ({ t: s.t, value: valueOf(s.read?.[index] ?? partSim(trace.end, id)) }))
  const beside = BESIDE * topOf(goal)
  if (looseParts(circuit).includes(id) || seen.every((s) => Math.abs(s.value) < 0.01 * topOf(goal))) return 'gap'
  if (!('period' in goal)) {
    const off = seen.find((s) => Math.abs(s.value - bendAt(goal, s.t)) > beside)
    if (!off) return null
    return seen.some((s) => s.value < -beside) ? 'swapped' : off.value < bendAt(goal, off.t) ? 'curveLow' : 'curveHigh'
  }
  // The first way up starts from an empty capacitor, so it is longer than the others.
  const middle = (goal.low + goal.high) / 2
  const ups = seen.filter((s, i) => i > 0 && s.value >= middle && seen[i - 1].value < middle).map((s) => s.t).slice(1)
  if (ups.length < 2) return 'noZigzag'
  const period = (ups[ups.length - 1] - ups[0]) / (ups.length - 1)
  if (Math.abs(period - goal.period) > OFF_BEAT * goal.period) return period < goal.period ? 'zigzagFast' : 'zigzagSlow'
  const late = seen.filter((s) => s.t > ups[0]).map((s) => s.value)
  return Math.max(...late) > goal.high + 2 * beside ? 'curveHigh' : Math.min(...late) < goal.low - 2 * beside ? 'curveLow' : null
}

/** On A, a multimeter is like a wire: placed across a light, it takes the current away. */
const isAround = (trace: Trace, circuit: Circuit) =>
  circuit.parts.some((p) => p.type === 'meter' && p.mode === 'A' && Math.abs(partSim(trace.end, p.id).current) > FLOW_MIN)

/** The light was on in the state before and should have stayed on by itself, which takes more than a closed circuit. */
const wentOut = (trace: Trace, before: Trace | undefined, circuit: Circuit, id: string) =>
  !!before && isTimed(circuit) && partSim(before.end, id).light >= VISIBLE && partSim(trace.end, id).light < DARK_BELOW

function checkRow(trace: Trace, circuit: Circuit, row: Row, roles: Roles, before?: Trace): RowResult {
  if (trace.end.status === 'unknown') return { verdict: 'unknown', reason: 'unknown' }
  const meters = (row.meters ?? []).map((expected, i) => ({ id: roles.meters[i], expected }))
  // A multimeter with the wrong setting also explains why a lamp in its path stays dark.
  const curves = (row.curves ?? []).map((goal, i) => ({ id: roles.meters[i], goal }))
  const wrong = ({ id, expected }: (typeof meters)[number]) => circuit.parts.some((p) => p.id === id && p.mode !== modeFor(expected))
  const wrongCurve = ({ id, goal }: (typeof curves)[number]) => circuit.parts.some((p) => p.id === id && p.mode !== ('unit' in goal && goal.unit === 'mA' ? 'A' : 'V'))
  if (!trace.danger && (meters.some(wrong) || curves.some(wrongCurve))) return { verdict: 'fail', reason: 'wrongMode' }
  const targets: [string | undefined, Light | null][] = [
    ...(row.lamps ?? []).map((l, i): [string | undefined, Light | null] => [roles.lamps[i], l]),
    ...(row.leds ?? []).map((l, i): [string | undefined, Light | null] => [roles.leds[i], l]),
  ]
  for (const [id, expected] of targets) {
    if (!id) return { verdict: 'fail', reason: 'missing' }
    const reason = expected && judge(trace, id, expected, row.glow)
    if ((reason === 'gap' || reason === 'tooDim') && wentOut(trace, before, circuit, id)) return { verdict: 'fail', reason: 'tooShort' }
    if (reason) return { verdict: 'fail', reason: (reason === 'gap' || reason === 'short') && isAround(trace, circuit) ? 'around' : reason }
  }
  for (const [i, expected] of (row.buzzers ?? []).entries()) {
    let reason = roles.buzzers[i] ? judgeBuzzer(trace, roles.buzzers[i], expected, row.delay) : 'missing'
    if (reason === 'noPulse' && looseParts(circuit).includes(roles.buzzers[i])) reason = 'gap'
    if (reason) return { verdict: 'fail', reason: reason === 'gap' && isAround(trace, circuit) ? 'around' : reason }
  }
  for (const [i, expected] of (row.tones ?? []).entries()) {
    const reason = roles.speakers[i] ? judgeTone(trace, roles.speakers[i], expected) : 'missing'
    if (reason) return { verdict: 'fail', reason }
  }
  for (const [i, expected] of (row.motors ?? []).entries()) {
    const reason = roles.motors[i] ? judgeMotor(trace, roles.motors[i], expected) : 'missing'
    if (reason) return { verdict: 'fail', reason: reason === 'gap' && isAround(trace, circuit) ? 'around' : reason }
  }
  for (const [i, expected] of (row.shows ?? []).entries()) {
    const reason = roles.displays[i] ? judgeDisplay(trace, roles.displays[i], expected) : 'missing'
    if (reason) return { verdict: 'fail', reason }
  }
  for (const { id, expected } of meters) {
    const reason = id ? judgeMeter(trace, circuit, id, expected) : 'missing'
    if (reason) return { verdict: 'fail', reason }
  }
  for (const { id, goal } of curves) {
    const reason = id ? judgeCurve(trace, circuit, id, goal) : 'missing'
    if (reason) return { verdict: 'fail', reason }
  }
  if (row.alternate && overlap(trace, targets.map(([id]) => id!))) return { verdict: 'fail', reason: 'together' }
  return { verdict: 'pass' }
}

/** What the lights, sounds, motors and displays of a circuit do in a state, in the words of a goal. Null when there are no words for it, or when something overheats. */
export function describe(trace: Trace, roles: Roles): Row | null {
  if (trace.danger || trace.end.status === 'unknown') return null
  const each = <T,>(ids: string[], words: readonly T[], judgeAs: (id: string, word: T) => Reason | null) => ids.map((id) => words.find((word) => judgeAs(id, word) === null))
  const found = {
    lamps: each(roles.lamps, ['dark', 'blink', 'dim', 'lit'] as const, (id, word) => judge(trace, id, word)),
    leds: each(roles.leds, ['dark', 'blink', 'lit'] as const, (id, word) => judge(trace, id, word)),
    buzzers: each(roles.buzzers, ['silent', 'pulses', 'beeps'] as const, (id, word) => judgeBuzzer(trace, id, word)),
    tones: each(roles.speakers, ['silent', 'low', 'middle', 'high', 'siren'] as const, (id, word) => judgeTone(trace, id, word)),
    motors: each(roles.motors, ['still', 'right', 'left'] as const, (id, word) => judgeMotor(trace, id, word)),
    shows: each(roles.displays, Object.keys(SIGNS), (id, word) => judgeDisplay(trace, id, word)),
  }
  if (Object.values(found).some((list) => (list as unknown[]).includes(undefined))) return null
  return Object.fromEntries(Object.entries(found).filter(([, list]) => list.length > 0)) as Row
}

const dangerReason = (status: Status): Reason => (status === 'short' || status === 'polarity' ? status : 'overload')

function firstFailure(results: RowResult[], traces: Trace[]): Report['failure'] {
  const row = results.findIndex((r) => r.verdict !== 'pass')
  const unsafe = traces.findIndex((t) => t.danger)
  if (unsafe >= 0 && (row < 0 || unsafe < row)) return { row: unsafe, reason: dangerReason(traces[unsafe].danger!) }
  return row >= 0 ? { row, reason: results[row].reason ?? 'unknown' } : null
}

/**
 * Judges what the circuit does, never what it looks like: every state of the goal is simulated and
 * only the lights, the number displays, the buzzers, the speakers, the motors, the multimeters and the safety of the parts count. Positions, wire order and views are irrelevant.
 * A circuit board must also have exactly the connections of its schematic, and stars can ask for less of something.
 */
export function evaluate(circuit: Circuit, rows: Row[], plan?: Circuit, most?: Most): Report {
  const report = compare(circuit, rows, plan)
  const limit = most && limitOf(circuit, most)
  if (!limit) return report
  const kept = limit.used <= limit.most
  return {
    ...report, limit, passed: report.passed && kept,
    failure: report.failure ?? (kept ? null : { row: rows.length + (report.layout ? 2 : 0), reason: 'tooMany' }),
  }
}

export function limitOf(c: Circuit, limits: Most): Limit {
  const [[what, most]] = Object.entries(limits) as [keyof Most, number][]
  return { what, most, used: what === 'copper' ? c.pcb!.copper.length : what === 'wires' ? c.wires.length : idsOf(c, what).length }
}

function compare(circuit: Circuit, rows: Row[], plan?: Circuit): Report {
  const report = operate(circuit, rows)
  // A breadboard without other goals has to be the circuit of its schematic. Equal parts may change places.
  if (circuit.board && plan && rows.length === 0) {
    const same = sameCircuit(circuit, plan)
    const verdict = same ? 'pass' : 'fail'
    return { ...report, passed: same, failure: same ? null : { row: 0, reason: 'loose' }, layout: { connected: verdict, apart: verdict } }
  }
  if (!circuit.pcb || !plan) return report
  const { rats, bridges, absent } = checkPcb(circuit, plan)
  const lying = plan.parts.some((p) => p.type === 'tilt' && circuit.parts.some((q) => q.id === p.id && facingOf(circuit, q) !== facingOf(plan, p)))
  const connected = rats.length === 0 && absent.length === 0 && !lying
  const apart = bridges.length === 0
  // What is wrong with the copper explains the lights, not the other way round.
  const failure: Report['failure'] = !apart ? { row: rows.length + 1, reason: 'touching' }
    : !connected ? { row: rows.length, reason: absent.length > 0 ? 'missing' : lying ? 'facing' : 'unconnected' }
    : report.failure
  return {
    ...report, failure, passed: report.passed && connected && apart,
    layout: { connected: connected ? 'pass' : 'fail', apart: apart ? 'pass' : 'fail' },
  }
}

/** Parts with loose ends that matter. A multimeter may lie around unless a goal asks what it shows. */
export const openParts = (circuit: Circuit, rows: Row[]): string[] => {
  const idle = rows.some((r) => r.meters) ? [] : idsOf(circuit, 'meter')
  return looseParts(circuit).filter((id) => !idle.includes(id))
}

function operate(circuit: Circuit, rows: Row[]): Report {
  const natural = naturalRoles(circuit)
  const lacks = (['switches', 'buttons', 'knobs', 'sensors'] as const).some((kind) => rows.some((r) => natural[kind].length < (r[kind]?.length ?? 0))) || rows.some((r) => natural.thermistors.length < (r.heats?.length ?? 0) || (r.lean && idsOf(circuit, 'tilt').length === 0) || (r.sun !== undefined && idsOf(circuit, 'solar').length === 0))
  if (lacks) {
    return {
      passed: false,
      rows: rows.map(() => ({ verdict: 'fail', reason: 'missing' })),
      safe: 'pass',
      failure: { row: 0, reason: 'missing' },
      roles: natural,
    }
  }

  let best: Report | null = null
  let bestScore = -1
  // Which lamp is which only changes the circuit itself when a goal unscrews one.
  const lampsMatter = rows.some((r) => r.out?.length)
  const hands = permutations(natural.switches).flatMap((switches) => permutations(natural.buttons).flatMap((buttons) =>
    permutations(natural.knobs).flatMap((knobs) => permutations(natural.sensors).map((sensors) => ({ switches, buttons, knobs, sensors })))))
  for (const hand of hands) {
    if (best?.passed) break
    let traces: Trace[] | null = null
    for (const lamps of permutations(natural.lamps)) {
      const roles = { ...natural, ...hand, lamps }
      // Three buttons can play their roles in six ways. Once a way cannot do better than an earlier one, the rest of it does not matter.
      const seen: Trace[] = []
      let missed = 0
      const hopeless = (trace: Trace, i: number) => {
        seen.push(trace)
        if (checkRow(trace, circuit, rows[i], roles, seen[i - 1]).verdict !== 'pass') missed++
        return rows.length - missed <= bestScore
      }
      if (!traces || lampsMatter) traces = watch(rows.map((row) => ({ circuit: applyRow(circuit, row, roles), seconds: holdOf(row) })), !!rows.at(-1) && lightsOf(rows.at(-1)!).includes('fading'), natural.lamps.length < 2 ? hopeless : undefined)
      if (traces.length < rows.length) continue
      const results = traces.map((trace, i) => checkRow(trace, circuit, rows[i], roles, traces![i - 1]))
      const safe: Verdict = traces.some((t) => t.danger)
        ? 'fail'
        : traces.some((t) => t.end.status === 'unknown') ? 'unknown' : 'pass'
      const score = results.filter((r) => r.verdict === 'pass').length
      if (score <= bestScore) continue
      bestScore = score
      best = {
        passed: score === rows.length && safe === 'pass',
        rows: results,
        safe,
        failure: firstFailure(results, traces),
        roles,
      }
    }
  }
  // Nothing hangs loose, so the gap must be inside a part or a wire.
  if (best!.failure?.reason === 'gap' && openParts(circuit, rows).length === 0 && [...circuit.parts, ...circuit.wires].some((x) => x.fault)) best!.failure.reason = 'hidden'
  // Two legs in one strip explain a failure better than anything the lights do.
  if (best!.failure && best!.failure.reason !== 'unknown' && selfShorted(circuit).length > 0) best!.failure.reason = 'sameStrip'
  return best!
}
