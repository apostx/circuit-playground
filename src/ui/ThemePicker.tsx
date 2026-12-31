import { useState } from 'react'
import { ui } from '../texts'
import { chooseTheme, currentTheme, THEMES } from '../theme'
import { Palette, Speaker, SpeakerOff } from './Icons'
import { setSound, useSoundOn } from './sound'
import { usePopup } from './usePopup'

/** The list stays open after a choice, so the themes can be compared. */
export function ThemePicker() {
  const { open, setOpen, box, button } = usePopup()
  const [theme, setTheme] = useState(currentTheme)
  const sound = useSoundOn()

  return (
    <div className="themes" ref={box}>
      <button ref={button} type="button" className="round" aria-label={ui.theme} title={ui.theme} aria-expanded={open} onClick={() => setOpen(!open)}><Palette /></button>
      {open && (
        <div className="theme-list" role="group" aria-label={ui.theme}>
          {THEMES.map((name) => (
            <button
              key={name} type="button" aria-pressed={theme === name}
              onClick={() => {
                chooseTheme(name)
                setTheme(name)
              }}
            >
              <svg className="sample" data-theme={name} viewBox="0 0 74 42" aria-hidden="true">
                <path d="M9 30V20Q9 12 17 12H34" stroke="var(--cable-0)" />
                <path d="M14 33H60" stroke="var(--cable-1)" />
                <rect x="38" y="6" width="28" height="22" rx="7" />
                <circle cx="52" cy="17" r="7" fill="var(--light)" />
              </svg>
              <span>{ui.themes[name]}</span>
            </button>
          ))}
          <button type="button" className="sounds" aria-pressed={sound} onClick={() => setSound(!sound)}><span className="sample">{sound ? <Speaker /> : <SpeakerOff />}</span><span>{ui.sounds}</span></button>
        </div>
      )}
    </div>
  )
}
