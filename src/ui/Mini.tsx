import { amountOf, modeFor, type Reading } from '../circuit/meter'
import { IDLE } from '../circuit/idle'
import { LEANS, type Lean } from '../circuit/tilt'
import { SEGMENTS, SIGNS, type Part, type PartType, type Tint } from '../circuit/types'
import { dashed, topOf, type Bend, type Zigzag } from '../levels/curve'
import type { Light, Tone, Turn } from '../levels/evaluate'
import type { InfoTopic } from '../texts'
import { RAMP, rampAt } from './volts'
import { Leaning, PartArt, Sky, tintClass, type View } from '../parts/art'
import { Hand } from './Icons'

const HZ: Record<Tone, number> = { silent: 0, low: 120, middle: 300, high: 700, siren: 300 }
const LIGHT: Record<Light, number> = { dark: 0, lit: 1, dim: 0.16, bright: 1, fading: 1, flash: 1, blink: 1 }

interface Props {
  type: PartType
  view: View
  light?: Light
  closed?: boolean
  out?: boolean
  over?: boolean
  badge?: number
  ohms?: number
  uf?: number
  tint?: Tint
  unmarked?: boolean
  /** The second of two lamps that blink in turn: it is on while the first one is off. */
  second?: boolean
  rot?: Part['rot']
  /** How high a speaker sounds. */
  tone?: Tone
  /** Which way a motor turns. */
  turn?: Turn
  /** Where the knob of a potentiometer points. */
  knob?: number
  /** How much light falls on a light sensor. */
  shine?: number
  /** How hot it is at a heat sensor. */
  heat?: number
  /** What a number display shows. */
  shows?: string
  /** What a multimeter shows. */
  reading?: Reading
  /** Cropped close and without the mounting plate, for small sizes. */
  tight?: boolean
}

const CROP: Record<PartType, string> = {
  battery: '-62 -46 124 78',
  solar: '-54 -44 108 80',
  lamp: '-46 -60 92 102',
  switch: '-54 -42 108 62',
  tilt: '-56 -40 112 68',
  button: '-52 -40 94 88',
  resistor: '-54 -36 108 72',
  potentiometer: '-50 -48 100 78',
  sensor: '-50 -50 78 74',
  thermistor: '-50 -50 78 74',
  diode: '-54 -36 108 72',
  led: '-54 -58 108 94',
  display: '-39 -47 78 94',
  buzzer: '-50 -33 100 66',
  speaker: '-56 -34 112 68',
  motor: '-35 -35 70 70',
  capacitor: '-54 -42 108 88',
  relay: '-92 -78 184 156',
  transistor: '-74 -63 148 126',
  timer: '-82 -80 164 160',
  meter: '-84 -70 168 140',
}

/** Whole parts that do not fit into the usual frame. */
const WIDE: Partial<Record<PartType, string>> = { potentiometer: '-74 -63 148 126', display: '-106 -90 212 180', relay: CROP.relay, transistor: CROP.transistor, timer: '-106 -90 212 180', meter: CROP.meter }

/** A single part as a small picture, for the tray, the goals and the explanations. */
export function Mini({ type, view, light = 'dark', closed = false, out = false, over = false, badge, ohms, uf, tint, unmarked, rot = 0, tone = 'middle', turn = 'still', knob = 0.5, shine = 1, heat = 0.9, shows = '8', reading = '0 V', tight = false, second = false }: Props) {
  const part: Part = { id: 'mini', type, x: 0, y: 0, rot, closed, out, ohms, uf, tint, unmarked, knob, shine: type === 'sensor' || type === 'solar' ? shine : undefined, heat: type === 'thermistor' ? heat : undefined, lean: type === 'tilt' ? 0 : undefined, mode: modeFor(reading) }
  const shown = amountOf(reading)
  const changing = light === 'fading' || light === 'flash' || light === 'blink'
  const amount = type === 'buzzer' && light === 'dim' ? 0.4 : LIGHT[light]
  const rays = amount > 0 && (type === 'lamp' || type === 'led') ? (light === 'dim' ? 4 : 8) : 0
  return (
    <svg className={`mini notranslate ${view} ${type}${tight ? ' tight' : ''}${changing ? ` ${light}` : ''}${second ? ' second' : ''}`} viewBox={tight ? CROP[type] : WIDE[type] ?? '-66 -58 132 112'} aria-hidden="true">
      {Array.from({ length: rays }, (_, i) => {
        const angle = (i / rays) * 360 + (rays === 4 ? 45 : 22.5)
        return <path key={i} className="ray" d={light === 'dim' ? 'M0-43V-49' : 'M0-42V-56'} transform={`translate(0 -4) rotate(${angle})`} />
      })}
      <PartArt part={part} sim={{ ...IDLE, light: amount, tone: type === 'speaker' && amount > 0 ? HZ[tone] : 0, over, open: type === 'transistor' || type === 'diode' ? amount : 0, segments: SEGMENTS.map((bar) => (type === 'display' && SIGNS[shows].includes(bar) ? 1 : 0)), speed: { still: 0, right: 1, left: -1 }[turn], ...(type === 'meter' && { volts: shown, current: shown / 1000, ohms: shown }) }} view={view} />
      {/* A finger on the button, because its cap alone hardly shows that it is pressed. */}
      {type === 'button' && closed && <g transform={view === 'picture' ? 'translate(2 2) scale(.95)' : 'translate(2 -22)'}><Hand /></g>}
      {badge !== undefined && (
        <g className="badge" transform={!tight ? 'translate(48 -40)' : type === 'switch' || type === 'button' || type === 'potentiometer' ? 'translate(-34 -24)' : type === 'sensor' || type === 'thermistor' ? 'translate(11 -33)' : 'translate(29 -42)'}>
          <circle r="16" />
          <text y="7" style={{ fontSize: 21 }}>{badge}</text>
        </g>
      )}
    </svg>
  )
}

