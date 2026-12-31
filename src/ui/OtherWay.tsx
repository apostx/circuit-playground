import { useMemo, useState } from 'react'
import type { Circuit } from '../circuit/types'
import type { Level } from '../levels/levels'
import { atWork, otherWay } from '../levels/ways'
import { ui } from '../texts'
import { Dialog } from './Dialog'
import { Fork } from './Icons'
import { Still } from './Shelf'

/** After a level is solved: a different circuit that does the same, next to the learner's own. */
export function OtherWay({ level, circuit, onPlay }: { level: Level; circuit: Circuit; onPlay: (c: Circuit) => void }) {
  const [open, setOpen] = useState(false)
  const both = useMemo(() => {
    const other = otherWay(level, circuit)
    return other && [circuit, other].map((c) => atWork(level, c))
  }, [level, circuit])
  if (!both) return null
  return (
    <>
      <button type="button" className="round" aria-label={ui.otherWay} title={ui.otherWay} onClick={() => setOpen(true)}><Fork /></button>
      {open && (
        <Dialog className="examples two" title={ui.otherWay} onClose={() => setOpen(false)}>
          <ul className="gallery">
            {both.map((c, i) => (
              <li key={i}>
                <button type="button" onClick={() => onPlay(c)}>
                  <Still circuit={c} />
                  <span>{i === 0 ? ui.yours : ui.alsoWorks}</span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  )
}
