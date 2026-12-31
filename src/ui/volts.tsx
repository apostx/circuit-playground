import { createContext, useContext, useSyncExternalStore, type CSSProperties } from 'react'
import type { Sim } from '../circuit/simulate'
import { BATTERY_VOLTS } from '../circuit/solver'
import { loadVolts, saveIntroduced, saveVolts, wasIntroduced } from '../storage'
import { ui, type InfoTopic } from '../texts'
import { Voltage } from './Icons'

/** Every wire in the color of its voltage. It gets lighter from − to +, so it also works for people who do not see all colors. */
export const RAMP = [[58, 60, 206], [146, 62, 212], [226, 68, 122], [255, 138, 42], [255, 226, 62]]
/** Metal that no battery reaches. */
const NOTHING = 'var(--no-volts)'

export function rampAt(share: number): string {
  const at = Math.max(0, Math.min(1, share)) * (RAMP.length - 1)
  const i = Math.min(RAMP.length - 2, Math.floor(at))
  return `rgb(${RAMP[i].map((c, k) => Math.round(c + (RAMP[i + 1][k] - c) * (at - i))).join(' ')})`
}

/** For metal in such a color: the dots of the current are light on dark colors, and dark on light ones. */
export const metalIn = (color: string) => ({ '--cable': color, '--dots': Number(color.split(' ')[1]) > 110 ? '#17122e' : '#fff' }) as CSSProperties

const STRIPE = `linear-gradient(to right, ${RAMP.map((c) => `rgb(${c.join(' ')})`).join(', ')})`

/** The upper end of the scale: as many whole batteries as are needed. */
export const topOf = (volts: Record<string, number>) => BATTERY_VOLTS * Math.max(1, Math.ceil(Math.max(0, ...Object.values(volts)) / BATTERY_VOLTS - 0.1))

/** Whether the bench shows the voltage instead of the usual colors. */
export const VoltView = createContext(false)

/** Gives the color of any piece of metal by its name in the calculation, or null when the usual colors are shown. */
export function useVoltColor(sim: Sim): ((node: string) => string) | null {
  if (!useContext(VoltView)) return null
  const volts = sim.volts?.() ?? {}
  const top = topOf(volts)
  return (node) => (node in volts ? rampAt(volts[node] / top) : NOTHING)
}

const listeners = new Set<() => void>()
let on = loadVolts()

export function setVolts(to: boolean) {
  on = to
  saveVolts(to)
  for (const tell of listeners) tell()
}

export const useVoltsOn = () => useSyncExternalStore((tell) => (listeners.add(tell), () => void listeners.delete(tell)), () => on, () => false)

const inVolts = (volts: number) => `${Number(volts.toFixed(1))} V`

export function VoltScale({ sim }: { sim: Sim }) {
  return (
    <span className="volt-scale" translate="no">
      <b>0 V</b><i style={{ background: STRIPE }} /><b>{inVolts(topOf(sim.volts?.() ?? {}))}</b>
    </span>
  )
}

/** Switches the colors, and explains them the first time. */
export function VoltSwitch({ sim, onInfo }: { sim: Sim; onInfo: (topic: InfoTopic) => void }) {
  const on = useVoltsOn()
  const press = () => {
    setVolts(!on)
    if (on || wasIntroduced('volts')) return
    saveIntroduced('volts')
    onInfo('volts')
  }
  return (
    <div className="volts">
      <button type="button" className="round" aria-label={ui.volts} title={ui.volts} aria-pressed={on} onClick={press}><Voltage /></button>
      {on && <VoltScale sim={sim} />}
    </div>
  )
}
