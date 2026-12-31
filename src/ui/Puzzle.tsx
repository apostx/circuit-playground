import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Circuit } from '../circuit/types'
import { chapterOf, chapters, levels, type Level } from '../levels/levels'
import { fromPuzzle, toBreak, toPuzzle } from '../levels/puzzle'
import { breakable, known, levelOf, type Job } from '../levels/workshop'
import { simulate } from '../circuit/simulate'
import { BREAK, PUZZLE } from '../routes'
import { loadCircuit, loadRepairs, openBench, saveRepairs } from '../circuits'
import { ui } from '../texts'
import { CopyLink } from './CopyLink'
import { Dialog } from './Dialog'
import { Puzzle, Send } from './Icons'
import { ChapterButton } from './Jumps'
import { LevelScreen, type ScreenProps } from './LevelScreen'
import { QrCode } from './QrCode'
import { Snapshot } from './Snapshot'

/** The routes for breaking a circuit and for repairing one from a friend. The names of the benches are the same without the dash. */

/** Longer links make a pattern that is too fine for many cameras. */
const MOST_IN_CODE = 420

/** The solved levels, one chapter at a time. */
export function Chooser({ done, first, onClose }: { done: string[]; first?: Level; onClose: () => void }) {
  const choice = known(done)
  const open = chapters.map((_, i) => i).filter((i) => choice.some((l) => chapterOf(l) === i))
  const [chapter, setChapter] = useState(first ? chapterOf(first) : open.at(-1)!)
  const shown = useMemo(() => choice.filter((l) => chapterOf(l) === chapter).map((level) => {
    const circuit = breakable(level)
    return { level, circuit, sim: { ...simulate(circuit), wires: {} } }
  }), [chapter])
  return (
    <Dialog className="examples chooser" title={ui.puzzle} onClose={onClose}>
      <p>{ui.chooseCircuit}</p>
      {open.length > 1 && (
        <nav className="chapter-row" aria-label={ui.chapters}>
          {open.map((i) => <ChapterButton key={i} chapter={i} won={false} current={i === chapter} onPress={() => setChapter(i)} />)}
        </nav>
      )}
      <ul className="gallery">
        {shown.map(({ level, circuit, sim }) => (
          <li key={level.id}>
            <a href={`#${BREAK}${level.id}`} onClick={onClose}>
              <Snapshot circuit={circuit} sim={sim} view="picture" />
              <span>{level.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}

/** The way to a puzzle for a friend. */
export function PuzzleButton({ done, first }: { done: string[]; first?: Level }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="round to-puzzle" aria-label={ui.puzzle} title={ui.puzzle} onClick={() => setOpen(true)}><Puzzle /></button>
      {open && <Chooser done={done} first={first} onClose={() => setOpen(false)} />}
    </>
  )
}

/** A link for a friend, also as a pattern for the camera. */
export function SendCard({ link, title = ui.puzzle, text = ui.friendRepairs, children, onClose }: { link: string; title?: string; text?: string; children?: ReactNode; onClose: () => void }) {
  const canShare = typeof navigator !== 'undefined' && !!navigator.share
  return (
    <Dialog className="devices" title={title} onClose={onClose}>
      {children}
      {link && link.length <= MOST_IN_CODE && <QrCode text={link} />}
      <p>{text}</p>
      {canShare && <button type="button" className="long-button" onClick={() => void navigator.share({ url: link }).catch(() => {})}><Send /><span>{ui.sendLink}</span></button>}
      <CopyLink className="long-button" link={link} />
    </Dialog>
  )
}

interface Props extends ScreenProps {
  done: string[]
  onPlay: (c: Circuit) => void
}

/** A working circuit to break. The goals show at once when it no longer does what it should. */
export function BreakScreen({ id, done, ...rest }: Props & { id: string }) {
  const { origin, level } = useMemo(() => {
    const origin = levels.find((l) => l.id === id)!
    const start = toBreak(origin, loadCircuit(id))
    openBench('break', id, start)
    return levelOf({ level: id, start }, 'break', 'Break something. A friend repairs it.')
  }, [id])
  const [link, setLink] = useState('')
  const onSend = (c: Circuit) => void toPuzzle(id, c).then((code) => setLink(`${location.origin}${location.pathname}#${PUZZLE}${code}`))
  return (
    <>
      <LevelScreen {...rest} level={level} next={null} allDone={false} isLast={false} onDone={() => {}} breaking={{ origin, onSend }} last={<PuzzleButton done={done} first={origin} />} />
      {link && <SendCard link={link} onClose={() => setLink('')} />}
    </>
  )
}

/** Somebody else's broken circuit. */
export function PuzzleScreen({ code, done, onLost, ...rest }: Props & { code: string; onLost: () => void }) {
  const [job, setJob] = useState<Job | null>(null)
  useEffect(() => {
    let current = true
    void fromPuzzle(code).then((found) => {
      if (!current) return
      if (!found) return onLost()
      openBench('puzzle', code, found.start)
      setJob(found)
    })
    return () => {
      current = false
    }
  }, [code])
  return job && <Repair job={job} done={done} {...rest} />
}

function Repair({ job, done, ...rest }: Props & { job: Job }) {
  const { origin, level } = useMemo(() => levelOf(job, 'puzzle', 'A friend broke this. Repair it.'), [job])
  const [count, setCount] = useState(0)
  const [choosing, setChoosing] = useState(false)
  const onDone = () => {
    if (count > 0) return
    const repairs = loadRepairs()
    saveRepairs({ ...repairs, count: repairs.count + 1 })
    setCount(repairs.count + 1)
  }
  return (
    <>
      <LevelScreen
        {...rest} level={level} next={null} allDone={false} isLast={false} onDone={onDone} last={<PuzzleButton done={done} />}
        repair={{ origin, count, next: ui.yourTurn, onNext: () => setChoosing(true) }}
      />
      {/* Whoever has just repaired a circuit also knows it well enough to break it. */}
      {choosing && <Chooser done={[...done, origin.id]} first={origin} onClose={() => setChoosing(false)} />}
    </>
  )
}
