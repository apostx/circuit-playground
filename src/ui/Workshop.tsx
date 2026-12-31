import { REPAIR } from '../routes'
import { useMemo, useState } from 'react'
import type { Circuit } from '../circuit/types'
import { levelOf, newJob } from '../levels/workshop'
import { loadRepairs, saveCircuit, saveRepairs, type Repairs } from '../circuits'
import { ui } from '../texts'
import { Skip } from './Icons'
import { LevelScreen, type ScreenProps } from './LevelScreen'
import { PuzzleButton } from './Puzzle'

/** The route, and the name under which the circuit is saved. */

/** Puts another broken circuit on the bench. */
function begin(count: number, done: string[], last?: string): Repairs & { job: NonNullable<Repairs['job']> } {
  const repairs = { count, job: newJob(done, count, last) }
  saveRepairs(repairs)
  saveCircuit(REPAIR, repairs.job.start)
  return repairs
}

/** Broken circuits without an end, made from the levels that are solved. */
export function Workshop({ done, onPlay, ...looks }: ScreenProps & { done: string[]; onPlay: (c: Circuit) => void }) {
  const [{ count, job }, setRepairs] = useState(() => {
    const { count, job } = loadRepairs()
    return job ? { count, job } : begin(count, done)
  })
  const [turn, setTurn] = useState(0)
  const [fixed, setFixed] = useState(false)
  const { origin, level } = useMemo(() => levelOf(job), [job])
  const onDone = () => {
    if (fixed) return
    setFixed(true)
    // The next visit starts with another one.
    saveRepairs({ count: count + 1, job: null })
  }
  const onNext = () => {
    setRepairs(begin(count + Number(fixed), done, job.level))
    setFixed(false)
    setTurn(turn + 1)
    scrollTo(0, 0)
  }
  const last = (
    <>
      <PuzzleButton done={done} />
      <button type="button" className="round" aria-label={ui.otherRepair} title={ui.otherRepair} onClick={onNext}><Skip /></button>
    </>
  )
  return <LevelScreen key={turn} {...looks} level={level} next={null} allDone={false} isLast={false} onDone={onDone} onPlay={onPlay} last={last} repair={{ origin, count: count + 1, onNext }} />
}
