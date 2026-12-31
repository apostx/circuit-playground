import { beforeEach, expect, it, vi } from 'vitest'
import type { Circuit } from './circuit/types'
import { levels, part, pcb } from './levels/levels'
import { loadCircuit, loadShelf, MOST_KEPT, openOwn, saveCircuit, saveShelf } from './circuits'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
beforeEach(() => store.clear())

const circuit = levels[0].start

it('keeps circuits with their names', () => {
  saveShelf([{ id: 'a', name: 'Mine', circuit }, { id: 'b', name: '', circuit }])
  expect(loadShelf().map(({ id, name }) => [id, name])).toEqual([['a', 'Mine'], ['b', '']])
  expect(loadShelf()[0].circuit.parts).toEqual(circuit.parts)
})

it('takes only what it knows from the shelf', () => {
  const save = (value: unknown) => store.set('circuit-playground:shelf', JSON.stringify(value))
  for (const junk of [null, 7, {}, [null], [{ id: 'a' }], [{ id: 1, name: 'x', circuit }], [{ id: 'a', name: 'x', circuit: { parts: 'no' } }]]) {
    save(junk)
    expect(loadShelf(), JSON.stringify(junk)).toEqual([])
  }
  save([{ id: 'a', name: 'x'.repeat(99), circuit }, { id: 'b', name: 5, circuit }])
  expect(loadShelf().map((k) => k.name)).toEqual(['x'.repeat(24), ''])
  save(Array.from({ length: 99 }, (_, i) => ({ id: `k${i}`, name: '', circuit })))
  expect(loadShelf()).toHaveLength(MOST_KEPT)
})

it('keeps the last boards for own circuits', () => {
  const bare = (cols: number): Circuit => pcb([cols, 11, 2], [part('b1', 'battery', 0, 0)], ['3 0'])
  for (let i = 0; i < 14; i++) {
    openOwn(`own-${i}`, bare(13))
    saveCircuit(`own-${i}`, bare(13))
  }
  expect(loadCircuit('own-1')).toBeNull()
  expect(loadCircuit('own-2')).not.toBeNull()
  // The same circuit may get a larger board in a later version of the page.
  openOwn('own-13', bare(15))
  expect(loadCircuit('own-13')!.pcb!.cols).toBe(15)
})
