import type { ReactNode } from 'react'
import { ui } from '../texts'
import type { View } from '../parts/art'
import { Flask, Home, Picture, Schematic, Xray } from './Icons'
import { ThemePicker } from './ThemePicker'

export interface ViewProps {
  view: View
  onView: (v: View) => void
  /** Only breadboards can be looked through. */
  xray?: boolean
  onXray?: (on: boolean) => void
}

export function ViewToggle({ view, onView, xray, onXray }: ViewProps) {
  const picture = (through: boolean) => () => {
    onView('picture')
    onXray?.(through)
  }
  return (
    <div className="switcher" role="group">
      <button type="button" aria-pressed={view === 'picture' && !(onXray && xray)} aria-label={ui.picture} title={ui.picture} onClick={picture(false)}>
        <Picture /><span>{ui.picture}</span>
      </button>
      {onXray && (
        <button type="button" aria-pressed={view === 'picture' && !!xray} aria-label={ui.xray} title={ui.xray} onClick={picture(true)}>
          <Xray /><span>{ui.xray}</span>
        </button>
      )}
      <button type="button" aria-pressed={view === 'schematic'} aria-label={ui.schematic} title={ui.schematic} onClick={() => onView('schematic')}>
        <Schematic /><span>{ui.schematic}</span>
      </button>
    </div>
  )
}

interface Props extends ViewProps {
  title: string
  task?: string
  play?: boolean
  children?: ReactNode
}

export function TopBar({ title, task, play, children, ...looks }: Props) {
  return (
    <header className="top">
      <a className="round" href="#" aria-label={ui.map} title={ui.map}><Home /></a>
      <div className="heading">
        <h1>{title}</h1>
        {task && <p>{task}</p>}
      </div>
      {children}
      <ViewToggle {...looks} />
      <ThemePicker />
      {!play && <a className="round" href="#play" aria-label={ui.play} title={ui.play}><Flask /></a>}
    </header>
  )
}
