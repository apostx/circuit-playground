import { useEffect, useRef, type ReactNode } from 'react'
import { isVertical } from '../circuit/geometry'
import { display } from '../circuit/meter'
import { BATTERY_VOLTS } from '../circuit/idle'
import type { PartSim } from '../circuit/simulate'
import { valueOf } from '../circuit/value'
import { DEFAULT_OHMS, sensorOhms, thermistorOhms, TINTS, type Part, type Tint } from '../circuit/types'
import { Digit, DisplayFace, LEG_NAMES, LEG_X } from './display'
import { busyLegs, CHIP_LEGS, ChipFace } from './chip'
import { CAP, SLIDE, TRACK, TRACK_HALF } from './knob'
import { everyFrame, reducedMotion } from './ticker'

export type View = 'picture' | 'schematic'

interface ArtProps {
  part: Part
  sim: PartSim
  view: View
  /** Drawn under the moving parts, along the part's own axis. */
  flow?: ReactNode
}

const INK = 'var(--ink)'
const PAPER = 'var(--paper)'

/** Eyes judge light on a curve: a quarter of the power still looks about half as bright. */
export const glow = (light: number) => (light < 0.004 ? 0 : Math.min(1.35, Math.sqrt(light)))

const formatOhms = (ohms: number) => (ohms >= 1000 ? `${ohms / 1000} kΩ` : `${ohms} Ω`)

/** The value of a part with its unit, or an empty string. */
export function formatValue(part: Part): string {
  if (part.type === 'sensor') return formatOhms(sensorOhms(part))
  if (part.type === 'thermistor') return formatOhms(thermistorOhms(part))
  const value = valueOf(part)?.value
  if (value === undefined) return part.unmarked ? '?' : ''
  return part.type === 'capacitor' ? `${value} µF` : formatOhms(value)
}

const BAND = ['#1c1c1c', '#7a4a24', '#d8352a', '#f08a24', '#f5d327', '#3f9b46', '#2f6fd0', '#8a4fc0', '#8c8c8c', '#f4f4f4']

/** The real four-band colour code: two digits, a multiplier and gold for tolerance. */
export function resistorBands(ohms: number): string[] {
  const exponent = Math.floor(Math.log10(ohms)) - 1
  const digits = Math.round(ohms / 10 ** exponent)
  return [BAND[Math.floor(digits / 10)], BAND[digits % 10], BAND[exponent], '#c9a227']
}

export function PartArt({ part, sim, view, flow }: ArtProps) {
  const upright = `rotate(${-part.rot})`
  const Art = view === 'picture' ? PICTURE[part.type] : SYMBOL[part.type]
  return (
    <g className={`art ${view}`} transform={`rotate(${part.rot})`}>
      <Art part={part} sim={sim} upright={upright} flow={flow} />
    </g>
  )
}

interface Inner {
  part: Part
  sim: PartSim
  /** Undoes the part's rotation, for bulbs and labels that always stand upright. */
  upright: string
  flow?: ReactNode
}

const v = (name: string) => `var(--${name})`
const METAL = v('metal')

/** Light from above and shade below, on top of a flat shape. */
const SHADE = 'url(#shade)'

function Plate({ children }: { children?: ReactNode }) {
  return (
    <>
      <g className="plate">
        <path d="M-60 0H-46M46 0H60" stroke={v('copper')} strokeWidth="8" />
        <Tile x={-50} y={-34} w={100} h={68} />
      </g>
      {children}
    </>
  )
}

function Tile({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <>
      <rect className="mount" x={x} y={y} width={w} height={h} rx="16" />
      <rect x={x} y={y} width={w} height={h} rx="16" fill="url(#tile-shade)" />
    </>
  )
}

export function Smoke({ upright }: { upright: string }) {
  return (
    <g transform={upright} className="smoke" aria-hidden="true">
      <circle cx="-7" cy="-26" r="9" />
      <circle cx="8" cy="-30" r="12" />
      <circle cx="0" cy="-24" r="7" />
    </g>
  )
}

