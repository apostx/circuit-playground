import type { ReactNode } from 'react'
import { isVertical } from '../circuit/geometry'
import type { PartSim } from '../circuit/simulate'
import { DEFAULT_OHMS, type Part } from '../circuit/types'
import { useText } from '../i18n'

export type View = 'picture' | 'schematic'

interface ArtProps {
  part: Part
  sim: PartSim
  view: View
  /** Drawn under the moving parts, along the part's own axis. */
  flow?: ReactNode
}

const INK = '#16263f'

/** Eyes judge light on a curve: a quarter of the power still looks about half as bright. */
export const glow = (light: number) => (light < 0.004 ? 0 : Math.min(1.35, Math.sqrt(light)))

export const formatOhms = (ohms: number) => (ohms >= 1000 ? `${ohms / 1000} kΩ` : `${ohms} Ω`)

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

function Plate({ children }: { children?: ReactNode }) {
  return (
    <>
      <g className="plate">
        <path d="M-60 0H-46M46 0H60" stroke="#d9a65a" strokeWidth="9" />
        <rect x="-50" y="-34" width="100" height="68" rx="13" fill="#f5f8ee" stroke={INK} strokeWidth="2.5" />
      </g>
      {children}
    </>
  )
}

function Smoke({ upright }: { upright: string }) {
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
      <path d="M-60 0H-50M46 0H60" stroke="#d9a65a" strokeWidth="9" />
      <g className={sim.over ? 'shake' : undefined}>
        <rect x="-55" y="-10" width="12" height="20" rx="4" fill="#c5d0d6" stroke={INK} strokeWidth="2.5" />
        <rect x="-47" y="-26" width="96" height="52" rx="9" fill="#e6ecef" stroke={INK} strokeWidth="2.5" />
        <path d="M-45.7-17a7.7 7.7 0 0 1 7.7-7.7H-14V24.7H-38a7.7 7.7 0 0 1-7.7-7.7Z" fill={sim.over ? '#ff4d2e' : '#ff9f3f'} />
        <path d="M-14-25V25" stroke={INK} strokeWidth="2.5" />
        <path d="M-40-17H42" stroke="#fff" strokeWidth="5" opacity=".55" strokeLinecap="round" />
        <g stroke={INK} strokeWidth="4.5" strokeLinecap="round">
          <path d="M-30-8V8M-38 0H-22" />
          <path d="M-8 0H8" transform={`translate(30 0) ${upright}`} />
        </g>
      </g>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function Bulb({ light, over }: { light: number; over: boolean }) {
  return (
    <g stroke={INK} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d="M-15 17C-15 7-29 3-29-16A29 29 0 0 1 29-16C29 3 15 7 15 17Z" fill={over ? '#59605f' : '#fff'} />
      <path className="lit" d="M-15 17C-15 7-29 3-29-16A29 29 0 0 1 29-16C29 3 15 7 15 17Z" fill="#ffd43b" stroke="none" opacity={Math.min(1, light)} />
      <path d="M-15 17C-15 7-29 3-29-16A29 29 0 0 1 29-16C29 3 15 7 15 17Z" />
      <path d="M-7 17L-13-17L-6-10L0-18L6-10L13-17L7 17" stroke={light > 0.05 ? '#e8590c' : INK} strokeWidth={light > 0.05 ? 3.2 : 2.2} />
      <path d="M-18-26A20 20 0 0 1-8-36" stroke="#fff" strokeWidth="4" opacity=".9" />
      <rect x="-16" y="17" width="32" height="20" rx="5" fill="#c5d0d6" />
      <path d="M-15 24H15M-15 30.5H15" strokeWidth="2" />
    </g>
  )
}

function LampPicture({ part, sim, upright, flow }: Inner) {
  const light = glow(sim.light)
  return (
    <>
      <Plate>{flow}</Plate>
      <circle r="24" fill="#dfe6e2" stroke={INK} strokeWidth="2.5" />
      <g transform={upright}>
        {part.out && <circle r="13" fill="#3c4a4d" stroke={INK} strokeWidth="2" />}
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
        <path d="M-50 0H-30M30 0H50" stroke="#d9a65a" strokeWidth="7" />
        {flow}
      </Plate>
      <circle cx="30" r="8" fill="#d9a65a" stroke={INK} strokeWidth="2.5" />
      <g className="lever" style={{ transform: `rotate(${part.closed ? 0 : -32}deg)`, transformOrigin: '-30px 0' }}>
        <path d="M-30 0H22" stroke={INK} strokeWidth="13" strokeLinecap="round" />
        <path d="M-30 0H22" stroke="#aebcc4" strokeWidth="8" strokeLinecap="round" />
        <rect x="8" y="-11" width="30" height="22" rx="10" fill="#ff6b4a" stroke={INK} strokeWidth="2.5" />
        <path d="M16-5H29" stroke="#fff" strokeWidth="3.5" opacity=".6" strokeLinecap="round" />
      </g>
      <circle cx="-30" r="8" fill="#d9a65a" stroke={INK} strokeWidth="2.5" />
      <circle cx="-30" r="2.5" fill={INK} />
    </>
  )
}

function ResistorPicture({ part, upright, flow }: Inner) {
  const ohms = part.ohms ?? DEFAULT_OHMS
  return (
    <>
      <Plate>
        <path d="M-50 0H50" stroke="#aebcc4" strokeWidth="5" />
        {flow}
      </Plate>
      <path
        d="M-32-9Q-32-15-26-15H-18Q-14-11-10-11H10Q14-11 18-15H26Q32-15 32-9V9Q32 15 26 15H18Q14 11 10 11H-10Q-14 11-18 15H-26Q-32 15-32 9Z"
        fill="#f0d9ab" stroke={INK} strokeWidth="2.5"
      />
      {resistorBands(ohms).map((color, i) => (
        <rect key={i} x={[-25, -11, -1, 20][i]} y={i === 0 || i === 3 ? -13.7 : -9.7} width="6" height={i === 0 || i === 3 ? 27.4 : 19.4} fill={color} />
      ))}
      <text className="value" transform={`${upright} translate(0 ${isVertical(part) ? 46 : 29})`}>{formatOhms(ohms)}</text>
    </>
  )
}

function LedPicture({ sim, upright, flow }: Inner) {
  const light = glow(sim.light)
  return (
    <>
      <Plate>
        <path d="M-50 0H-42V29H-9V12" stroke="#aebcc4" strokeWidth="5" fill="none" strokeLinejoin="round" />
        <path d="M50 0H27V19H9V12" stroke="#aebcc4" strokeWidth="5" fill="none" strokeLinejoin="round" />
        {flow}
      </Plate>
      <path d="M-36-23V-11M-42-17H-30" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
        <path d="M-17 4V-16A17 17 0 0 1 17-16V4Z" fill={sim.over ? '#59605f' : '#d98880'} />
        <path className="lit" d="M-17 4V-16A17 17 0 0 1 17-16V4Z" fill="#ff3b30" stroke="none" opacity={Math.min(1, light * 1.4)} />
        <path d="M-17 4V-16A17 17 0 0 1 17-16V4Z" fill="none" />
        <path d="M-23 4H19V13H-23Z" fill={sim.over ? '#4a504f' : '#c0564c'} />
      </g>
      <path d="M-9-2V-14A9 9 0 0 1-4-22" stroke="#fff" strokeWidth="4" fill="none" opacity=".75" strokeLinecap="round" />
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

const line = { stroke: INK, strokeWidth: 3, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function BatterySymbol({ sim, upright, part }: Inner) {
  const text = useText()
  return (
    <>
      <g {...line} className={sim.over ? 'hot-symbol' : undefined}>
        <path d="M-60 0H-7M7 0H60M-7-24V24" />
        <path d="M7-12V12" strokeWidth="7" strokeLinecap="butt" />
        <path d="M-24-18V-6M-30-12H-18" strokeWidth="2.5" />
      </g>
      <text className="value" transform={`${upright} translate(${isVertical(part) ? '46 5' : '0 44'})`}>{text({ hu: '4,5 V', en: '4.5 V' })}</text>
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

function LampSymbol({ part, sim, upright, flow }: Inner) {
  const light = glow(sim.light)
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-26M26 0H60" />
        <circle r="26" fill="#fff" />
        <circle className="lit" r="26" fill="#ffd43b" stroke="none" opacity={Math.min(1, light)} />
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
        <circle cx="30" r="4" fill={part.closed ? INK : '#fff'} />
      </g>
      {flow}
    </>
  )
}

function ResistorSymbol({ part, upright, flow }: Inner) {
  return (
    <>
      <g {...line}>
        <path d="M-60 0H-32M32 0H60" />
        <rect x="-32" y="-13" width="64" height="26" fill="#fff" />
      </g>
      {flow}
      <text className="value" transform={`${upright} translate(${isVertical(part) ? '40 5' : '0 34'})`}>{formatOhms(part.ohms ?? DEFAULT_OHMS)}</text>
    </>
  )
}

function LedSymbol({ sim, upright, flow }: Inner) {
  const light = glow(sim.light)
  return (
    <>
      <circle className="lit" r="26" fill="#ff3b30" opacity={Math.min(0.4, light * 0.6)} />
      <g {...line}>
        <path d="M-60 0H-15M15 0H60" />
        <path d="M-15-17V17L15 0Z" fill={sim.over ? '#59605f' : '#fff'} />
        <path d="M15-17V17" />
        <path d="M3-22L13-36M7-34L13-36L14-29.5M14-19L24-33M18-31L24-33L25-26.5" strokeWidth="2.5" />
      </g>
      {flow}
      {sim.over && <Smoke upright={upright} />}
    </>
  )
}

const PICTURE = { battery: BatteryPicture, lamp: LampPicture, switch: SwitchPicture, resistor: ResistorPicture, led: LedPicture }
const SYMBOL = { battery: BatterySymbol, lamp: LampSymbol, switch: SwitchSymbol, resistor: ResistorSymbol, led: LedSymbol }
