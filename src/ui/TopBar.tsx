import type { ReactNode } from 'react'
import { ui, useText } from '../i18n'
import type { View } from '../parts/art'
import { Flask, Home, Picture, Schematic, Xray } from './Icons'

export interface ViewProps {
  view: View
  onView: (v: View) => void
  /** Only breadboards can be looked through. */
  xray?: boolean
  onXray?: (on: boolean) => void
}

export function ViewToggle({ view, onView, xray, onXray }: ViewProps) {
  const text = useText()
  const picture = (through: boolean) => () => {
    onView('picture')
    onXray?.(through)
  }
  return (
    <div className="view-toggle" role="group">
      <button type="button" aria-pressed={view === 'picture' && !(onXray && xray)} aria-label={text(ui.picture)} title={text(ui.picture)} onClick={picture(false)}>
        <Picture /><span>{text(ui.picture)}</span>
      </button>
      {onXray && (
        <button type="button" aria-pressed={view === 'picture' && !!xray} aria-label={text(ui.xray)} title={text(ui.xray)} onClick={picture(true)}>
          <Xray /><span>{text(ui.xray)}</span>
        </button>
      )}
      <button type="button" aria-pressed={view === 'schematic'} aria-label={text(ui.schematic)} title={text(ui.schematic)} onClick={() => onView('schematic')}>
        <Schematic /><span>{text(ui.schematic)}</span>
      </button>
    </div>
  )
}

interface Props extends ViewProps {
  title: string
  task?: string
  onLang: () => void
  play?: boolean
  children?: ReactNode
}

export function TopBar({ title, task, onLang, play, children, ...looks }: Props) {
  const text = useText()
  return (
    <header className="top">
      <a className="round" href="#" aria-label={text(ui.map)} title={text(ui.map)}><Home /></a>
      <div className="heading">
        <h1>{title}</h1>
        {task && <p>{task}</p>}
      </div>
      {children}
      <ViewToggle {...looks} />
      {!play && <a className="round" href="#play" aria-label={text(ui.play)} title={text(ui.play)}><Flask /></a>}
      <LangButton onLang={onLang} />
    </header>
  )
}

export function LangButton({ onLang }: { onLang: () => void }) {
  const text = useText()
  return (
    <button type="button" className="round lang" aria-label={text(ui.language)} title={text(ui.language)} onClick={onLang}>
      {text({ hu: 'EN', en: 'HU' })}
    </button>
  )
}
