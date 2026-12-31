import { readFile } from 'node:fs/promises'
import { examples } from '../src/levels/examples'
import { levels, wires } from '../src/levels/levels'
import { toPuzzle } from '../src/levels/puzzle'
import { solutions } from '../src/levels/solutions'
import { toProgress } from '../src/progress'
import { toCode } from '../src/share'
import { THEMES } from '../src/theme'
import { followHints } from './hand'
import { expect, fits, introduced, press, remember, saved, test } from './page'

const solved = levels.slice(0, 41).map((l) => l.id)

test('the map opens where somebody left off, and leads to any chapter', async ({ page }) => {
  await remember(page, { done: solved })
  await page.goto('')
  await expect(page.locator('.node')).toHaveCount(levels.length)
  await expect(page.locator('.node.next')).toBeInViewport()
  await fits(page)
  await press(page, '.jumps button:last-child')
  await expect(page.locator('.node').last()).toBeInViewport()
  await press(page, '.jumps button:first-child')
  await expect(page.locator('.node').first()).toBeInViewport()
})

for (const theme of THEMES) {
  test(`${theme}: the theme brings its own font`, async ({ page }) => {
    await remember(page, { theme, introduced })
    await page.goto('#level-first-light')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    // Without text, no font is needed.
    await expect(page.locator('.heading h1')).toBeVisible()
    const font = await page.evaluate(async () => {
      await document.fonts.ready
      const name = getComputedStyle(document.body).fontFamily.split(',')[0].replace(/["']/g, '')
      return [...document.fonts].some((f) => f.family.replace(/["']/g, '') === name && f.status === 'loaded')
    })
    expect(font).toBe(true)
  })
}

test('a part explains itself', async ({ page }) => {
  await page.goto('')
  await press(page, '.catalog-row button:nth-child(2)')
  await expect(page.locator('dialog.info')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog.info')).toHaveCount(0)
})

test('a circuit goes into a link and comes out of it', async ({ page }) => {
  await page.goto('#play')
  await press(page, '.extras > .round')
  await press(page, '.gallery:not(.shelf) button')
  await expect.poll(async () => (await saved(page, 'circuit:play'))?.parts.length).toBe(examples[0].circuit.parts.length)
  const before = await saved(page, 'circuit:play')
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: (text: string) => ((window as { copied?: string }).copied = text, Promise.resolve()) } }))
  await press(page, '.sharing:last-child > .round')
  await press(page, '.share-list button:first-of-type')
  await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible()
  const link = await page.evaluate(() => (window as { copied?: string }).copied!)
  await page.evaluate(() => localStorage.clear())
  await page.goto('about:blank')
  await page.goto(link)
  await expect(page).toHaveURL(/#play/)
  await expect.poll(async () => await saved(page, 'circuit:play')).toEqual(before)
})

test('an own circuit becomes a circuit board, and that a plan on paper', async ({ page }) => {
  await remember(page, { introduced })
  await page.goto('#play')
  await press(page, '.extras > .round')
  await press(page, '.gallery:not(.shelf) button')
  await press(page, '.extras [aria-label="Build this on a board"]')
  await press(page, '.share-list button:nth-child(2)')
  await expect(page).toHaveURL(/#board-/)
  // The circuit has to come out of the link first.
  await expect(page.locator('.stage .solder')).toHaveCount(2)
  await fits(page)
  const [name] = await saved(page, 'boards')
  await followHints(page, name)
  // The dialog of the browser would wait for somebody.
  await page.evaluate(() => (window.print = () => (document.title = 'printed')))
  await press(page, '.win .primary')
  await expect(page).toHaveTitle('printed')
  await expect(page.locator('.sheet')).toBeHidden()
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.sheet h1')).toBeVisible()
  const sizes = await page.locator('.ruler, .true-size').evaluateAll((all) => all.map((e) => (e.getBoundingClientRect().width / 96) * 25.4))
  // Twelve steps of a tenth of an inch between the first and the last column, and the edge around them.
  for (const [i, size] of [36.3, 36.3, 50].entries()) expect(sizes[i]).toBeCloseTo(size, 0)
  await page.emulateMedia({ media: 'screen' })
  // The same circuit leads back to the same board.
  await page.goto('#play')
  await press(page, '.extras [aria-label="Build this on a board"]')
  await press(page, '.share-list button:nth-child(2)')
  await expect(page.locator('.stage .solder')).toHaveCount((await saved(page, `circuit:${name}`))?.parts.length * 2)
})

test('an own circuit moves to a breadboard, and prints where every leg goes', async ({ page }) => {
  await remember(page, { introduced })
  await page.goto('#play')
  await press(page, '.extras [aria-label="Build this on a board"]')
  await press(page, '.share-list button:first-child')
  await expect(page).toHaveURL(/#plug-/)
  await expect(page.locator('.stage .leads.battery')).toHaveCount(1)
  await fits(page)
  const [name] = await saved(page, 'boards')
  await followHints(page, name)
  await page.evaluate(() => (window.print = () => (document.title = 'printed')))
  await press(page, '.win .primary')
  await expect(page).toHaveTitle('printed')
  const { parts, wires } = await saved(page, `circuit:${name}`)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.steps li')).toHaveCount(parts.length + wires.length)
  await expect(page.locator('.steps li').first()).toContainText(/\+ \+\d+, − -\d+/)
  // A second page tells about the real parts: a battery, a switch and a lamp.
  await expect(page.locator('.real li')).toHaveCount(3)
})

test('a circuit becomes a picture', async ({ page }) => {
  await page.goto('#play')
  await press(page, '.extras > .round')
  await press(page, '.gallery:not(.shelf) button')
  await press(page, '.sharing:last-child > .round')
  const download = page.waitForEvent('download')
  await press(page, '.share-list button:has-text("Save a picture")')
  const file = await readFile(await (await download).path())
  const colors = await page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const pen = canvas.getContext('2d')!
    pen.drawImage(image, 0, 0)
    const { data: pixels } = pen.getImageData(0, 0, image.width, image.height)
    const seen = new Set<string>()
    for (let i = 0; i < pixels.length; i += 4 * 97) seen.add(`${pixels[i] >> 5} ${pixels[i + 1] >> 5} ${pixels[i + 2] >> 5} ${pixels[i + 3] >> 7}`)
    return { size: Math.max(image.width, image.height), colors: seen.size }
  }, file.toString('base64'))
  expect(colors.size).toBe(1600)
  // An empty picture has only the color of the table.
  expect(colors.colors).toBeGreaterThan(20)
})

test('progress moves to another device', async ({ page }) => {
  await remember(page, { done: solved })
  await page.goto('')
  await page.evaluate(() => scrollTo(0, 0))
  await press(page, '.home-top > .round[aria-label="Your devices"]')
  await expect(page.locator('.qr')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.goto(`#progress-${toProgress({ done: [...solved, 'pcb-burglar'], repairs: 3, stars: [] })}`)
  await expect(page.locator('.devices .sign')).toHaveText('1')
  await press(page, '.devices .primary')
  await expect(page.locator('.node.done')).toHaveCount(solved.length + 1)
  expect((await saved(page, 'repairs')).count).toBe(3)
})

test('a circuit is kept, comes back, and can be taken away', async ({ page }) => {
  await page.goto('#play')
  await press(page, '.extras > .round')
  await press(page, '.keep')
  await expect(page.locator('.keep')).toBeDisabled()
  await page.locator('.shelf input').fill('Mine')
  await press(page, '.gallery:not(.shelf) button')
  await expect.poll(async () => (await saved(page, 'circuit:play'))?.parts.length).not.toBe(3)
  await page.reload()
  await press(page, '.extras > .round')
  await expect(page.locator('.shelf input')).toHaveValue('Mine')
  await press(page, '.shelf li:nth-child(2) > button')
  await expect.poll(async () => (await saved(page, 'circuit:play'))?.parts.length).toBe(3)
  await press(page, '.extras > .round')
  await press(page, '.take-away')
  await expect(page.locator('.gone')).toBeVisible()
  await expect.poll(() => saved(page, 'shelf')).toEqual([])
  await press(page, '.gone button')
  await expect.poll(() => saved(page, 'shelf')).toHaveLength(1)
})

test('short sounds answer, and can be turned off', async ({ page }) => {
  await remember(page, { introduced })
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (this: OscillatorNode, ...when) {
      document.documentElement.dataset.notes = String(Number(document.documentElement.dataset.notes ?? 0) + 1)
      return start.apply(this, when)
    }
  })
  const notes = () => page.evaluate(() => Number(document.documentElement.dataset.notes ?? 0))
  await page.goto('#play')
  await expect(page.locator('.stage .wire-core')).toHaveCount(3)
  expect(await notes()).toBe(0)
  await press(page, '.tile .take')
  await expect.poll(notes).toBeGreaterThan(0)
  await page.goto('#')
  await expect(page.locator('.node').first()).toBeVisible()
  await press(page, '.themes > button')
  // The Firefox of these tests sometimes loses a click on GitHub. A real one never did in more than a hundred tries.
  await expect(async () => {
    if ((await page.locator('.sounds').getAttribute('aria-pressed')) === 'true') await press(page, '.sounds')
    await expect(page.locator('.sounds')).toHaveAttribute('aria-pressed', 'false', { timeout: 2000 })
  }).toPass()
  expect(await saved(page, 'sound')).toBe(false)
  await page.goto('#play')
  await expect(page.locator('.stage .wire-core')).toHaveCount(3)
  const before = await notes()
  await press(page, '.tile .take')
  await expect.poll(async () => (await saved(page, 'circuit:play'))?.parts.length).toBe(5)
  expect(await notes()).toBe(before)
})

test('a solved level shows another way', async ({ page }) => {
  const level = levels.find((l) => l.id === 'both')!
  const [mine] = solutions.both(level)
  await remember(page, { introduced, 'circuit:both': mine })
  await page.goto('#level-both')
  await expect(page.locator('.stage .wire-core')).toHaveCount(mine.wires.length)
  await page.locator('.test').dispatchEvent('click')
  await expect(page.locator('.win')).toBeVisible({ timeout: 15000 })
  await press(page, '.win [aria-label="Another way"]')
  await expect(page.locator('.two li')).toHaveCount(2)
  await press(page, '.two li:nth-child(2) button')
  await expect(page).toHaveURL(/#play$/)
  await expect.poll(async () => (await saved(page, 'circuit:play'))?.parts.filter((p: { type: string }) => p.type === 'switch').length).toBe(2)
})

test('a messy table gets tidy', async ({ page }) => {
  const [messy] = solutions.kettle(levels.find((l) => l.id === 'kettle')!)
  await remember(page, { introduced, 'circuit:play': messy })
  await page.goto('#play')
  await expect(page.locator('.stage .wire-core')).toHaveCount(messy.wires.length)
  const places = async () => (await saved(page, 'circuit:play'))?.parts.map((p: { x: number; y: number }) => [p.x, p.y])
  const before = await places()
  await press(page, '.tidy')
  await expect.poll(places).not.toEqual(before)
  await fits(page)
  await press(page, '.history .round')
  await expect.poll(places).toEqual(before)
})

test('a bench can be enlarged, and a hint shows all of it again', async ({ page }) => {
  await remember(page, { introduced })
  await page.goto('#level-series')
  await expect(page.locator('.stage .pin').first()).toBeVisible()
  const width = async () => Number((await page.locator('.bench > svg').getAttribute('viewBox'))!.split(' ')[2])
  const before = await width()
  await page.locator('.bench').focus()
  await page.keyboard.press('+')
  await expect.poll(width).toBeLessThan(0.8 * before)
  await press(page, '.show-all')
  await expect.poll(width).toBe(before)
  await page.locator('.bench').focus()
  await page.keyboard.press('+')
  await expect.poll(width).toBeLessThan(0.8 * before)
  await press(page, '.help')
  await expect.poll(width).toBe(before)
})

test('wires show their voltage', async ({ page }) => {
  await page.goto('#play')
  const cores = page.locator('.stage .wire-core')
  const colors = () => cores.evaluateAll((all) => all.map((e) => getComputedStyle(e).stroke))
  // The bench is measured before anything is drawn on it.
  await expect(cores).toHaveCount(3)
  const before = await colors()
  await press(page, '.volts button')
  // The first time, a card explains it.
  await expect(page.locator('dialog.info')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.volt-scale')).toContainText('4.5 V')
  const [plus, , minus] = await colors()
  expect(plus).not.toBe(before[0])
  expect(plus).not.toBe(minus)
  await page.reload()
  await expect(page.locator('.volts button')).toHaveAttribute('aria-pressed', 'true')
  await press(page, '.volts button')
  await expect.poll(colors).toEqual(before)
  await expect(page.locator('dialog.info')).toHaveCount(0)
})

test('everything leans with the phone', async ({ page }) => {
  test.skip(!test.info().project.use.hasTouch, 'Nobody leans a desktop computer.')
  await remember(page, { introduced })
  // An emulated phone may report how the screen of the computer is turned.
  await page.addInitScript(() => Object.defineProperty(screen, 'orientation', { value: { angle: 0 } }))
  await page.goto('#level-lean-right')
  const { x, y, width, height } = (await page.locator('.stage [role="button"][aria-label^="Tilt switch"]').first().boundingBox())!
  await page.touchscreen.tap(x + width / 2, y + height / 2)
  const follow = page.getByRole('button', { name: 'Lean this device instead' })
  await follow.tap()
  await expect(follow).toHaveAttribute('aria-pressed', 'true')
  // Sensors speak many times per second.
  const lean = (gamma: number) => page.evaluate((gamma) => { for (let i = 0; i < 12; i++) dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 30, gamma })) }, gamma)
  const now = async () => (await saved(page, 'circuit:lean-right'))?.parts.find((p: { type: string }) => p.type === 'tilt').lean
  // However somebody holds it at first, that is straight.
  await lean(10)
  await expect.poll(now).toBe(0)
  await expect.poll(async () => (await lean(-35), now())).toBeLessThan(-0.6)
  // In this level, the lamp lights up on the wrong side.
  await expect(page.locator('.status')).toHaveClass(/closed/)
  await expect.poll(async () => (await lean(50), now())).toBeGreaterThan(0.6)
  await expect(page.locator('.status')).toHaveClass(/open/)
  await follow.tap()
  await lean(-35)
  expect(await now()).toBeGreaterThan(0.6)
  // Without a sensor, the page says so and stops waiting.
  await follow.tap()
  await expect(page.locator('.notice')).toHaveText('This device does not tell how it leans.')
  await expect(follow).toHaveAttribute('aria-pressed', 'false')
})

test('a first visit starts with little, and the hand comes back after a test that fails', async ({ page }) => {
  await page.goto('')
  await expect(page.locator('.home-top nav .primary').last()).toHaveText('Start')
  await fits(page)
  await press(page, '.home-top nav .primary:last-child')
  await expect(page.locator('.stage .hand')).toBeVisible()
  for (const extra of ['.switcher', '.history', 'a[href="#play"]']) await expect(page.locator(extra)).toHaveCount(0)
  // Most people press the largest button first.
  await page.locator('.test').dispatchEvent('click')
  await expect(page.locator('.reason')).toHaveText('There is still a gap here.')
  await expect(page.locator('.stage .hand')).toHaveCount(0)
  await expect(page.locator('.stage .hand')).toBeVisible()
  await followHints(page, 'first-light')
  await expect(page.locator('.win')).toBeVisible()
  await expect(page.locator('.history button').first()).toBeEnabled()
  await page.goto('#')
  await expect(page.locator('.home-top nav .primary').last()).toHaveText('Continue')
  await expect(page.locator('.today')).toHaveCount(0)
})

test('a multimeter in the wrong place is explained, and each setting has its own words', async ({ page }) => {
  const level = levels.find((l) => l.id === 'measure-current')!
  const around = { ...level.start, wires: [...level.start.wires, ...wires('m1.0 l1.0', 'm1.1 l1.1').map((w) => ({ ...w, id: `x${w.id}` }))] }
  await remember(page, { introduced, done: solved, 'circuit:measure-current': around })
  await page.goto('#level-measure-current')
  // Nothing was hot here at the start, so this line only comes with the heat.
  await expect(page.locator('.goal .safe')).toHaveCount(0)
  await page.locator('.test').dispatchEvent('click')
  await expect(page.locator('.reason')).toContainText('like a wire')
  await expect(page.locator('.goal .safe')).toBeVisible()
  await expect(page.locator('.stage .hand')).toBeVisible()
  await page.goto('#')
  await page.locator('.catalog button', { hasText: 'Multimeter' }).click()
  for (const [mode, text] of [['V', 'both ends'], ['A', 'part of the path'], ['Ω', 'Disconnect']]) {
    await page.locator('.info .controls button', { hasText: mode }).click()
    await expect(page.locator('.info .try p')).toContainText(text)
  }
})

test('a gap that is at no certain place is told apart from a loose end', async ({ page }) => {
  // The button is in the path, so the lamp only glows while it is pressed. It should be the other way round.
  const level = levels.find((l) => l.id === 'fridge')!
  const button = { id: 'p1', type: 'button', x: 0, y: 140, rot: 0 }
  const start = { ...level.start, wires: level.start.wires.slice(0, 2) }
  await remember(page, { introduced, done: solved, 'circuit:fridge': { parts: [...start.parts, button], wires: [...start.wires, ...wires('d1.1 p1.0', 'p1.1 b1.1').map((w) => ({ ...w, id: `x${w.id}` }))] } })
  await page.goto('#level-fridge')
  await page.locator('.test').dispatchEvent('click')
  await expect(page.locator('.reason')).toHaveText('In this state, the circuit is open.')
  await page.goto('#level-both')
  await expect(page.locator('h1')).toHaveText('Two switches')
  await page.locator('.test').dispatchEvent('click')
  await expect(page.locator('.reason')).toHaveText('There are still parts in the tray.')
})

test('the workshop has something to repair', async ({ page }) => {
  await remember(page, { done: solved, introduced })
  await page.goto('#repair')
  await expect(page.locator('.bench')).toBeVisible()
  await fits(page)
})

test('a multimeter draws a curve that a finger can read', async ({ page }) => {
  await page.goto('#play')
  await press(page, '.extras > .round')
  await press(page, '.gallery button:has-text("Zigzag curve")')
  const points = async () => (await page.locator('.curve .pen').getAttribute('d'))!.slice(1).split('L').map((point) => point.split(' ').map(Number)).map(([x, y]) => ({ x, y }))
  // Up and down again takes more than a second.
  await expect.poll(async () => (await points()).length).toBeGreaterThan(200)
  await press(page, '.time button')
  const curve = await points()
  const glass = page.locator('.curve .screen-glass')
  const { width, height } = (await glass.boundingBox())!
  const [, , whole] = (await glass.locator('svg').getAttribute('viewBox'))!.split(' ').map(Number)
  const read = async ({ x }: { x: number }) => {
    await glass.hover({ position: { x: Math.min(width - 2, (width * x) / whole), y: height / 2 } })
    return parseFloat((await page.locator('.curve output').textContent())!)
  }
  // The highest and the lowest point of the second half, when everything has settled.
  const late = curve.slice(curve.length / 2)
  const [top, bottom] = [late.reduce((a, b) => (b.y < a.y ? b : a)), late.reduce((a, b) => (b.y > a.y ? b : a))]
  expect(await read(top)).toBeGreaterThan((await read(bottom)) + 0.8)
})

test('an own circuit becomes a problem for a friend', async ({ page }) => {
  const [mine] = solutions.both(levels.find((l) => l.id === 'both')!)
  await remember(page, { introduced, 'circuit:play': mine })
  await page.goto('#play')
  await expect(page.locator('.stage .wire-core')).toHaveCount(mine.wires.length)
  await press(page, '.sharing:last-child > .round')
  await press(page, '.share-list button:has-text("Make a task")')
  await expect(page.locator('.devices .goal-rows li')).toHaveCount(4)
  // The friend only gets the link.
  await page.goto(`#task-${await toCode(mine)}`)
  await expect(page.locator('.goal .goal-rows li').first()).toBeVisible()
  await expect(page.locator('.stage .wire-core')).toHaveCount(0)
  const [name] = await saved(page, 'boards')
  await followHints(page, name)
  await expect(page.locator('.win')).toContainText('You solved it!')
})

test('a badge brings a certificate with a name on it', async ({ page }) => {
  await page.addInitScript(() => (window.print = () => (document.documentElement.dataset.printed = document.querySelector('.sheet .name')?.textContent ?? '')))
  await remember(page, { done: levels.slice(0, 4).map((l) => l.id) })
  await page.goto('')
  await fits(page)
  await press(page, '.award-button')
  await page.locator('.award input').fill('Ada')
  await expect(page.locator('.award .certificate .name')).toHaveText('Ada')
  await expect(page.locator('.award .certificate .medal')).toHaveCount(1)
  await press(page, '.award .primary')
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'Ada')
  await page.reload()
  await press(page, '.award-button')
  await expect(page.locator('.award input')).toHaveValue('Ada')
})

