import type { Page } from '@playwright/test'
import { expect, press, saved, test } from './page'

interface Point {
  x: number
  y: number
}
/** What the hand of a hint shows: something to press, or a way to pull along. */
type Gesture = { press: Point; tool: boolean } | { pull: Point[] }

/** Reads the gesture from the drawing, as somebody who watches the hand would. */
const watch = (page: Page) =>
  page.evaluate((): Gesture | null => {
    const middle = (e: Element) => {
      const r = e.getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }
    const on = (e: SVGGraphicsElement, x: number, y: number) => {
      const m = e.getScreenCTM()!
      return { x: x * m.a + m.e, y: y * m.d + m.f }
    }
    const tile = document.querySelector('.tile.nudge .take')
    if (tile) return { press: middle(tile), tool: false }
    const line = document.querySelector('.line-hand')?.parentNode!.querySelector<SVGPathElement>('path.pull-line')
    if (line) {
      const length = line.getTotalLength()
      const steps = Math.max(2, Math.ceil(length / 8))
      return { pull: Array.from({ length: steps + 1 }, (_, i) => line.getPointAtLength((length * i) / steps)).map((p) => on(line, p.x, p.y)) }
    }
    const pull = document.querySelector('.hand.pull')
    if (pull) return { pull: [...pull.querySelectorAll<SVGCircleElement>('circle.gap')].map((c) => on(c.parentNode as SVGGraphicsElement, c.cx.baseVal.value, c.cy.baseVal.value)) }
    const tap = document.querySelector<SVGGraphicsElement>('.hand.tap')
    return tap && { press: on(tap, 0, 0), tool: true }
  })

/**
 * Repairs or builds a circuit by doing nothing but what the hints show, with the mouse or a finger.
 * Somebody `patient` never asks for a hint, but waits until the hand appears by itself.
 */
export async function followHints(page: Page, name: string, patient = false) {
  const touch = test.info().project.use.hasTouch
  const at = (p: Point) => (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y))
  const trail: string[] = []
  for (let step = 0; step < 30; step++) {
    const before = JSON.stringify(await saved(page, `circuit:${name}`))
    await page.evaluate(() => scrollTo(0, 0))
    if (patient) {
      await expect(page.locator('.stage .hand, .tile.nudge, .test.ready').first(), trail.join(' / ')).toBeVisible()
      trail.push(await page.locator('.test.ready').isVisible() ? 'Press Test' : `step ${step + 1}`)
    } else {
      await press(page, '.help')
      const advice = page.locator('.advice')
      await expect(advice).toBeVisible()
      trail.push(await advice.innerText())
    }
    // On small screens the page scrolls to the bench by itself.
    await page.waitForTimeout(touch ? 700 : 150)
    if (/Press Test/.test(trail.at(-1)!)) {
      await page.locator('.test').dispatchEvent('click')
      await expect(page.locator('.win')).toBeVisible({ timeout: 40_000 })
      return
    }
    const gesture = await watch(page)
    if (!gesture) throw new Error(`The hint shows nothing: ${trail.join(' / ')}`)
    if ('pull' in gesture) {
      const [from, ...way] = gesture.pull
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      for (const p of way) await page.mouse.move(p.x, p.y, { steps: way.length > 1 ? 1 : 5 })
      await page.mouse.up()
    } else {
      await at(gesture.press)
      if (gesture.tool) {
        const tool = page.locator('.toolbar .hinted')
        await expect(tool, trail.join(' / ')).toBeVisible()
        // The button pulses, so waiting until it stands still would take forever.
        const { x, y, width, height } = (await tool.boundingBox())!
        await at({ x: x + width / 2, y: y + height / 2 })
      }
    }
    await expect.poll(async () => JSON.stringify(await saved(page, `circuit:${name}`)), { message: trail.join(' / ') }).not.toBe(before)
    // Without switches to try, a finished circuit is tested by itself a moment later.
    await page.waitForTimeout(600)
    if (await page.locator('.test').isDisabled() || await page.locator('.win').isVisible()) {
      await expect(page.locator('.win')).toBeVisible()
      return
    }
  }
  throw new Error(`Too many hints: ${trail.join(' / ')}`)
}
