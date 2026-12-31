import { expect, it } from 'vitest'
import { plug } from '../circuit/board'
import { connect, flipPart, movePart, newPart, removePart, removeWire, stepValue } from '../circuit/edit'
import { draw, takeOff } from '../circuit/pcb'
import { EMPTY } from '../circuit/types'
import { board, part, pcb, wires } from '../levels/levels'
import { cueFor, NOTES } from './cues'

const parts = [part('b1', 'battery', -200, 0, 90), part('r1', 'resistor', 0, -140, 0, { ohms: 100 })]
const table = { parts, wires: wires('b1.0 r1.0') }

it('hears wires, new parts, and what goes away', () => {
  expect(cueFor(table, connect(table, { part: 'r1', pin: 1 }, { part: 'b1', pin: 1 }))).toBe('connect')
  expect(cueFor(table, { ...table, parts: [...parts, newPart(table, 'lamp')] })).toBe('place')
  expect(cueFor(table, removeWire(table, 'w1'))).toBe('remove')
  expect(cueFor(table, removePart(table, 'r1'))).toBe('remove')
  expect(cueFor(table, EMPTY)).toBe('remove')
})

it('stays silent when nothing is joined or put down', () => {
  expect(cueFor(table, table)).toBeNull()
  expect(cueFor(table, movePart(table, 'r1', 0, 140))).toBeNull()
  expect(cueFor(table, stepValue(table, 'r1', 1))).toBeNull()
  expect(cueFor(table, flipPart(table, 'r1'))).toBeNull()
})

it('hears a leg in another hole, and copper', () => {
  const plugged = board(parts, ['+1 -1', 'c4 c8'], '+4 a4')
  expect(cueFor(plugged, plug(plugged, { part: 'r1', pin: 1 }, plugged.parts[1].holes![1] + 1))).toBe('place')
  const copper = pcb([13, 6], parts, ['4 0', '2 3'], '4,0 4,2')
  expect(cueFor(copper, draw(copper, 0, [41, 42, 43]))).toBe('connect')
  expect(cueFor(copper, takeOff(copper, 'r1'))).toBe('remove')
})

it('plays short, soft notes in order', () => {
  for (const [cue, notes] of Object.entries(NOTES)) {
    expect(notes.map(([at]) => at), cue).toEqual(notes.map(([at]) => at).toSorted((a, b) => a - b))
    for (const [at, hz, fade, loudness] of notes) {
      expect(at + fade, cue).toBeLessThan(1.5)
      expect(hz >= 200 && hz <= 1100, cue).toBe(true)
      expect(loudness, cue).toBeLessThanOrEqual(1)
    }
  }
})
