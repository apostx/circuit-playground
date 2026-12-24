import type { CSSProperties } from 'react'
import { saveTheme } from './storage'

/** The first one is what a new visitor sees. The colours are in `themes.css`. */
export const THEMES = ['toy', 'day', 'night'] as const
export type Theme = (typeof THEMES)[number]

const known = (name: unknown): Theme => THEMES.find((t) => t === name) ?? THEMES[0]

/** The page itself remembers the theme: a line in `index.html` sets it before anything is drawn. */
export const currentTheme = (): Theme => known(typeof document === 'undefined' ? null : document.documentElement.dataset.theme)

export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bar').trim())
}

export function chooseTheme(theme: Theme) {
  applyTheme(theme)
  saveTheme(theme)
}

/** Themes that give every chapter its own colour pick it up from here. */
export const chapterColor = (chapter: number) => ({ '--chapter': `var(--chapter-${chapter})` }) as CSSProperties
