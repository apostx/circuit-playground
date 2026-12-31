import { useState } from 'react'
import { outline } from '../levels/outline'
import { loadName, NAME_LENGTH, saveName } from '../storage'
import { ui } from '../texts'
import { Dialog } from './Dialog'
import { Award, Star, Wrench } from './Icons'
import { Medal } from './Medal'
import { Mini } from './Mini'
import { Printing } from './Printing'

export interface Achievements {
  done: string[]
  stars: string[]
  repairs: number
}

/** The chapters with a badge. */
export const badgesOf = (done: string[]): number[] => outline.flatMap((c, i) => (c.levels.every((l) => done.includes(l.id)) ? [i] : []))

/** The more badges there are, the smaller they get, so that all of them fit on one sheet. */
const gridFor = (count: number): { columns: number; size: number } =>
  count <= 5 ? { columns: count, size: 14 } : count <= 12 ? { columns: 6, size: 10.5 } : count <= 24 ? { columns: 8, size: 7.4 } : { columns: 10, size: 4.9 }

/** A sheet of paper lying on its side. All its sizes depend on its width, so it looks the same on the screen and in print. */
export function Certificate({ name, done, stars, repairs, date }: Achievements & { name: string; date: Date }) {
  const badges = badgesOf(done)
  const { columns, size } = gridFor(badges.length)
  return (
    <div className="certificate">
      <div>
        <h1>{ui.certificate}</h1>
        <p className="name" translate="no">{name || '\u00a0'}</p>
        <ul className="counts">
          <li><Mini tight type="lamp" view="picture" light="bright" /><b translate="no">{done.length}</b> <span>{ui.problemsSolved}</span></li>
          {stars.length > 0 && <li><Star /><b translate="no">{stars.length}</b> <span>{ui.starsWon}</span></li>}
          {repairs > 0 && <li><Wrench /><b translate="no">{repairs}</b> <span>{ui.circuitsRepaired}</span></li>}
        </ul>
        <ul className="badges" style={{ '--columns': columns, '--size': `${size}cqw` } as React.CSSProperties}>
          {badges.map((i) => <li key={i}><Medal chapter={i} /><span>{outline[i].title}</span></li>)}
        </ul>
        <footer><span translate="no">Circuit Playground</span><time dateTime={date.toISOString().slice(0, 10)}>{date.toLocaleDateString('en-US', { dateStyle: 'long' })}</time></footer>
      </div>
    </div>
  )
}

/** Paper lies on its side only for this sheet. A named page would leave an empty one before it. */
const LANDSCAPE = '@page { size: A4 landscape; margin: 10mm; }'

export function CertificateCard({ onClose, ...won }: Achievements & { onClose: () => void }) {
  const [name, setName] = useState(loadName)
  const [date] = useState(() => new Date())
  const paper = <Certificate {...won} name={name.trim()} date={date} />
  return (
    <Dialog className="devices award" title={ui.certificate} onClose={onClose}>
      {paper}
      <input
        value={name} maxLength={NAME_LENGTH} placeholder={ui.yourName} aria-label={ui.yourName} autoComplete="off" spellCheck={false}
        onChange={(e) => {
          setName(e.target.value)
          saveName(e.target.value.trim())
        }}
      />
      <Printing className="primary" sheet={() => <div className="sheet"><style>{LANDSCAPE}</style>{paper}</div>}><span>{ui.printIt}</span></Printing>
      <p>{ui.nameStays}</p>
    </Dialog>
  )
}

/** Appears with the first badge. */
export function CertificateButton(won: Achievements) {
  const [open, setOpen] = useState(false)
  if (badgesOf(won.done).length === 0) return null
  return (
    <>
      <button type="button" className="round award-button" aria-label={ui.certificate} title={ui.certificate} onClick={() => setOpen(true)}><Award /></button>
      {open && <CertificateCard {...won} onClose={() => setOpen(false)} />}
    </>
  )
}