const STRIP: Partial<Record<Light, string>> = {
  fading: 'M2 20V4H16C26 5 34 17 50 19V20Z',
  flash: 'M2 20H18L20 4H22C24 14 27 19 32 20H50Z',
  blink: 'M2 20V4H11V20H20V4H29V20H38V4H47V20Z',
}

/** A light or a sound that changes, drawn the way the tape on the bench records it. */
export function MiniStrip({ light, tint, second = false }: { light: Light; tint?: Tint; second?: boolean }) {
  const d = second ? 'M11 20V4H20V20H29V4H38V20H47V4H50V20Z' : STRIP[light]
  return d && <svg className={`mini-strip ${tintClass(tint) ?? ''}`} viewBox="0 0 52 24" aria-hidden="true"><rect width="52" height="24" rx="5" /><path d={d} /></svg>
}

/** A curve that somebody has to meet, on the screen of a multimeter. */
export function MiniCurve({ goal, seconds }: { goal: Bend | Zigzag; seconds: number }) {
  const top = 1.08 * topOf(goal)
  return (
    <svg className="mini-strip mini-curve" viewBox="0 0 72 36" aria-hidden="true">
      <rect width="72" height="36" rx="6" />
      <path className="aim" d={dashed(goal, seconds, (t) => 5 + (62 * t) / seconds, (value) => 31 - (26 * value) / top)} />
    </svg>
  )
}

const LANE: Partial<Record<Tone, string>> = { low: 'M5 19H47', middle: 'M5 12H47', high: 'M5 5H47', siren: 'M5 16H15V8H26V16H37V8H47' }

/** How high a tone is, drawn on the same three lanes as on the tape. */
export function MiniLanes({ tone }: { tone: Tone }) {
  return LANE[tone] && <svg className="mini-strip lanes" viewBox="0 0 52 24" aria-hidden="true"><rect width="52" height="24" rx="5" /><path className="lane" d="M4 8.5H48M4 15.5H48" /><path className="pitch" d={LANE[tone]} /></svg>
}

/** A wire in all colors of the scale, and the arrow for a voltage in schematics. */
export function MiniVolts({ view }: { view: View }) {
  return (
    <svg className={`mini notranslate ${view}`} viewBox="-66 -58 132 112" aria-hidden="true">
      {view === 'picture' ? (
        <>
          {RAMP.map((_, i) => <path key={i} d="M-48 22C-20-60 20 70 48-22" fill="none" stroke={rampAt(i / (RAMP.length - 1))} strokeWidth="11" pathLength="100" strokeDasharray={`${100 / RAMP.length} 100`} strokeDashoffset={(-100 * i) / RAMP.length} />)}
          {[[-48, 22, 0], [48, -22, 1]].map(([x, y, share]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <circle className="pin-ring" r="12" />
              <circle r="6.5" fill={rampAt(share)} />
            </g>
          ))}
        </>
      ) : (
        <>
          <g stroke="var(--ink)" strokeWidth="3" fill="none">
            <circle cx="-48" cy="20" r="5" />
            <circle cx="48" cy="20" r="5" />
            <path d="M38 8Q0-22-34 5M-38-9L-37 9L-20 8" />
          </g>
          <text className="value" y="-22">4.5 V</text>
        </>
      )}
    </svg>
  )
}

/** The wire as a tray-sized picture. */
export function MiniWire({ view }: { view: View }) {
  return (
    <svg className={`mini notranslate ${view}`} viewBox="-66 -58 132 112" aria-hidden="true">
      {view === 'picture' ? (
        <>
          <path d="M-48 22C-20-60 20 70 48-22" fill="none" stroke="var(--cable-0)" strokeWidth="11" strokeLinecap="round" />
          {[[-48, 22], [48, -22]].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <circle className="pin-ring" r="12" />
              <circle r="6.5" fill="var(--cable-0)" />
            </g>
          ))}
        </>
      ) : (
        <g stroke="var(--ink)" strokeWidth="3" fill="none">
          <path d="M-52 20H0V-20H52" />
          <circle cx="-52" cy="20" r="4" fill="var(--ink)" />
          <circle cx="52" cy="-20" r="4" fill="var(--ink)" />
        </g>
      )}
    </svg>
  )
}

