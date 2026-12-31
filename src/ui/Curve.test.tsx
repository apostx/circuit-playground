import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Engine } from '../circuit/engine'
import type { Circuit } from '../circuit/types'
import { part, wires } from '../levels/levels'
import { Curve, endFor } from './Curve'

/** A capacitor that fills through a resistor, with a multimeter in the way of the current or across the capacitor. */
const filling = (mode: 'V' | 'A', swapped = false): Circuit => {
  const [plus, minus] = swapped ? ['m1.1', 'm1.0'] : ['m1.0', 'm1.1']
  return {
    parts: [part('b1', 'battery', -200, 0, 90), part('r1', 'resistor', 0, -100, 0, { ohms: 220 }), part('c1', 'capacitor', 200, 0, 90, { uf: 4700 }), part('m1', 'meter', 0, 100, 0, { mode })],
    wires: mode === 'V' ? wires('b1.0 r1.0', 'r1.1 c1.0', 'c1.1 b1.1', `c1.0 ${plus}`, `c1.1 ${minus}`) : wires(`b1.0 ${plus}`, `${minus} r1.0`, 'r1.1 c1.0', 'c1.1 b1.1'),
  }
}
const draw = (c: Circuit) => {
  const engine = new Engine(c)
  engine.run(5)
  const html = renderToStaticMarkup(<Curve engine={engine} meter={c.parts.find((p) => p.type === 'meter')!} />)
  const heights = html.match(/class="pen" d="M([^"]+)"/)![1].split('L').map((point) => Number(point.split(' ')[1]))
  return { html, first: heights[1], last: heights.at(-1)!, count: heights.length }
}

describe('the curve of a multimeter', () => {
  it('goes up with the voltage of a filling capacitor', () => {
    const { html, first, last, count } = draw(filling('V'))
    expect(count).toBeGreaterThan(200)
    // Higher on the screen means a smaller number.
    expect(last).toBeLessThan(first - 20)
    expect(html).toMatch(/>4\.[3-5] V</)
  })

  it('goes down with the current', () => {
    const { html, first, last } = draw(filling('A'))
    expect(last).toBeGreaterThan(first + 10)
    expect(html).toContain('mA<')
  })

  it('goes below zero when the probes are swapped', () => {
    const { first, last } = draw(filling('V', true))
    expect(first).toBeCloseTo(22, 0)
    expect(last).toBeGreaterThan(36)
  })

  it('has a scale that fits', () => {
    expect(endFor('V', [0, 4.5])).toBe(5)
    expect(endFor('V', [-9, 0])).toBe(10)
    expect(endFor('A', [0.0204])).toBe(0.025)
    expect(endFor('A', [99])).toBe(5)
  })

  it('starts again when a multimeter is added', () => {
    const c = filling('V')
    const engine = new Engine({ ...c, parts: c.parts.slice(0, 3), wires: c.wires.slice(0, 3) })
    engine.run(1)
    engine.load(c)
    expect(engine.samples).toEqual([])
    engine.run(1)
    expect(engine.samples.every((s) => s.read?.length === 1)).toBe(true)
  })
})
