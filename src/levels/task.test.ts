import { describe, expect, it } from 'vitest'
import type { Circuit } from '../circuit/types'
import { evaluate } from './evaluate'
import { examples } from './examples'
import { solve } from './follow'
import { levels, part, wires } from './levels'
import { solutions } from './solutions'
import { taskOf } from './task'

const solved = (id: string) => solutions[id](levels.find((l) => l.id === id)!)[0]
const rowsOf = (c: Circuit) => {
  const found = taskOf(c)
  return 'level' in found ? found.level.rows : found.obstacle
}

describe('a task from a circuit', () => {
  it('tells what the circuit does', () => {
    expect(rowsOf(solved('both'))).toEqual([
      { switches: [false, false], lamps: ['dark'] }, { switches: [false, true], lamps: ['dark'] }, { switches: [true, false], lamps: ['dark'] }, { switches: [true, true], lamps: ['lit'] },
    ])
    expect(rowsOf(solved('only-dark'))).toEqual([{ sensors: [1], leds: ['dark'] }, { sensors: [0], leds: ['lit'] }])
    expect(rowsOf(solved('safe-lamp'))).toEqual([{ lean: 'level', lamps: ['lit'] }, { lean: 'left', lamps: ['dark'] }, { lean: 'right', lamps: ['dark'] }])
    expect(rowsOf(solved('blinker'))).toEqual([{ lamps: ['blink'] }])
    expect(rowsOf(solved('two-digits'))).toEqual(expect.arrayContaining([{ buttons: [false, false], shows: [''] }, { buttons: [true, false], shows: ['1'] }]))
  })

  it('has at most four goals, and they show every result', () => {
    const rows = rowsOf(solved('code-lock'))
    expect(rows).toHaveLength(4)
    expect(JSON.stringify(rows)).toContain('right')
    expect(JSON.stringify(rows)).toContain('still')
  })

  it('starts unsolved, and the hints lead to a solution', () => {
    let count = 0
    for (const { title, circuit } of [...examples, ...['both', 'either', 'main-switch', 'door-alarm', 'hot-fan', 'safe-lamp', 'two-digits', 'own-resistor'].map((id) => ({ title: id, circuit: solved(id) }))]) {
      const found = taskOf(circuit)
      if (!('level' in found)) continue
      count++
      const { level } = found
      expect(evaluate(level.start, level.rows).passed, title).toBe(false)
      expect(level.start.wires).toEqual([])
      solve(level, level.start, 80)
    }
    expect(count).toBeGreaterThan(14)
  })

  it('is the same wherever the switches stand', () => {
    const c = solved('both')
    expect(taskOf({ ...c, parts: c.parts.map((p) => (p.type === 'switch' ? { ...p, closed: true } : p)) })).toEqual(taskOf(c))
  })

  it('needs something to do', () => {
    const [battery, lamp, resistor] = [part('b1', 'battery', -200, 0, 90), part('l1', 'lamp', 200, 0, 90), part('r1', 'resistor', 0, -140, 0, { ohms: 100 })]
    expect(rowsOf({ parts: [battery, lamp], wires: [] })).toBe('loose')
    expect(rowsOf({ parts: [lamp, resistor], wires: wires('l1.0 r1.0') })).toBe('noBattery')
    expect(rowsOf({ parts: [battery, resistor], wires: wires('b1.0 r1.0', 'r1.1 b1.1') })).toBe('dull')
    expect(rowsOf({ parts: [battery, lamp], wires: wires('b1.0 l1.0') })).toBe('dull')
    // A short circuit is nothing to ask a friend for.
    expect(rowsOf({ parts: [battery, lamp], wires: wires('b1.0 l1.0', 'l1.1 b1.1', 'b1.0 b1.1') })).toBe('tricky')
  })
})
