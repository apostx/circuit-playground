import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, it } from 'vitest'

/** Every file that a file needs right away, without types and without what is loaded later. */
function reach(start: string): Map<string, string | null> {
  const seen = new Map<string, string | null>([[start, null]])
  for (const file of seen.keys()) {
    for (const [, , what, from] of readFileSync(file, 'utf8').matchAll(/^(import|export) (?!type\b)([^;\n]*?) from '(\.[^']*)'/gm)) {
      const inner = /\{(.*)\}/.exec(what)?.[1].split(',').map((n) => n.trim()).filter(Boolean)
      if (inner?.every((n) => n.startsWith('type '))) continue
      const found = ['.ts', '.tsx'].map((end) => join(dirname(file), from) + end).find((path) => existsSync(path))
      if (found && !seen.has(found)) seen.set(found, file)
    }
  }
  return seen
}

it('the map opens without the levels, the simulation and the benches', () => {
  const needed = reach('src/main.tsx')
  expect(needed.has('src/ui/Home.tsx')).toBe(true)
  for (const heavy of ['src/levels/levels.ts', 'src/levels/solutions.ts', 'src/circuit/solver.ts', 'src/circuit/simulate.ts', 'src/circuit/pcb.ts', 'src/circuit/edit.ts', 'src/ui/Bench.tsx']) {
    expect(needed.has(heavy), `${heavy} is needed by ${needed.get(heavy)}`).toBe(false)
  }
})