test('the circuit of the day lights a lamp of the week', async ({ page }) => {
  // A Wednesday. Only the calendar stands still, the page itself goes on.
  await page.clock.setFixedTime(new Date('2027-01-06T12:00:00'))
  const day = Math.round(Date.UTC(2027, 0, 6) / 864e5)
  await remember(page, { introduced, done: solved, days: [day - 2, day - 1] })
  await page.goto('')
  await expect(page.locator('.today .in-a-row')).toContainText('2')
  await press(page, '.today')
  await expect(page.locator('.bench .part, .bench .solder').first()).toBeVisible()
  await followHints(page, 'today')
  await expect.poll(() => saved(page, 'days')).toEqual([day - 2, day - 1, day])
  await press(page, '.win .primary')
  await expect(page.locator('.today.solved .in-a-row')).toContainText('3')
})

test('a friend gets a broken circuit and repairs it', async ({ page }) => {
  await remember(page, { introduced })
  await page.goto('#break-first-light')
  await expect(page.locator('.test')).toBeDisabled()
  const middle = await page.locator('.wire-core').first().evaluate((e: SVGPathElement) => {
    const p = e.getPointAtLength(e.getTotalLength() / 2)
    const m = e.getScreenCTM()!
    return { x: p.x * m.a + m.e, y: p.y * m.d + m.f }
  })
  await page.mouse.dblclick(middle.x, middle.y)
  await press(page, '.test:enabled')
  await expect(page.locator('.qr')).toBeVisible()
  const broken = await saved(page, 'circuit:break')
  expect(broken.wires).toHaveLength(1)
  await page.goto(`#puzzle-${await toPuzzle('first-light', broken)}`)
  await followHints(page, 'puzzle')
  await press(page, '.win .primary')
  await expect(page.locator('.chooser .gallery a').first()).toBeVisible()
})

test('the page also opens without a network', async ({ page, browserName }) => {
  await page.goto('')
  await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true))
  // Requests of a worker itself can only be stopped in Chromium. Elsewhere it is enough that the copy is complete.
  if (browserName === 'chromium') {
    await page.context().setOffline(true)
    await page.reload()
    await expect(page.locator('.node')).toHaveCount(levels.length)
    // The screens behind the map come in a piece of their own.
    await page.goto('#level-first-light')
    await expect(page.locator('.bench .part').first()).toBeVisible()
  }
  const kept = await page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).map((r) => new URL(r.url).pathname))
  expect(kept).toContain('/')
  for (const piece of [/index-.*\.js$/, /screens-.*\.js$/]) expect(kept.some((path) => piece.test(path))).toBe(true)
})
