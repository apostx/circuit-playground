import { expect, test as base, type Page } from '@playwright/test'
import { PART_TYPES } from '../src/circuit/types'

const PREFIX = 'circuit-playground:'

/** Fails when the page reports an error of any kind. */
export const test = base.extend<{ quiet: void }>({
  quiet: [async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await use()
    // One test turns the network off on purpose.
    expect(errors.filter((text) => !text.includes('ERR_INTERNET_DISCONNECTED'))).toEqual([])
  }, { auto: true }],
})
export { expect }

/** What the page remembers, written before it opens. */
export const remember = (page: Page, saved: Record<string, unknown>) =>
  page.addInitScript(([prefix, entries]) => {
    for (const [name, value] of entries) if (localStorage.getItem(prefix + name) === null) localStorage.setItem(prefix + name, JSON.stringify(value))
  }, [PREFIX, Object.entries(saved)] as const)

export const saved = (page: Page, name: string) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), PREFIX + name)

/** Every part has been introduced, so no card covers the bench. */
export const introduced = [...PART_TYPES, 'wire', 'board', 'pcb']

/** Fingers tap, a mouse clicks. */
export const press = async (page: Page, selector: string) => {
  const target = page.locator(selector).first()
  await (test.info().project.use.hasTouch ? target.tap() : target.click())
}

export const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'nothing sticks out').toBeLessThanOrEqual(0)
