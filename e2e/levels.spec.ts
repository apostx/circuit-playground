import { chapters } from '../src/levels/levels'
import { solutions } from '../src/levels/solutions'
import { followHints } from './hand'
import { expect, fits, introduced, remember, test } from './page'

for (const chapter of chapters) {
  test(`${chapter.title}: every solution passes its test`, async ({ page }) => {
    await remember(page, { introduced, ...Object.fromEntries(chapter.levels.map((l) => [`circuit:${l.id}`, solutions[l.id](l)[0]])) })
    for (const level of chapter.levels) {
      await page.goto(`#level-${level.id}`)
      await expect(page.locator('.heading h1')).toHaveText(level.title)
      await fits(page)
      await page.locator('.test').dispatchEvent('click')
      await expect(page.locator('.win'), level.title).toBeVisible({ timeout: 40_000 })
    }
  })
}

/** Between them they need every kind of gesture on the table, the breadboard and the circuit board. */
const BY_HAND = ['first-light', 'switch', 'save-led', 'measure-battery', 'changeover', 'board-switch', 'probe-strips', 'copper-line', 'pcb-crack', 'pcb-switch', 'pcb-sides']

for (const id of BY_HAND) {
  test(`${id}: can be solved by hand`, async ({ page }) => {
    await remember(page, { introduced })
    await page.goto(`#level-${id}`)
    await followHints(page, id)
  })
}
