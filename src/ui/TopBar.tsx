import type { ReactNode } from 'react'
import { ui, useText } from '../i18n'
import type { View } from '../parts/art'
import { Flask, Home, Picture, Schematic } from './Icons'

export function ViewToggle({ view, onView }: { view: View; onView: (v: View) => void }) {
  const text = useText()
  return (
    <div className="view-toggle" role="group">
      <button type="button" aria-pressed={view === 'picture'} onClick={() => onView('picture')}>
        <Picture /><span>{text(ui.picture)}</span>
      </button>
      <button type="button" aria-pressed={view === 'schematic'} onClick={() => onView('schematic')}>
        <Schematic /><span>{text(ui.schematic)}</span>
      </button>
    </div>
  )
}

interface Props {
  title: string
  task?: string
  view: View
  onView: (v: View) => void
  onLang: () => void
  play?: boolean
  children?: ReactNode
}

export function TopBar({ title, task, view, onView, onLang, play }: Props) {
  const text = useText()
  return (
    <header className="top">
      <a className="round" href="#" aria-label={text(ui.map)} title={text(ui.map)}><Home /></a>
      <div className="heading">
        <h1>{title}</h1>
        {task && <p>{task}</p>}
      </div>
      <ViewToggle view={view} onView={onView} />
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
