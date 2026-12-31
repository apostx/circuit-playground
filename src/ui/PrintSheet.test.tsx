import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { board, part, pcb } from '../levels/levels'
import { PrintSheet } from './PrintSheet'

vi.stubGlobal('matchMedia', () => ({ matches: false }))

const sheet = (sides: 1 | 2, ...copper: string[]) =>
  renderToString(<PrintSheet circuit={pcb([11, 9, sides], [part('b1', 'battery', 0, 0), part('l1', 'lamp', 0, 0), part('d1', 'led', 0, 0, 0, { tint: 'blue' }), part('l2', 'lamp', 0, 0)], ['3 0', '1 3', '6 3', '1 6'], ...copper)} />)

it('draws the board in its true size', () => {
  // Ten steps of a tenth of an inch, and the bare edge on both sides.
  const width = (10 * 2.54 + 2 * 2.794 + 0.254).toFixed(2)
  const height = (8 * 2.54 + 2 * 2.794 + 0.254).toFixed(2)
  expect(sheet(1, '3,0 3,3').match(new RegExp(`width:${width}mm;height:${height}mm`, 'g'))).toHaveLength(2)
  expect(sheet(1)).toContain('width:50mm')
})

it('lists equal parts together', () => {
  const html = sheet(1)
  for (const item of ['1 ×</b><span>Battery</span><span class="notranslate">4.5 V', '2 ×</b><span>Lamp', '1 ×</b><span>LED</span><span>(blue)']) expect(html).toContain(item)
})

/** How many black and pale lines the pictures of both sides have. */
const lines = (html: string) => html.split('class="true-size"').slice(1).map((picture) =>
  ['line pale', 'line'].map((name) => picture.split(`<g class="${name}">`)[1].split('</g>')[0].split('<path').length - 1))

it('tells what to buy, and how to find the right leg', () => {
  const html = sheet(1)
  expect(html).toContain('Three AA batteries in a holder.')
  expect(html).toContain('The longer leg is +.')
  expect(html).not.toContain('BC337')
  expect(html).toContain('never a wall socket')
})

it('tells which way round a transistor and a chip stand on a breadboard', () => {
  const on = (holes: string, chip: string) => renderToString(<PrintSheet circuit={board([part('b1', 'battery', 0, 0), part('t1', 'transistor', 0, 0), part('u1', 'timer', 0, 0)], ['+1 -1', holes, chip])} />)
  const usual = on('b3 b4 b5', 'f6 f7 f8 f9 e9 e8 e7 e6')
  expect(usual).toContain('flat side towards you')
  expect(usual).toContain('notch on the left')
  const turned = on('b5 b4 b3', 'e9 e8 e7 e6 f6 f7 f8 f9')
  expect(turned).toContain('flat side away from you')
  expect(turned).toContain('notch on the right')
})

it('puts the lines below the board when one side is enough for them', () => {
  expect(lines(sheet(1, '3,0 3,3'))).toEqual([[1, 0], [0, 1]])
  expect(lines(sheet(2, '3,0 3,3'))).toEqual([[1, 0], [0, 1]])
  expect(lines(sheet(2, '_3,0 3,3'))).toEqual([[1, 0], [0, 1]])
})

it('keeps both sides apart when both have lines', () => {
  expect(lines(sheet(2, '3,0 3,3', '1,3 1,6', '_7,0 7,2 6,2 6,3'))).toEqual([[0, 2], [0, 1]])
})
