const KEY = 'circuit-playground:update'

/** The names of the built files contain a hash of their content, so together they name a version. */
export const versionOf = (html: string) => (html.match(/assets\/[\w-]+\.(?:js|css)/g) ?? []).sort().join(' ')

/**
 * GitHub Pages lets browsers keep a page for ten minutes, and an open tab keeps it for as long as it stays open.
 * This looks for a newer version when the page opens, moves to another level or comes back into view.
 * It reloads only between two things: never once somebody has started to do something.
 */
export function keepUpToDate() {
  const mine = versionOf(document.head.innerHTML)
  // The development server has no built files and updates by itself.
  if (!mine) return
  let latest = mine
  let busy = false

  function update(): boolean {
    if (latest === mine) return false
    try {
      // Once per version: a server that still hands out the old page must not cause an endless loop.
      if (sessionStorage.getItem(KEY) === latest) return false
      sessionStorage.setItem(KEY, latest)
    } catch {
      return false
    }
    location.reload()
    return true
  }

  async function check() {
    try {
      const page = await fetch(`${location.pathname}?${Date.now()}`, { cache: 'no-store' })
      const found = page.ok ? versionOf(await page.text()) : ''
      if (found) latest = found
    } catch {
      return // Offline. The page works on without a new version.
    }
    // A part that has just introduced itself would not do so again after a reload.
    if (!busy && !document.querySelector('dialog[open]')) update()
  }

  const touched = () => {
    busy = true
  }
  addEventListener('pointerdown', touched, true)
  addEventListener('keydown', touched, true)
  addEventListener('hashchange', (e) => {
    // Free play may have received a circuit from a level, with the previous one an undo away. Only memory knows both.
    busy = location.hash.startsWith('#play')
    // The app must not show the next screen of the old version first.
    if (!busy && update()) e.stopImmediatePropagation()
    else void check()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check()
  })
  void check()
}
