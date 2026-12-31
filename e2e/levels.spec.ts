import { chapters } from '../src/levels/levels'
import { solutions } from '../src/levels/solutions'
import { starLevel, stars } from '../src/levels/stars'
import { followHints } from './hand'
import { expect, fits, introduced, remember, saved, test } from './page'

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

/** The stars go on with the circuits of solved levels. */
for (const part of [0, 1, 2, 3, 4, 5, 6, 7]) {
  test(`stars, part ${part + 1}: every solution wins one`, async ({ page }) => {
    const some = stars.filter((_, i) => i % 8 === part).map((star) => ({ star, level: starLevel(star).level }))
    await remember(page, { introduced, ...Object.fromEntries(some.map(({ level }) => [`circuit:${level.id}`, solutions[level.id](level)[0]])) })
    for (const { star, level } of some) {
      await page.goto(`#${level.id}`)
      await expect(page.locator('.heading p')).toHaveText(star.task)
      await fits(page)
      await page.locator('.test').dispatchEvent('click')
      await expect(page.locator('.win .big-star'), level.id).toBeVisible({ timeout: 40_000 })
    }
    expect(await saved(page, 'stars')).toEqual(some.map(({ star }) => star.level))
  })
}

/** Between them they need every kind of gesture on the table, the breadboard and the circuit board. */
const BY_HAND = ['first-light', 'switch', 'save-led', 'measure-battery', 'changeover', 'board-switch', 'probe-strips', 'copper-line', 'pcb-crack', 'pcb-switch', 'pcb-sides', 'two-for-one']

for (const id of BY_HAND) {
  test(`${id}: can be solved by hand`, async ({ page }) => {
    await remember(page, { introduced })
    await page.goto(`#level-${id}`)
    await followHints(page, id)
  })
}

/** In these levels nobody has to know that there is a button for hints. */
for (const id of ['first-light', 'full-loop', 'wrong-end', 'short-circuit', 'switch']) {
  test(`${id}: the hand comes by itself until it is solved`, async ({ page }) => {
    await remember(page, { introduced })
    await page.goto(`#level-${id}`)
    await followHints(page, id, true)
  })
}
