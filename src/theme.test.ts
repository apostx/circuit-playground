import { describe, expect, it } from 'vitest'
import { NET_COLORS } from './circuit/pcb'
import { chapters } from './levels/levels'
import { ui } from './texts'
import { THEMES } from './theme'

const files = import.meta.glob<string>(['./**/*.{css,ts,tsx}', '!./**/*.test.*'], { query: '?raw', import: 'default', eager: true })
const css = files['./themes.css']

/** The variables that a theme ends up with, its own on top of the shared ones. */
function variables(theme: string) {
  const found = new Map<string, string>()
  for (const [, selector, body] of css.matchAll(/^([^\n{}/]+) \{\n(.*?)\n\}/gms)) {
    if (!selector.includes('[data-theme]') && !selector.includes(`'${theme}'`)) continue
    for (const [, name, value] of body.matchAll(/--([\w-]+): ([^;]+);/g)) found.set(name, value)
  }
  return found
}

function contrast(a: string, b: string) {
  const [light, dark] = [a, b]
    .map((hex) => {
      const full = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    })
    .sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

describe.each(THEMES)('theme %s', (theme) => {
  const has = variables(theme)

  it('sets every variable that the page uses', () => {
    // These are set on the element itself.
    const local = ['cable', 'cable-5', 'chapter', 'columns', 'drift', 'dx', 'dy', 'inset', 'room', 'size', 'time-bar', 'tray', 'turns']
    const used = new Set(Object.values(files).flatMap((text) => [...text.matchAll(/var\(--([\w-]+)|\bv\('([\w-]+)'\)/g)].map((m) => m[1] ?? m[2])))
    const missing = [...used].filter((name) => !has.has(name) && !local.includes(name) && !name.startsWith('chapter-'))
    expect(used.size).toBeGreaterThan(50)
    expect(missing).toEqual([])
  })

  it('keeps text readable', () => {
    const pairs = [['ink', 'panel'], ['ink', 'bar'], ['ink', 'field'], ['ink', 'button'], ['ink', 'page'], ['ink', 'tile'], ['ink', 'paper'], ['soft', 'bar'], ['soft', 'panel'], ['soft', 'button'], ['action-ink', 'action'], ['link', 'panel'], ['on-light', 'light'], ['on-plastic', 'plastic'], ['meter-label', 'meter'], ['screen-ink', 'screen']]
    for (const [text, ground] of pairs) expect(contrast(has.get(text)!, has.get(ground)!), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps the copper of circuit boards visible, on the board and in the schematic', () => {
    expect(contrast(has.get('silk')!, has.get('mask')!)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(has.get('trace')!, has.get('mask')!)).toBeGreaterThanOrEqual(3)
    for (let net = 0; net < NET_COLORS; net++) {
      expect(contrast(has.get(`net-${net}`)!, has.get('mask')!), `net ${net}`).toBeGreaterThanOrEqual(3)
      expect(contrast(has.get(`net-ink-${net}`)!, has.get('paper')!), `net ${net} on paper`).toBeGreaterThanOrEqual(3)
    }
  })

  it('has a name', () => expect(ui.themes[theme]).toBeTruthy())
})

it('has a colour for every chapter that carries white text', () => {
  const toy = variables('toy')
  chapters.forEach((_, i) => expect(contrast('#ffffff', toy.get(`chapter-${i}`)!), `chapter ${i}`).toBeGreaterThanOrEqual(4.5))
})
