import type { ReactNode } from 'react'
import { ui } from '../texts'
import type { Side } from '../circuit/pcb'
import type { View } from '../parts/art'
import { BottomSide, Flask, Home, Picture, Schematic, TopSide, Xray } from './Icons'
import { ThemePicker } from './ThemePicker'

export interface ViewProps {
  view: View
  onView: (v: View) => void
  /** Only breadboards can be looked through. */
  xray?: boolean
  onXray?: (on: boolean) => void
  /** Only circuit boards with copper on both sides have two pictures. */
  side?: Side
  onSide?: (side: Side) => void
}

export function ViewToggle({ view, onView, xray, onXray, side, onSide }: ViewProps) {
  const isPicture = view === 'picture'
  const button = (name: string, icon: ReactNode, on: boolean, press: () => void) => (
    <button key={name} type="button" aria-pressed={on} aria-label={name} title={name} onClick={press}>{icon}<span>{name}</span></button>
  )
  const picture = (name: string, icon: ReactNode, on: boolean, press?: () => void) => button(name, icon, isPicture && on, () => {
    onView('picture')
    press?.()
  })
  return (
    <div className="switcher" role="group">
      {onSide ? (
        ui.sides.map((name, i) => picture(name, i === 0 ? <TopSide /> : <BottomSide />, side === i, () => onSide(i as Side)))
      ) : (
        <>
          {picture(ui.picture, <Picture />, !(onXray && xray), () => onXray?.(false))}
          {onXray && picture(ui.xray, <Xray />, !!xray, () => onXray(true))}
        </>
      )}
      {button(ui.schematic, <Schematic />, !isPicture, () => onView('schematic'))}
    </div>
  )
}

interface Props extends ViewProps {
  title: string
  task?: string
  play?: boolean
  children?: ReactNode
  /** Takes the place of the way to free play. */
  last?: ReactNode
  /** Leaves out what somebody on a first visit does not need yet. */
  plain?: boolean
}

export function TopBar({ title, task, play, children, last, plain, ...looks }: Props) {
  return (
    <header className="top">
      <a className="round" href="#" aria-label={ui.map} title={ui.map}><Home /></a>
      <div className="heading">
        <h1>{title}</h1>
        {task && <p>{task}</p>}
      </div>
      {children}
      {(!plain || looks.view === 'schematic') && <ViewToggle {...looks} />}
      <ThemePicker />
      {last ?? (!play && !plain && <a className="round" href="#play" aria-label={ui.play} title={ui.play}><Flask /></a>)}
    </header>
  )
}
