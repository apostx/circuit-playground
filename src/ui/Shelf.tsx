import { useEffect, useMemo, useState } from 'react'
import { Engine } from '../circuit/engine'
import { isTimed, simulate, type Sim } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'
import { examples } from '../levels/examples'
import { loadShelf, MOST_KEPT, saveShelf, type Kept } from '../circuits'
import { ui } from '../texts'
import { Check, Close, Plus, Undo } from './Icons'
import { Snapshot } from './Snapshot'

/** Long enough for blinking lights to have started. */
const LATER = 1.2

/** A circuit at work, standing still. */
function moment(circuit: Circuit): Sim {
  if (!isTimed(circuit)) return simulate(circuit)
  const engine = new Engine(circuit)
  engine.run(LATER)
  return engine.sim
}

const RESTING: Sim = { status: 'open', parts: {}, wires: {} }
const known = new WeakMap<Circuit, Sim>()
const waiting = new Set<() => void>()

/** One after the other, so that the card opens at once and the lights go on a moment later. */
function soon(work: () => void) {
  const next = () => {
    const [first] = waiting
    if (!first) return
    waiting.delete(first)
    first()
    setTimeout(next)
  }
  if (waiting.size === 0) setTimeout(next)
  waiting.add(work)
  return () => void waiting.delete(work)
}

/** A picture of a circuit with its lights on. */
export function Still({ circuit }: { circuit: Circuit }) {
  const [sim, setSim] = useState(known.get(circuit) ?? RESTING)
  useEffect(() => {
    if (known.has(circuit)) return setSim(known.get(circuit)!)
    return soon(() => {
      known.set(circuit, { ...moment(circuit), wires: {} })
      setSim(known.get(circuit)!)
    })
  }, [circuit])
  return <Snapshot circuit={circuit} sim={sim} view="picture" />
}

/** Ready circuits to take apart. */
export const Gallery = ({ onOpen }: { onOpen: (c: Circuit) => void }) => (
  <ul className="gallery">
    {examples.map(({ title, circuit }) => (
      <li key={title}>
        <button type="button" onClick={() => onOpen(circuit)}>
          <Still circuit={circuit} />
          <span>{title}</span>
        </button>
      </li>
    ))}
  </ul>
)

/** What somebody has built and wants to keep. A circuit that is taken away can come back until the card closes. */
export function Shelf({ circuit, onOpen }: { circuit: Circuit; onOpen: (c: Circuit) => void }) {
  const [kept, setKept] = useState(loadShelf)
  const [gone, setGone] = useState<string[]>([])
  const change = (next: Kept[], without = gone) => {
    setKept(next)
    setGone(without)
    saveShelf(next.filter((k) => !without.includes(k.id)))
  }
  const same = useMemo(() => {
    const now = JSON.stringify(circuit)
    return kept.some((k) => !gone.includes(k.id) && JSON.stringify(k.circuit) === now)
  }, [circuit, kept, gone])
  const full = kept.length - gone.length >= MOST_KEPT
  const keep = () => change([{ id: Date.now().toString(36), name: '', circuit }, ...kept])
  return (
    <ul className="gallery shelf">
      {circuit.parts.length > 0 && (
        <li>
          <button type="button" className="keep" disabled={same || full} onClick={keep}>
            <Still circuit={circuit} />
            <i>{same ? <Check /> : <Plus />}</i>
            <span>{same ? ui.kept : full ? ui.shelfFull : ui.keep}</span>
          </button>
        </li>
      )}
      {kept.map(({ id, name, circuit }, i) => gone.includes(id) ? (
        <li key={id} className="gone">
          <button type="button" onClick={() => change(kept, gone.filter((g) => g !== id))}><Undo /><span>{ui.bringBack}</span></button>
        </li>
      ) : (
        <li key={id}>
          <button type="button" aria-label={name || `${ui.mine} ${i + 1}`} onClick={() => onOpen(circuit)}><Still circuit={circuit} /></button>
          <input type="text" value={name} maxLength={24} placeholder={ui.name} aria-label={ui.name} onChange={(e) => change(kept.map((k) => (k.id === id ? { ...k, name: e.target.value } : k)))} />
          <button type="button" className="take-away" aria-label={ui.remove} title={ui.remove} onClick={() => change(kept, [...gone, id])}><Close /></button>
        </li>
      ))}
    </ul>
  )
}
