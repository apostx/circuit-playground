import { describe, expect, it } from 'vitest'
import { parseCircuit } from '../circuit/edit'
import { levels } from './levels'
import { solutions } from './solutions'
import { starLevel, stars } from './stars'

describe('circuits of the levels', () => {
  // A damaged circuit is thrown away when the page opens, so the learner would start all over again.
  it('can be saved and opened again', () => {
    for (const level of [...levels, ...stars.map((star) => starLevel(star).level)]) {
      for (const circuit of [level.start, ...solutions[level.id](level)]) expect(parseCircuit(JSON.parse(JSON.stringify(circuit))), level.id).not.toBeNull()
    }
  })
})