/** The breadboard as a tray-sized picture: two halves, and the strips that a schematic would show as lines. */
export function MiniBoard({ view }: { view: View }) {
  const columns = [-36, -18, 0, 18, 36]
  const rows = [-29, -17, -5, 15, 27, 39]
  return (
    <svg className={`mini notranslate ${view}`} viewBox="-66 -58 132 112" aria-hidden="true">
      {view === 'picture' ? (
        <>
          <rect x="-54" y="-44" width="108" height="94" rx="10" fill="var(--plastic)" />
          <path d="M-52 5H52" stroke="var(--trench)" strokeWidth="8" />
          <path d="M-18-29V-5" stroke="var(--strip-used)" strokeWidth="12" strokeLinecap="round" />
          <path d={rows.flatMap((y) => columns.map((x) => `M${x - 3} ${y - 3}h6v6h-6z`)).join('')} fill="var(--hole)" />
        </>
      ) : (
        <g stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" fill="none">
          {columns.map((x) => <path key={x} d={`M${x}-32V-4M${x} 14V42`} />)}
          {columns.flatMap((x) => [-32, -18, -4, 14, 28, 42].map((y) => <circle key={`${x},${y}`} cx={x} cy={y} r="3.5" fill="var(--paper)" strokeWidth="2.5" />))}
        </g>
      )}
    </svg>
  )
}

const NETS = ['var(--net-0)', 'var(--net-1)', 'var(--net-2)']

/** A small circuit board: copper lines between round pads. */
export function MiniPcb({ view }: { view: View }) {
  const lines = ['M-34-24H-6L10-8V26H34', 'M34-24H22V4', 'M-34 26H-12V6']
  const pads = [[-34, -24], [34, 26], [34, -24], [22, 4], [-34, 26], [-12, 6]]
  const picture = view === 'picture'
  return (
    <svg className={`mini notranslate ${view}`} viewBox="-66 -58 132 112" aria-hidden="true">
      {picture && <rect x="-54" y="-46" width="108" height="94" rx="10" fill="var(--mask)" />}
      {lines.map((d, i) => <path key={d} d={d} fill="none" strokeLinecap="round" strokeLinejoin="round" stroke={picture ? NETS[i] : 'var(--ink)'} strokeWidth={picture ? 7 : 3} />)}
      {pads.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={picture ? 7 : 5} fill={picture ? 'var(--mask)' : 'var(--paper)'} stroke={picture ? NETS[Math.floor(i / 2)] : 'var(--ink)'} strokeWidth={picture ? 5 : 3} />)}
    </svg>
  )
}

/** The sun or the moon above everything. */
export const MiniSun = ({ shine }: { shine: number }) => (
  <svg className="mini tight notranslate lean" viewBox="-16 -16 32 32" aria-hidden="true"><Sky shine={shine} /></svg>
)

/** Everything leans to one side, or stands straight. */
export const MiniLean = ({ lean }: { lean: Lean }) => (
  <svg className="mini tight notranslate lean" viewBox="-16 -16 32 32" aria-hidden="true"><Leaning lean={LEANS[lean]} /></svg>
)

/** What a board is checked for: every pair of pads or holes has its line, and different lines stay apart. */
export function MiniLines({ apart, board }: { apart: boolean; board?: boolean }) {
  const plate = board ? 'var(--plastic)' : 'var(--mask)'
  const [first, second] = board ? ['var(--cable-0)', 'var(--cable-1)'] : ['var(--net-0)', 'var(--net-1)']
  const line = (y: number, color: string) => (
    <g stroke={color} fill={plate} strokeWidth="6">
      <path d={`M-32 ${y}H32`} />
      <circle cx="-32" cy={y} r="7" />
      <circle cx="32" cy={y} r="7" />
    </g>
  )
  return (
    <svg className="mini tight notranslate lines" viewBox="-54 -34 108 68" aria-hidden="true">
      <rect x="-52" y="-32" width="104" height="64" rx="12" fill={plate} stroke={board ? 'var(--faint)' : undefined} strokeWidth="2.5" />
      {apart ? <>{line(-14, first)}{line(14, second)}</> : line(0, first)}
    </svg>
  )
}

/** The picture for anything that has an explanation. */
export function MiniTopic({ topic, view }: { topic: InfoTopic; view: View }) {
  if (topic === 'wire') return <MiniWire view={view} />
  if (topic === 'volts') return <MiniVolts view={view} />
  if (topic === 'board') return <MiniBoard view={view} />
  if (topic === 'pcb') return <MiniPcb view={view} />
  return <Mini type={topic} view={view} light={view === 'picture' ? 'bright' : 'dark'} reading="4.5 V" />
}