function BatteryPicture({ sim, upright }: Inner) {
  return (
    <>
      <path d="M-60 0H-50M46 0H60" stroke={v('copper')} strokeWidth="8" />
      <BatteryBody over={sim.over} upright={upright} />
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

export function BatteryBody({ over, upright }: { over: boolean; upright: string }) {
  return (
    <g className={over ? 'shake' : undefined}>
      <rect x="-56" y="-10" width="16" height="20" rx="4" fill={METAL} />
      <rect x="-48" y="-27" width="98" height="54" rx="12" fill={v('battery')} />
      <path d="M-48-15A12 12 0 0 1-36-27H-12V27H-36A12 12 0 0 1-48 15Z" fill={over ? '#ff4d2e' : v('battery-plus')} />
      <rect x="-48" y="-27" width="98" height="54" rx="12" fill={SHADE} />
      <g strokeWidth="5" strokeLinecap="round">
        <path d="M-30-8V8M-38 0H-22" stroke={'#fff'} />
        <path d="M-8 0H8" stroke={'#fff'} transform={`translate(28 0) ${upright}`} />
      </g>
    </g>
  )
}

const GLASS = 'M-13 18C-13 7-29 2-29-16A29 29 0 0 1 29-16C29 2 13 7 13 18Z'

export function Bulb({ light, over }: { light: number; over: boolean }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d={GLASS} fill={over ? '#59605f' : v('glass')} />
      <path className="lit" d={GLASS} fill="url(#lamp-light)" opacity={Math.min(1, light)} />
      <path d="M-6 18L-11-10L-4-15L0-9L4-15L11-10L6 18" stroke={light > 0.05 ? '#ff6a00' : v('filament-off')} strokeWidth={light > 0.05 ? 3.4 : 2.6} />
      <path d="M-20-20A21 21 0 0 1-9-34" stroke="#fff" strokeWidth="5" opacity=".75" />
      <path d="M-15 18H15V31A7 7 0 0 1 8 38H-8A7 7 0 0 1-15 31Z" fill={METAL} />
      <path d="M-15 18H15V31A7 7 0 0 1 8 38H-8A7 7 0 0 1-15 31Z" fill={SHADE} />
      <path d="M-15 25H15M-14 31.5H14" stroke={v('metal-dark')} strokeWidth="2.5" />
    </g>
  )
}

function SolarPicture({ part, upright }: Inner) {
  return (
    <>
      <path d="M-60 0H60" stroke={v('copper')} strokeWidth="8" />
      <SolarBody part={part} upright={upright} />
    </>
  )
}

/** Six blue cells in a frame. At night they are dark. */
export function SolarBody({ part, upright }: { part: Part; upright: string }) {
  const cells = [-36, -11, 14].flatMap((x) => [-26, 2].map((y) => ({ x, y })))
  return (
    <>
      <rect x="-48" y="-34" width="96" height="68" rx="9" fill={METAL} />
      <rect x="-48" y="-34" width="96" height="68" rx="9" fill={SHADE} />
      {cells.map(({ x, y }) => <rect key={`${x} ${y}`} x={x - 3} y={y - 1} width="24" height="26" rx="3" fill="#2354b8" />)}
      <path d={cells.map(({ x, y }) => `M${x + 5} ${y + 1}V${y + 23}M${x + 13} ${y + 1}V${y + 23}`).join('')} stroke="#7fa8ee" strokeWidth="1.6" />
      <path className="shadow" d="M-34-26L-12-26 -34 6ZM18-26H34L4 26H-12Z" fill="#fff" opacity={0.28 * part.shine!} />
      <rect className="shadow" x="-48" y="-34" width="96" height="68" rx="9" fill={NIGHT} opacity={0.62 * (1 - part.shine!)} />
      <g transform={`translate(-38 0) ${upright}`}><circle r="9" fill={PAPER} /><path d="M-5 0H5M0-5V5" stroke={INK} strokeWidth="3.2" strokeLinecap="round" /></g>
      <g className="around" transform={`translate(38 -26) ${upright}`}><Sky shine={part.shine!} /></g>
    </>
  )
}

function LampPicture({ part, sim, upright, flow }: Inner) {
  const light = glow(sim.light)
  return (
    <>
      <Plate>{flow}</Plate>
      <circle r="24" fill={v('socket')} />
      <g transform={upright}>
        {part.out && <circle r="13" fill={v('pin-hole')} />}
        <g className="bulb" style={{ transform: part.out ? 'translate(30px,-34px) rotate(38deg) scale(.82)' : 'none' }}>
          <Bulb light={light} over={sim.over} />
        </g>
      </g>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function SwitchPicture({ part, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H-30M30 0H50" stroke={v('copper')} strokeWidth="6" />
        {flow}
      </Plate>
      <SwitchBody closed={part.closed} />
    </>
  )
}

export function SwitchBody({ closed }: { closed?: boolean }) {
  return (
    <>
      <circle cx="30" r="8" fill={v('copper')} />
      <circle cx="-30" r="10" fill={v('copper')} />
      <g className="lever" style={{ transform: `rotate(${closed ? 0 : -32}deg)`, transformOrigin: '-30px 0' }}>
        <path d="M-30 0H22" stroke={v('lever')} strokeWidth="10" strokeLinecap="round" />
        <rect x="6" y="-12" width="34" height="24" rx="12" fill={v('knob')} />
        <rect x="6" y="-12" width="34" height="24" rx="12" fill={SHADE} />
      </g>
      <circle cx="-30" r="4" fill={v('tile')} />
    </>
  )
}

function ButtonPicture({ part, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H-24M24 0H50" stroke={v('copper')} strokeWidth="6" />
        {flow}
      </Plate>
      <g transform={upright}><ButtonBody pressed={part.closed} /></g>
    </>
  )
}

/** Seen from above: the cap sinks into its ring while it is pressed. */
export function ButtonBody({ pressed }: { pressed?: boolean }) {
  return (
    <>
      <rect x="-28" y="-28" width="56" height="56" rx="15" fill={v('lever')} />
      <rect x="-28" y="-28" width="56" height="56" rx="15" fill={SHADE} />
      <circle r="23" fill={v('button-well')} />
      <g className="cap" style={{ transform: pressed ? 'translateY(1px) scale(.82)' : 'translateY(-3px)' }}>
        <circle r="20" fill={v('knob')} />
        <circle r="20" fill={SHADE} />
        <path d="M-12-8A15 15 0 0 1-3-14" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity={pressed ? 0 : 0.7} />
      </g>
    </>
  )
}

function ResistorPicture({ part, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H50" stroke={METAL} strokeWidth="5" />
        {flow}
      </Plate>
      <ResistorBody part={part} />
      <text className="value" transform={`${upright} translate(0 ${isVertical(part) ? 46 : 29})`}>{formatValue(part)}</text>
    </>
  )
}

const RESISTOR = 'M-34-9Q-34-17-26-17H-19Q-14-12-9-12H9Q14-12 19-17H26Q34-17 34-9V9Q34 17 26 17H19Q14 12 9 12H-9Q-14 12-19 17H-26Q-34 17-34 9Z'

/** The bands tell the value, so a resistor of unknown value has none. */
export function ResistorBody({ part }: { part: Part }) {
  return (
    <>
      <path d={RESISTOR} fill={v('resistor')} />
      {!part.unmarked && resistorBands(part.ohms ?? DEFAULT_OHMS).map((color, i) => (
        <rect key={i} x={[-27, -9, 1.5, 20][i]} y={i === 0 || i === 3 ? -17 : -12} width="7" height={i === 0 || i === 3 ? 34 : 24} fill={color} />
      ))}
      <path d={RESISTOR} fill={SHADE} />
    </>
  )
}

function MotorPicture({ sim, upright, flow }: Inner) {
  return (
    <>
      <Plate>{flow}</Plate>
      <path d="M-43-26V-14M-49-20H-37" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <MotorBody sim={sim} upright={upright} />
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

const BLADE = 'M-3-4C-13-10-13-23 0-23 7-23 8-12 3-4Z'

/** A fan seen from the front. One blade has its own colour, so the eye can follow it. */
export function MotorBody({ sim, upright }: { sim: PartSim; upright: string }) {
  return (
    <>
      <circle r="35" fill={METAL} />
      <circle r="35" fill={SHADE} />
      <circle r="25" fill={v('button-well')} />
      <Rotor speed={sim.speed}>
        {[0, 120, 240].map((turn) => <path key={turn} d={BLADE} transform={`rotate(${turn})`} fill={sim.over ? '#59605f' : turn === 0 ? v('knob') : v('can-stripe')} />)}
      </Rotor>
      <circle r="5.5" fill={v('metal-dark')} />
      <g transform={upright} stroke={v('meter-label')}><TurnArrow speed={sim.speed} r={30} /></g>
    </>
  )
}

/** Turns per second on one battery: slow enough to see the direction. */
const TURNS = 1.1
const INERTIA = 0.25

/** Whatever turns with the shaft. It picks up speed and runs down like a real motor. */
function Rotor({ speed, children }: { speed: number; children: ReactNode }) {
  const ref = useRef<SVGGElement>(null)
  const state = useRef({ angle: 0, now: 0, target: 0 })
  const driven = Math.abs(speed) > 0.01
  useEffect(() => void (state.current.target = driven ? speed : 0), [speed, driven])
  useEffect(() => {
    const s = state.current
    if (reducedMotion() || (!driven && s.now === 0)) return
    const stop = everyFrame((dt) => {
      s.now += (s.target - s.now) * (1 - Math.exp(-dt / INERTIA))
      if (s.target === 0 && Math.abs(s.now) < 0.02) {
        s.now = 0
        stop()
      }
      s.angle = (s.angle + 360 * TURNS * s.now * dt) % 360
      ref.current?.setAttribute('transform', `rotate(${s.angle.toFixed(1)})`)
    })
    return stop
  }, [driven])
  return <g ref={ref}>{children}</g>
}

/** Over the top of the motor, in the direction it turns. */
function TurnArrow({ speed, r }: { speed: number; r: number }) {
  if (Math.abs(speed) < 0.05) return null
  const [x, y] = [r * Math.cos(Math.PI / 6), -r / 2]
  return (
    <g transform={speed < 0 ? 'scale(-1 1)' : undefined} strokeWidth="4" strokeLinecap="round" fill="none">
      <path d={`M${-x} ${y}A${r} ${r} 0 0 1 ${x} ${y}`} />
      <path d={`M${x - 9.5} ${y - 1.5}L${x + 0.5} ${y + 1}L${x + 2.5} ${y - 9}`} />
    </g>
  )
}

/** Where its value fits next to the contact, for every quarter turn. */
const KNOB_LABEL = { 0: [27, 42], 90: [-27, 42], 180: [27, -34], 270: [27, 42] }

function PotentiometerPicture({ part, sim, upright, flow }: Inner) {
  return (
    <>
      <g className="plate">
        <path d="M-60 0H-46M46 0H60M0 46V60" stroke={v('copper')} strokeWidth="8" />
        <Tile x={-50} y={-50} w={100} h={100} />
      </g>
      <KnobBody part={part} sim={sim} flow={flow} />
      <text className="value small" transform={`${upright} translate(${KNOB_LABEL[part.rot]})`}>{formatValue(part)}</text>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

const RING = `M${-TRACK} 0A${TRACK} ${TRACK} 0 0 1 ${TRACK} 0`

/** The resistor is a half ring around the knob. An arm under the knob touches it where the knob points. */
export function KnobBody({ part, sim, flow, base }: { part: Part; sim: PartSim; flow?: ReactNode; base?: boolean }) {
  const turn = { transform: `rotate(${180 * ((part.knob ?? 0.5) - 0.5)}deg)` }
  return (
    <>
      {base && <rect x="-45" y="-45" width="90" height="90" rx="14" fill={v('chip')} />}
      {base && <rect x="-45" y="-45" width="90" height="90" rx="14" fill={SHADE} />}
      <path d={`M-50 0H${-TRACK}M${TRACK} 0H50M0 0V50`} stroke={METAL} strokeWidth="5" />
      <path d={RING} stroke={sim.over ? '#59605f' : v('resistor')} strokeWidth={2 * TRACK_HALF} fill="none" />
      <path d={RING} stroke="rgb(0 0 0 / .2)" strokeWidth="1.5" fill="none" transform={`scale(${(TRACK - TRACK_HALF) / TRACK})`} />
      <path d={RING} stroke="rgb(0 0 0 / .2)" strokeWidth="1.5" fill="none" transform={`scale(${(TRACK + TRACK_HALF) / TRACK})`} />
      <path className="turned" d={`M0 0V${-TRACK - TRACK_HALF}`} stroke={v('knob')} strokeWidth="9" strokeLinecap="round" style={turn} />
      {flow}
      <g className="turned" style={turn}>
        <circle r={CAP} fill={v('knob')} />
        <path d="M0-4V-20" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
      </g>
      <circle r={CAP} fill={SHADE} />
    </>
  )
}

function TiltPicture({ part, sim, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H-40M40 0H50" stroke={v('copper')} strokeWidth="6" />
        {flow}
      </Plate>
      <TiltBody sim={sim} />
      <g className="around" transform={`translate(-31 -24) ${upright}`}><Leaning lean={part.lean!} /></g>
    </>
  )
}

/** A glass tube with two pins at one end. When it leans that way, the ball rolls down and connects them. */
export function TiltBody({ sim }: { sim: PartSim }) {
  return (
    <>
      <rect x="-41" y="-15" width="82" height="30" rx="15" fill={v('glass')} stroke={v('filament-off')} strokeWidth="2.5" />
      <path d="M-41 0H-30L-26 11H30L34 7" stroke={v('copper')} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M41 0H36L34-7H27" stroke={v('copper')} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <g className="ball" style={{ transform: `translateX(${(24 * sim.ball).toFixed(1)}px)` }}>
        <circle r="10" fill="#8f97a8" />
        <circle cx="-3" cy="-3.5" r="3.4" fill="#fff" opacity=".8" />
      </g>
    </>
  )
}

/** Something that stands on the ground, or leans to one side. */
export function Leaning({ lean }: { lean: number }) {
  return (
    <>
      <circle r="13.5" fill="#bfe4ff" />
      <path d="M-12.2 6A13.5 13.5 0 0 0 12.2 6Z" fill="#5db56a" />
      <g className="leaning" style={{ transform: `rotate(${(90 * lean).toFixed(0)}deg)`, transformOrigin: `${lean > 0 ? 5 : lean < 0 ? -5 : 0}px 6px` }}>
        <rect x="-5" y="-7" width="10" height="13" rx="2" fill="#ff6b4a" />
        <path d="M-2-3.5H2" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      </g>
    </>
  )
}

function SensorPicture({ part, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H50" stroke={METAL} strokeWidth="5" />
        {flow}
      </Plate>
      <text className="value small" transform={`${upright} translate(0 ${isVertical(part) ? 46 : 31})`}>{formatValue(part)}</text>
      <rect className="plate shadow" x="-50" y="-34" width="100" height="68" rx="16" fill={NIGHT} opacity={0.4 * (1 - part.shine!)} />
      <SensorBody part={part} upright={upright} />
    </>
  )
}

const NIGHT = '#141a44'

/** The winding line on top is what notices the light. Next to it is where the light comes from. */
export function SensorBody({ part, upright }: { part: Part; upright: string }) {
  return (
    <>
      <circle r="19" fill={v('sensor')} />
      <path d="M-15-9H8A4.5 4.5 0 0 1 8 0H-8A4.5 4.5 0 0 0-8 9H15" stroke={v('sensor-track')} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <circle r="19" fill={SHADE} />
      <circle className="shadow" r="19" fill={NIGHT} opacity={0.55 * (1 - part.shine!)} />
      <g className="around" transform={`translate(-31 -17) ${upright}`}><Sky shine={part.shine!} /></g>
    </>
  )
}

/** Sun, sunset or moon. It brings its own sky, so it can be seen on every colour. */
export function Sky({ shine }: { shine: number }) {
  if (shine >= 0.25 && shine <= 0.75) return (
    <>
      <circle r="13.5" fill="#ff8f4d" />
      <path d="M-6.5 4A6.5 6.5 0 0 1 6.5 4Z" fill="#ffe04a" />
      <path d="M0-5V-8M-6.4-2.4L-8.5-4.5M6.4-2.4L8.5-4.5" stroke="#ffe04a" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M-12.9 4H12.9A13.5 13.5 0 0 1-12.9 4Z" fill={NIGHT} />
      <circle r="13.5" fill="none" stroke="#fff" strokeWidth="2.5" />
    </>
  )
  const day = shine > 0.5
  return (
    <>
      <circle r="13.5" fill={day ? '#4fb3f7' : NIGHT} stroke="#fff" strokeWidth="2.5" />
      {day ? (
        <g stroke="#ffe04a" fill="#ffe04a" strokeWidth="2.4" strokeLinecap="round">
          <path d="M0-8.3V-10M0 8.3V10M-8.3 0H-10M8.3 0H10M-5.9-5.9L-7.1-7.1M5.9-5.9L7.1-7.1M-5.9 5.9L-7.1 7.1M5.9 5.9L7.1 7.1" opacity={2 * shine - 1} />
          <circle r="5.2" stroke="none" />
        </g>
      ) : (
        <path d="M3-8.5A8.6 8.6 0 1 0 8.5 3A6.8 6.8 0 0 1 3-8.5Z" fill="#ffeeb0" />
      )}
    </>
  )
}

/** Sets the colors of an LED for everything inside. Without a color it stays red. */
export const tintClass = (tint?: Tint) => (tint && tint !== 'red' ? `tint-${tint}` : undefined)

function LedPicture({ part, sim, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H-42V29H-9V12" stroke={METAL} strokeWidth="5" fill="none" strokeLinejoin="round" />
        <path d="M50 0H27V19H9V12" stroke={METAL} strokeWidth="5" fill="none" strokeLinejoin="round" />
        {flow}
      </Plate>
      <path d="M-36-23V-11M-42-17H-30" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <LedBody light={glow(sim.light)} over={sim.over} tint={part.tint} />
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function ThermistorPicture({ part, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H50" stroke={METAL} strokeWidth="5" />
        {flow}
      </Plate>
      <text className="value small" transform={`${upright} translate(0 ${isVertical(part) ? 46 : 31})`}>{formatValue(part)}</text>
      <ThermistorBody part={part} upright={upright} />
    </>
  )
}

const HOT = '#ff5230'
const COLD = '#3f8fe6'

/** A small disc that takes on the heat around it. Next to it is where the heat or the cold comes from. */
export function ThermistorBody({ part, upright }: { part: Part; upright: string }) {
  return (
    <>
      <circle r="19" fill={COLD} />
      <circle className="shadow" r="19" fill={HOT} opacity={part.heat} />
      <circle r="19" fill={SHADE} />
      <g transform={upright}>
        <path d="M0-9.5V7" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
        <circle cy="7.5" r="7" fill="#fff" />
        <circle cy="7.5" r="4.2" fill={HOT} />
        <path d={`M0 7V${(4 - 13 * part.heat!).toFixed(1)}`} stroke={HOT} strokeWidth="4" strokeLinecap="round" />
      </g>
      <g className="around" transform={`translate(-31 -17) ${upright}`}><Climate heat={part.heat!} /></g>
    </>
  )
}

/** A snowflake, a warm day or a flame. */
export function Climate({ heat }: { heat: number }) {
  const warm = heat >= 0.15 && heat <= 0.7
  return (
    <>
      <circle r="13.5" fill={heat < 0.15 ? COLD : warm ? '#ffb52e' : '#b3261a'} stroke="#fff" strokeWidth="2.5" />
      {heat < 0.15 ? (
        <path d="M0-8.5V8.5M-7.4-4.2L7.4 4.2M-7.4 4.2L7.4-4.2M-2.4-7.6L0-5.2L2.4-7.6M-2.4 7.6L0 5.2L2.4 7.6M-7.8-1.4L-4.6-2.6L-5.2-6M7.8 1.4L4.6 2.6L5.2 6M-7.8 1.4L-4.6 2.6L-5.2 6M7.8-1.4L4.6-2.6L5.2-6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      ) : warm ? (
        <path d="M-5.5-6.5Q-9-3.2-5.5 0T-5.5 6.5M0-6.5Q-3.5-3.2 0 0T0 6.5M5.5-6.5Q2-3.2 5.5 0T5.5 6.5" stroke="#8a3b00" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      ) : (
        <>
          <path d="M-0.5-10C1-6 7-3.5 7 2.5A7 7 0 0 1-7 2.5C-7-0.5-5-2-4.5-4.5C-3-4-2.6-3-2.4-2C-1-4.5-1.5-7.5-0.5-10Z" fill="#ff9d2e" />
          <path d="M0.4-1.5C1-0.2 3.4 1 3.4 4A3.4 3.4 0 0 1-3.4 4C-3.4 1.6-0.6 1-0.4-1.5Z" fill="#ffe36b" />
        </>
      )}
    </>
  )
}

function DiodePicture({ sim, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H50" stroke={METAL} strokeWidth="5" />
        {flow}
      </Plate>
      <DiodeBody sim={sim} />
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

/** As on a real one, a stripe marks the end where the current comes out. The arrow lights up while current passes. */
export function DiodeBody({ sim }: { sim: PartSim }) {
  return (
    <>
      <rect x="-35" y="-19" width="70" height="38" rx="9" fill={sim.over ? '#59605f' : v('chip')} />
      <rect x="17" y="-19" width="9" height="38" fill={METAL} />
      <rect x="-35" y="-19" width="70" height="38" rx="9" fill={SHADE} />
      <path d={ARROW} fill={v('window')} stroke={v('window')} strokeWidth="5" strokeLinejoin="round" />
      <path d={ARROW} fill="#fff" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" opacity={sim.over ? 0.3 : 0.75 * (1 - sim.open)} />
      <path className="lit" d={ARROW} fill={v('charge')} stroke={v('charge')} strokeWidth="2.5" strokeLinejoin="round" opacity={sim.over ? 0 : sim.open} />
    </>
  )
}

const ARROW = 'M-24-4H-10V-11L9 0L-10 11V4H-24Z'

const DOME = 'M-17 5V-16A17 17 0 0 1 17-16V5Z'

export function LedBody({ light, over, tint = 'red' }: { light: number; over: boolean; tint?: Tint }) {
  return (
    <g className={tintClass(tint)}>
      <path d={DOME} fill={over ? '#59605f' : v('led-off')} />
      <path className="lit" d={DOME} fill={`url(#led-${tint})`} opacity={Math.min(1, light * 1.4)} />
      <path d={DOME} fill={SHADE} />
      <rect x="-23" y="4" width="44" height="10" rx="3.5" fill={over ? '#4a504f' : v('led-base')} />
      <path d="M-9-3V-14A9 9 0 0 1-4-22" stroke="#fff" strokeWidth="4.5" fill="none" opacity=".7" strokeLinecap="round" />
    </g>
  )
}

function BuzzerPicture({ sim, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H50" stroke={METAL} strokeWidth="5" />
        {flow}
      </Plate>
      <path d="M-43-31V-19M-49-25H-37" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <BuzzerBody sim={sim} upright={upright} />
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

/** Seen from above: a round can with a hole that the sound comes out of. */
export function BuzzerBody({ sim, upright }: { sim: PartSim; upright: string }) {
  const [left, right] = [180, 0].map((turn) => <g key={turn} transform={`rotate(${turn})`}><Waves loudness={sim.light} radii={[33, 42]} /></g>)
  return (
    <>
      <g transform={upright}>{left}{right}</g>
      <g className={sim.light > 0.03 ? 'buzzing' : undefined}>
        <circle r="25" fill={sim.over ? '#59605f' : v('chip')} />
        <circle r="25" fill={SHADE} />
        <circle r="16.5" fill="none" stroke="#fff" strokeWidth="2" opacity=".28" />
        <circle r="6.5" fill="#0b0d14" />
        <circle r="6.5" fill="none" stroke="#fff" strokeWidth="2" opacity=".45" />
      </g>
    </>
  )
}

function SpeakerPicture({ sim, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H50" stroke={METAL} strokeWidth="5" />
        {flow}
      </Plate>
      <SpeakerBody sim={sim} upright={upright} />
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

/** The higher the tone, the closer its waves are together. */
const radiiOf = (hz: number, from: number) => (hz >= 440 ? [0, 5.5, 11, 16.5] : hz >= 190 ? [0, 8, 16] : [0, 13]).map((r) => from + r)

/** Seen from the front: a paper cone in a metal ring, with a cap in the middle. */
export function SpeakerBody({ sim, upright }: { sim: PartSim; upright: string }) {
  return (
    <>
      <g transform={upright}>{[180, 0].map((turn) => <g key={turn} transform={`rotate(${turn})`}><Waves loudness={sim.light} radii={radiiOf(sim.tone, 32)} fine /></g>)}</g>
      <circle r="27" fill={METAL} />
      <circle r="27" fill={SHADE} />
      {[45, 135, 225, 315].map((a) => <circle key={a} r="2" cx={24 * Math.cos((a * Math.PI) / 180)} cy={24 * Math.sin((a * Math.PI) / 180)} fill={INK} opacity=".55" />)}
      <g className={sim.light > 0.03 ? 'buzzing' : undefined}>
        <circle r="20.5" fill={sim.over ? '#59605f' : v('chip')} />
        <circle r="15" fill="none" stroke="#fff" strokeWidth="1.5" opacity=".2" />
        <circle r="8.5" fill={v('coil-light')} />
        <circle r="8.5" fill={SHADE} />
      </g>
    </>
  )
}

/** Sound going to the right: one arc when it is quiet, all of them when it is loud. */
function Waves({ loudness, radii, fine }: { loudness: number; radii: number[]; fine?: boolean }) {
  const seen = radii.map((_, i) => (i === 0 ? 6 * loudness : 2.5 * (loudness - 0.3 - 0.15 * i))).map((share) => Math.max(0, Math.min(1, share)))
  return (
    <g className={fine ? 'waves fine' : 'waves'}>
      {radii.map((r, i) => {
        const [x, y] = [r * Math.cos(0.42), r * Math.sin(0.42)].map((n) => Number(n.toFixed(1)))
        return seen[i] > 0 && <path key={r} d={`M${x} ${-y}A${r} ${r} 0 0 1 ${x} ${y}`} opacity={seen[i]} />
      })}
    </g>
  )
}

function CapacitorPicture({ part, sim, upright, flow }: Inner) {
  return (
    <>
      <Plate>
        <path d="M-50 0H50" stroke={METAL} strokeWidth="5" />
        {flow}
      </Plate>
      <CapacitorBody sim={sim} />
      <path d="M-41-27V-17M-46-22H-36" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <text className="value small" transform={`${upright} translate(0 ${part.rot === 270 ? -36.5 : part.rot === 90 ? 46 : 30.5})`}>{formatValue(part)}</text>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

/** The can shows how full it is. Its striped end is the negative one, as on a real part. */
export function CapacitorBody({ sim }: { sim: PartSim }) {
  const charge = Math.max(0, Math.min(1, sim.volts / BATTERY_VOLTS))
  return (
    <g className={sim.over ? 'shake' : undefined}>
      <rect x="-34" y="-20" width="68" height="38" rx="10" fill={sim.over ? '#59605f' : v('can')} />
      <path d="M17-20H24A10 10 0 0 1 34-10V8A10 10 0 0 1 24 18H17Z" fill={v('can-stripe')} />
      <rect x="-34" y="-20" width="68" height="38" rx="10" fill={SHADE} />
      <path d="M25.5-6V4" stroke={v('can')} strokeWidth="4.5" strokeLinecap="round" />
      <rect x="-27" y="-13" width="38" height="24" rx="7" fill={v('window')} />
      <rect className="charge" x="-24" y="-10" width="32" height="18" rx="4.5" fill={v('charge')} style={{ transform: `scaleX(${charge})`, transformOrigin: '8px 0' }} />
    </g>
  )
}

/** The names of the legs, next to where they leave the body. They stay readable however the part is turned. */
const LEGS = ['C', 'B', 'E']
const legNames = (upright: string, spots: [number, number][]) =>
  LEGS.map((name, i) => <text key={name} className="value small" transform={`translate(${spots[i]}) ${upright} translate(0 5)`}>{name}</text>)

function TransistorPicture({ sim, upright, flow }: Inner) {
  return (
    <>
      <g className="plate">
        <path d="M20-60V-46M-60 0H-46M20 46V60" stroke={v('copper')} strokeWidth="8" />
        <Tile x={-50} y={-50} w={100} h={100} />
      </g>
      <path d="M20-50V50M-50 0H0" stroke={METAL} strokeWidth="5" />
      {legNames(upright, [[2, -39], [-32, -15], [2, 39]])}
      <g transform="translate(12 0)"><TransistorBody sim={sim} /></g>
      {flow}
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

const CASE = 'M-15-28H-2A28 28 0 0 1-2 28H-15A6 6 0 0 1-21 22V-22A6 6 0 0 1-15-28Z'

/** Seen from above. The base current pulls a gate aside and clears the way from C at the top to E at the bottom. */
export function TransistorBody({ sim, flip }: { sim: PartSim; flip?: boolean }) {
  return (
    <g transform={flip ? 'scale(1 -1)' : undefined}>
      <path d={CASE} fill={sim.over ? '#59605f' : v('chip')} />
      <path d={CASE} fill={SHADE} />
      <path d="M8-17V17M-13 0H8" stroke={v('window')} strokeWidth="13" strokeLinecap="round" />
      <path className="lit" d="M8-17V17" stroke={v('charge')} strokeWidth="8" strokeLinecap="round" opacity={sim.over ? 0 : sim.open} />
      <path className="gate" d="M-13 0H9" stroke={v('knob')} strokeWidth="9" strokeLinecap="round" style={{ transform: `scaleX(${1 - 0.62 * sim.open})`, transformOrigin: '-13px 0' }} />
    </g>
  )
}

const LEVER_ANGLE = 21.8

function RelayPicture({ sim, flow }: Inner) {
  const on = Math.abs(sim.volts) > 0.8
  return (
    <>
      <g className="plate">
        <path d="M-80-40H-66M-80 40H-66M66-40H80M66 0H80M66 40H80" stroke={v('copper')} strokeWidth="8" />
        <Tile x={-70} y={-62} w={140} h={124} />
      </g>
      <path d="M-70-40H-50M52-40H70M52 0H70" stroke={v('copper')} strokeWidth="6" />
      <path d="M-70 40H70" stroke={METAL} strokeWidth="5" />
      <rect x="-10" y="6" width="20" height="50" rx="5" fill={on ? v('knob') : v('lever')} />
      <rect x="-38" y="21" width="76" height="36" rx="9" fill={v('coil')} />
      <path d="M-27 21V57M-16 21V57M-5 21V57M6 21V57M17 21V57M28 21V57" stroke={v('coil-light')} strokeWidth="4" />
      <rect x="-38" y="21" width="76" height="36" rx="9" fill={SHADE} />
      {on && <path className="pull" d="M-17 14Q0 1 17 14M-24 6Q0-12 24 6" stroke={v('knob')} strokeWidth="4" strokeLinecap="round" />}
      <g fill={v('copper')}>
        <circle cx="50" cy="-40" r="8" />
        <circle cx="50" cy="0" r="8" />
        <circle cx="-50" cy="-40" r="9.5" />
      </g>
      <g className={sim.rattling ? 'rattle' : undefined}>
        <g className="lever quick" style={{ transform: `rotate(${sim.rattling ? LEVER_ANGLE / 2 : sim.pulled ? LEVER_ANGLE : 0}deg)`, transformOrigin: '-50px -40px' }}>
          <path d="M-50-40H48" stroke={v('lever')} strokeWidth="8.5" strokeLinecap="round" />
        </g>
      </g>
      <circle cx="-50" cy="-40" r="3.5" fill={v('tile')} />
      {flow}
    </>
  )
}

/** The number as printed on a display, with a real minus sign. */
const pretty = (digits: string) => digits.replace('-', '−')

/** The display and the knob always stand upright. Only the two contacts turn with the part. */
function MeterPicture({ part, sim, upright, flow }: Inner) {
  return (
    <>
      <path d="M-80 0H-60" stroke={v('meter-plus')} strokeWidth="9" />
      <path d="M60 0H80" stroke={v('meter-minus')} strokeWidth="9" />
      <rect x="-64" y="-64" width="128" height="128" rx="20" fill={v('meter')} />
      {flow}
      <g transform={upright}><MeterFace part={part} sim={sim} /></g>
      <g stroke={v('meter-label')} strokeWidth="3.5" strokeLinecap="round">
        <path d="M-61 0H-51M-56-5V5" />
        <path d="M-5 0H5" transform={`translate(56 0) ${upright}`} />
      </g>
    </>
  )
}

/** The same multimeter beside a breadboard, with both sockets on the side where the cables leave. */
export function MeterBeside({ part, sim, sockets }: { part: Part; sim: PartSim; sockets: { x: number; y: number }[] }) {
  const inwards = (n: number) => (Math.abs(n) === 64 ? n * (56 / 64) : n)
  const [plus, minus] = sockets.map((s) => `translate(${inwards(s.x)} ${inwards(s.y)})`)
  return (
    <>
      <rect className="part-shadow" x="-58" y="-54" width="128" height="128" rx="20" />
      <rect x="-64" y="-64" width="128" height="128" rx="20" fill={v('meter')} />
      <MeterFace part={part} sim={sim} />
      <g stroke={v('meter-label')} strokeWidth="3.5" strokeLinecap="round">
        <path d="M-5 0H5M0-5V5" transform={plus} />
        <path d="M-5 0H5" transform={minus} />
      </g>
    </>
  )
}

const KNOB = [{ letter: 'V', x: -37, y: 42, angle: -80 }, { letter: 'Ω', x: 0, y: 11, angle: 0 }, { letter: 'A', x: 37, y: 42, angle: 80 }]

function MeterFace({ part, sim }: { part: Part; sim: PartSim }) {
  const { digits, unit } = display(part, sim)
  const mode = part.mode ?? 'V'
  return (
    <>
      <rect x="-64" y="-64" width="128" height="128" rx="20" fill={SHADE} />
      <rect x="-50" y="-49" width="100" height="40" rx="10" fill={v('screen')} />
      <text className="digits" x="44" y="-19" style={{ fontSize: digits.length > 4 ? 22 : 29 }}>
        {pretty(digits)}<tspan dx="4" style={{ fontSize: 16 }}>{unit}</tspan>
      </text>
      <g className="knob-letters">
        {KNOB.map(({ letter, x, y }) => <text key={letter} className={letter === mode ? 'on' : undefined} x={x} y={y}>{letter}</text>)}
      </g>
      <circle cy="33" r="16.5" fill={v('meter-knob')} />
      <circle cy="33" r="16.5" fill={SHADE} />
      <path className="lever" d="M0 33V21" stroke={v('knob')} strokeWidth="6" strokeLinecap="round" style={{ transform: `rotate(${KNOB.find((k) => k.letter === mode)!.angle}deg)`, transformOrigin: '0 33px' }} />
    </>
  )
}

const line = { stroke: INK, strokeWidth: 3, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function BatterySymbol({ sim, upright, part }: Inner) {
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <path d="M-60 0H-7M7 0H60M-7-24V24" />
        <path d="M7-12V12" strokeWidth="7" strokeLinecap="butt" />
        <path d="M-24-18V-6M-30-12H-18" strokeWidth="2.5" />
      </g>
      <text className="value small" transform={`${upright} translate(${isVertical(part) ? '40 5' : '0 44'})`}>4.5 V</text>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function SolarSymbol({ part, upright }: Inner) {
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-29M29 0H60" />
        <circle r="29" fill={PAPER} />
        <path d="M-29 0H-5M5 0H29M-5-15V15" />
        <path d="M5-7V7" strokeWidth="7" strokeLinecap="butt" />
        <path d="M-44-20V-8M-50-14H-38" strokeWidth="2.5" />
        <path className="shadow" d="M10-50L3-31M-4-37L3-31L6.5-40M27-44L18-26M12-33L18-26L22-35" strokeWidth="2.5" opacity={0.3 + 0.7 * part.shine!} />
      </g>
      <g transform={`translate(-24 -40) ${upright}`}><Sky shine={part.shine!} /></g>
    </>
  )
}

function LampSymbol({ part, sim, upright, flow }: Inner) {
  const light = glow(sim.light)
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-26M26 0H60" />
        <circle r="26" fill={PAPER} />
        <circle className="lit" r="26" fill={v('light')} stroke="none" opacity={Math.min(1, light)} />
        <circle r="26" />
        {!part.out && <path d="M-18.4-18.4L18.4 18.4M-18.4 18.4L18.4-18.4" />}
      </g>
      {flow}
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function SwitchSymbol({ part, flow }: Inner) {
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-30M30 0H60" />
        <path
          className="lever" d="M-30 0H31"
          style={{ transform: `rotate(${part.closed ? 0 : -30}deg)`, transformOrigin: '-30px 0' }}
        />
        <circle cx="-30" r="4" fill={INK} />
        <circle cx="30" r="4" fill={part.closed ? INK : PAPER} />
      </g>
      {flow}
    </>
  )
}

function TiltSymbol({ part, sim, upright, flow }: Inner) {
  const closed = sim.ball === 1
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-40" />
        <path d="M40 0H60" />
        <rect x="-40" y="-15" width="80" height="30" rx="15" fill={PAPER} />
        <path d="M-40 0H-32L-28 9H30M40 0H36L33-9H26" strokeWidth="2.5" />
        <circle className="ball" r="8" fill={closed ? INK : PAPER} style={{ transform: `translateX(${(25 * sim.ball).toFixed(1)}px)` }} />
      </g>
      {flow}
      <g transform={`translate(-31 -34) ${upright}`}><Leaning lean={part.lean!} /></g>
    </>
  )
}

function ButtonSymbol({ part, flow }: Inner) {
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-26M26 0H60" />
        <path className="cap" d="M-30-6H30M0-6V-24M-11-24H11" style={{ transform: `translateY(${part.closed ? 1 : -11}px)` }} />
        <circle cx="-26" r="4" fill={part.closed ? INK : PAPER} />
        <circle cx="26" r="4" fill={part.closed ? INK : PAPER} />
      </g>
      {flow}
    </>
  )
}

function MotorSymbol({ sim, upright, flow }: Inner) {
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <path d="M-60 0H-26M26 0H60" />
        <circle r="26" fill={PAPER} />
        <path d="M-46-19V-7M-52-13H-40" strokeWidth="2.5" />
      </g>
      {flow}
      <g transform={upright}>
        <text className="value letter" y="9.5">M</text>
        <g stroke={INK}><TurnArrow speed={sim.speed} r={35} /></g>
      </g>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function ResistorSymbol({ part, upright, flow }: Inner) {
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-32M32 0H60" />
        <rect x="-32" y="-13" width="64" height="26" fill={PAPER} />
      </g>
      {flow}
      <text className="value" transform={`${upright} translate(${isVertical(part) ? '40 5' : '0 34'})`}>{formatValue(part)}</text>
    </>
  )
}

function PotentiometerSymbol({ part, upright, flow }: Inner) {
  const x = SLIDE * (2 * (part.knob ?? 0.5) - 1)
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-32M32 0H60" />
        <rect x="-32" y="-13" width="64" height="26" fill={PAPER} />
        <path d={`M0 60V38H${x}V16`} />
        <path d={`M${x - 6} 25L${x} 14L${x + 6} 25Z`} fill={INK} strokeWidth="1.5" />
      </g>
      {flow}
      <text className="value" transform={`${upright} translate(${[[0, -24], [44, 5], [0, 34], [-44, 5]][part.rot / 90]})`}>{formatValue(part)}</text>
    </>
  )
}

function SensorSymbol({ part, upright, flow }: Inner) {
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-32M32 0H60" />
        <rect x="-32" y="-13" width="64" height="26" fill={PAPER} />
        <path className="shadow" d="M-11-38L1-19M-7.5-22L1-19L1.5-28M7-38L19-19M10.5-22L19-19L19.5-28" strokeWidth="2.5" opacity={0.3 + 0.7 * part.shine!} />
      </g>
      {flow}
      <g transform={`translate(-31 -32) ${upright}`}><Sky shine={part.shine!} /></g>
      <text className="value" transform={`${upright} translate(${isVertical(part) ? (part.rot === 90 ? '-44 5' : '44 5') : part.rot === 180 ? '0 -24' : '0 34'})`}>{formatValue(part)}</text>
    </>
  )
}

function ThermistorSymbol({ part, upright, flow }: Inner) {
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-32M32 0H60" />
        <rect x="-32" y="-13" width="64" height="26" fill={PAPER} />
        <path d="M-34 22H-22L24-22" strokeWidth="2.5" />
      </g>
      {flow}
      <g transform={`translate(-31 -32) ${upright}`}><Climate heat={part.heat!} /></g>
      <text className="value" transform={`${upright} translate(${isVertical(part) ? (part.rot === 90 ? '-48 5' : '48 5') : part.rot === 180 ? '0 -28' : '6 38'})`}>{formatValue(part)}</text>
    </>
  )
}

const EIGHT_LEGS = LEG_X.map((x, pin) => (pin < 4 ? `M${x} 80V66` : `M${x}-80V-66`)).join('')
const eightNames = (names: string[], upright: string, y: number, busy?: Set<number>) =>
  names.map((name, pin) => (
    <g key={pin} transform={`translate(${LEG_X[pin]} ${pin < 4 ? y : -y}) ${upright}`} className={busy?.has(pin) ? 'busy' : undefined}>
      {busy?.has(pin) && <rect x="-19.5" y="-9" width="39" height="18" rx="7" />}
      <text className={name.length > 1 ? 'value small word' : 'value small'} y={name.length > 1 ? 4 : 5}>{name}</text>
    </g>
  ))

function DisplayPicture({ sim, upright }: Inner) {
  return (
    <>
      <g className="plate">
        <path d={EIGHT_LEGS} stroke={v('copper')} strokeWidth="8" />
        <Tile x={-74} y={-72} w={148} h={144} />
        {eightNames(LEG_NAMES, upright, 61)}
      </g>
      <DisplayFace sim={sim} />
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function DisplaySymbol({ sim, upright }: Inner) {
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <path className="plate" d={EIGHT_LEGS.replaceAll('66', '58')} />
        <rect x="-72" y="-58" width="144" height="116" fill={PAPER} />
      </g>
      <g className="outlined"><Digit sim={sim} dx={15} dy={26} t={9} /></g>
      <g className="plate">{eightNames(LEG_NAMES, upright, 46)}</g>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function TimerPicture({ sim, upright }: Inner) {
  return (
    <>
      <g className="plate">
        <path d={EIGHT_LEGS} stroke={v('copper')} strokeWidth="8" />
        <Tile x={-82} y={-72} w={164} h={144} />
        {eightNames(CHIP_LEGS, upright, 58, busyLegs(sim))}
      </g>
      <ChipFace sim={sim} />
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function TimerSymbol({ sim, upright }: Inner) {
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <path className="plate" d={EIGHT_LEGS.replaceAll('66', '58')} />
        <rect x="-82" y="-58" width="164" height="116" fill={PAPER} />
      </g>
      <text className="value" transform={upright} y="8" style={{ fontSize: 22 }}>555</text>
      <g className="plate">{eightNames(CHIP_LEGS, upright, 45, busyLegs(sim))}</g>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function LedSymbol({ part, sim, upright, flow }: Inner) {
  const light = glow(sim.light)
  return (
    <g className={tintClass(part.tint)}>
      <circle className="lit" r="26" fill={v('led')} opacity={Math.min(0.4, light * 0.6)} />
      <g {...line}>
        <path d="M-60 0H-15M15 0H60" />
        <path d="M-15-17V17L15 0Z" fill={sim.over ? '#59605f' : part.tint ? v('led-off') : PAPER} />
        <path d="M15-17V17" />
        <path d="M3-22L13-36M7-34L13-36L14-29.5M14-19L24-33M18-31L24-33L25-26.5" strokeWidth="2.5" />
      </g>
      {flow}
      {sim.over && <Smoke upright={upright} />}
    </g>
  )
}

function DiodeSymbol({ sim, upright, flow }: Inner) {
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <path d="M-60 0H-15M15 0H60" />
        <path d="M-15-17V17L15 0Z" fill={sim.over ? '#59605f' : INK} />
        <path d="M15-17V17" strokeWidth="4" strokeLinecap="butt" />
      </g>
      {flow}
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function SpeakerSymbol({ sim, upright, flow }: Inner) {
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <path d="M-60 0H-14M14 0H60" />
        <path d="M-14-9V9H14V-9L28-27H-28Z" fill={PAPER} />
        <path d="M-14-9H14" strokeWidth="2.5" />
      </g>
      {flow}
      <g transform="translate(0 -14) rotate(-90)"><Waves loudness={sim.light} radii={radiiOf(sim.tone, 20)} fine /></g>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function BuzzerSymbol({ sim, upright, flow }: Inner) {
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <path d="M-60 0H-38V20H-11V4M11 4V20H38V0H60" />
        <path d="M-24 4A24 24 0 0 1 24 4Z" fill={PAPER} />
        <path d="M-50-21V-9M-56-15H-44" strokeWidth="2.5" />
      </g>
      {flow}
      <g transform="translate(0 4) rotate(-90)"><Waves loudness={sim.light} radii={[32, 40]} /></g>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function CapacitorSymbol({ part, sim, upright, flow }: Inner) {
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <path d="M-60 0H-7M7 0H60" />
        <path d="M-7-22V22M7-22V22" strokeWidth="4.5" strokeLinecap="butt" />
        <path d="M-22-19V-7M-28-13H-16" strokeWidth="2.5" />
      </g>
      {flow}
      <text className="value" transform={`${upright} translate(${isVertical(part) ? '58 5' : '0 42'})`}>{formatValue(part)}</text>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function RelaySymbol({ sim, flow }: Inner) {
  return (
    <>
      <g {...line}>
        <path d="M-80 40H-26M26 40H80" />
        <rect x="-26" y="26" width="52" height="28" fill={Math.abs(sim.volts) > 0.8 ? v('knob') : PAPER} />
        <path d="M-80-40H-50M50-40H80M50 0H80" />
        <path d={sim.pulled ? 'M0-20V26' : 'M0-40V26'} strokeDasharray="6 7" strokeWidth="2" strokeLinecap="butt" />
        <g className={sim.rattling ? 'rattle' : undefined}>
          <path className="lever quick" d="M-50-40H49" style={{ transform: `rotate(${sim.rattling ? LEVER_ANGLE / 2 : sim.pulled ? LEVER_ANGLE : 0}deg)`, transformOrigin: '-50px -40px' }} />
        </g>
        <circle cx="-50" cy="-40" r="4" fill={INK} />
        <circle cx="50" cy="-40" r="4" fill={sim.pulled ? PAPER : INK} />
        <circle cx="50" cy="0" r="4" fill={sim.pulled ? INK : PAPER} />
      </g>
      {flow}
    </>
  )
}

function TransistorSymbol({ sim, upright, flow }: Inner) {
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <circle cx="8" r="31" fill={PAPER} strokeWidth="2" />
        <path d="M-60 0H-6M20-60V-24L-6-9M-6 9L20 24V60" />
        <path d="M-6-18V18" strokeWidth="5.5" strokeLinecap="butt" />
        <path d="M17 22.5L3.5 21L9.5 11.5Z" fill={INK} strokeWidth="1.5" />
      </g>
      {flow}
      {legNames(upright, [[36, -40], [-38, -13], [36, 40]])}
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function MeterSymbol({ part, sim, upright, flow }: Inner) {
  const { digits, unit } = display(part, sim)
  return (
    <>
      <g {...line}>
        <path d="M-80 0H-30M30 0H80" />
        <circle r="30" fill={PAPER} />
        <path d="M-52-19V-7M-58-13H-46" strokeWidth="2.5" />
      </g>
      {flow}
      <g transform={upright}>
        <text className="value letter" y="10">{part.mode ?? 'V'}</text>
        <text className="value reading" x={isVertical(part) ? 68 : 0} y={isVertical(part) ? 7 : 55}>{`${pretty(digits)} ${unit}`}</text>
      </g>
    </>
  )
}

const PICTURE = {
  battery: BatteryPicture, solar: SolarPicture, lamp: LampPicture, switch: SwitchPicture, button: ButtonPicture, tilt: TiltPicture, resistor: ResistorPicture, potentiometer: PotentiometerPicture, sensor: SensorPicture, thermistor: ThermistorPicture, diode: DiodePicture, led: LedPicture, display: DisplayPicture, buzzer: BuzzerPicture, speaker: SpeakerPicture, motor: MotorPicture,
  capacitor: CapacitorPicture, relay: RelayPicture, transistor: TransistorPicture, timer: TimerPicture, meter: MeterPicture,
}
const SYMBOL = {
  battery: BatterySymbol, solar: SolarSymbol, lamp: LampSymbol, switch: SwitchSymbol, button: ButtonSymbol, tilt: TiltSymbol, resistor: ResistorSymbol, potentiometer: PotentiometerSymbol, sensor: SensorSymbol, thermistor: ThermistorSymbol, diode: DiodeSymbol, led: LedSymbol, display: DisplaySymbol, buzzer: BuzzerSymbol, speaker: SpeakerSymbol, motor: MotorSymbol,
  capacitor: CapacitorSymbol, relay: RelaySymbol, transistor: TransistorSymbol, timer: TimerSymbol, meter: MeterSymbol,
}

/** Shared gradients. Every theme sets their strength with its own variables. */
export function Paints() {
  const stop = (offset: number, color: string, opacity: string | number) => <stop offset={offset} style={{ stopColor: color, stopOpacity: opacity }} />
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <linearGradient id="shade" x2="0" y2="1">{stop(0, '#fff', v('gloss'))}{stop(0.42, '#fff', 0)}{stop(0.58, v('shade-color'), 0)}{stop(1, v('shade-color'), v('shade'))}</linearGradient>
        <linearGradient id="tile-shade" x2="0" y2="1">{stop(0, '#fff', v('tile-gloss'))}{stop(0.5, '#fff', 0)}{stop(1, v('shade-color'), v('tile-shade'))}</linearGradient>
        <radialGradient id="lamp-light" cy=".38" r=".62">{stop(0, v('light-core'), 1)}{stop(1, v('light'), 1)}</radialGradient>
        {TINTS.map((tint) => <radialGradient key={tint} id={`led-${tint}`} className={tintClass(tint)} cy=".38" r=".7">{stop(0, v('led-core'), 1)}{stop(1, v('led'), 1)}</radialGradient>)}
      </defs>
    </svg>
  )
}
