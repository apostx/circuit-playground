import type { ReactNode } from 'react'
import { cautionsFor } from '../circuit/real'
import { PART_TYPES, type Circuit, type PartType } from '../circuit/types'
import { cautionText, partText, printText, realText } from '../texts'
import { Mini } from './Mini'

const leg = (x: number, from: number, to: number) => <path key={x} d={`M${x} ${from}V${to}`} />
const names = (list: [name: string, x: number, y: number][]) => list.map(([name, x, y]) => <text key={`${name}${x}`} x={x} y={y}>{name}</text>)

/** How the legs of the parts that have to be plugged in the right way look in the hand. */
const LOOKS: Partial<Record<PartType, ReactNode>> = {
  led: <><path className="body" d="M-12 6V-8A12 12 0 0 1 12-8V6H15V11H-15V6Z" /><path className="mark" d="M12-8V6H15V11" />{leg(-5, 11, 40)}{leg(5, 11, 30)}{names([['+', -14, 34], ['−', 14, 28]])}</>,
  capacitor: <><rect className="body" x="-13" y="-26" width="26" height="36" rx="3" /><path className="fill" d="M5-26H10A3 3 0 0 1 13-23V7A3 3 0 0 1 10 10H5Z" />{leg(-5, 10, 40)}{leg(5, 10, 30)}{names([['+', -14, 34], ['−', 14, 28]])}</>,
  diode: <><path d="M-40 0H-18M18 0H40" /><rect className="body" x="-18" y="-9" width="36" height="18" rx="2" /><path className="fill" d="M8-9H13V9H8Z" /><path d="M-26-19H20M12-24L20-19L12-14" />{names([['+', -34, 18], ['−', 34, 18]])}</>,
  transistor: <><path className="body" d="M-15 8V-10Q-15-22 0-22T15-10V8Z" /><path d="M-10-4H10M-10 1H10" />{leg(-10, 8, 32)}{leg(0, 8, 32)}{leg(10, 8, 32)}{names([['C', -10, 44], ['B', 0, 44], ['E', 10, 44]])}</>,
  timer: (
    <>
      <rect className="body" x="-30" y="-14" width="60" height="28" rx="2" /><path className="fill" d="M-30-5A5 5 0 0 1-30 5Z" /><circle className="fill" cx="-22" cy="8" r="2" />
      {[-21, -7, 7, 21].map((x) => <path key={x} d={`M${x} 14V22M${x}-14V-22`} />)}
      {names([['1', -21, 33], ['2', -7, 33], ['3', 7, 33], ['4', 21, 33], ['8', -21, -25], ['7', -7, -25], ['6', 7, -25], ['5', 21, -25]])}
    </>
  ),
  buzzer: <><circle className="body" r="19" /><circle className="fill" r="3.5" /><path d="M-13-4V4M-17 0H-9" />{leg(-7, 18, 40)}{leg(7, 18, 32)}{names([['+', -16, 36], ['−', 16, 32]])}</>,
  button: <><rect className="body" x="-16" y="-16" width="32" height="32" rx="3" /><circle r="8" /><path d="M-10-16V-26M10-16V-26M-10 16V26M10 16V26" /><circle className="fill" cx="-10" cy="-28" r="4" /><circle className="fill" cx="10" cy="28" r="4" /></>,
  potentiometer: <><circle className="body" r="18" /><path d="M0 0L-9-9" />{leg(-10, 15, 34)}{leg(0, 18, 34)}{leg(10, 15, 34)}<circle className="fill" cy="36" r="4" /></>,
  tilt: <><rect className="body" x="-28" y="-10" width="46" height="20" rx="10" /><circle className="fill" cx="6" r="6" /><path d="M18-4H40M18 4H40" /></>,
}

/** What to look for in a shop or a drawer, how to find the right leg, and what to watch out for. */
export function RealParts({ circuit }: { circuit: Circuit }) {
  const types = PART_TYPES.filter((type) => type !== 'meter' && circuit.parts.some((p) => p.type === type))
  return (
    <section className="real">
      <h2>{printText.real}</h2>
      <ul>
        {types.map((type) => {
          const { buy, legs } = realText[type as keyof typeof realText] as { buy: string; legs?: string }
          return (
            <li key={type}>
              {LOOKS[type] ? <svg className="looks notranslate" viewBox="-32 -37 64 84" aria-hidden="true">{LOOKS[type]}</svg> : <Mini type={type} view="picture" />}
              <div>
                <h3>{partText[type].name}</h3>
                <p>{buy}</p>
                {legs && <p>{legs}</p>}
              </div>
            </li>
          )
        })}
      </ul>
      {cautionsFor(circuit).map((what) => <p key={what} className="care">{cautionText[what]}</p>)}
      <p className="care">{printText.safe}</p>
    </section>
  )
}
