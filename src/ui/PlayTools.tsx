import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Engine } from '../circuit/engine'
import { isTimed, simulate, type Sim } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'
import { examples } from '../levels/examples'
import type { View } from '../parts/art'
import { SHARED, toCode } from '../share'
import { ui } from '../texts'
import { CopyLink } from './CopyLink'
import { Dialog } from './Dialog'
import { Album, Camera, Share } from './Icons'
import { save, toPicture } from './picture'
import { Snapshot } from './Snapshot'
import { usePopup } from './usePopup'

/** Long enough for blinking lights to have started. */
const LATER = 1.2

/** A circuit at work, standing still. */
function moment(circuit: Circuit): Sim {
  if (!isTimed(circuit)) return simulate(circuit)
  const engine = new Engine(circuit)
  engine.run(LATER)
  return engine.sim
}

export function Gallery({ onOpen }: { onOpen: (c: Circuit) => void }) {
  const shown = useMemo(() => examples.map((e) => ({ ...e, sim: { ...moment(e.circuit), wires: {} } })), [])
  return (
    <ul className="gallery">
      {shown.map(({ title, circuit, sim }) => (
        <li key={title}>
          <button type="button" onClick={() => onOpen(circuit)}>
            <Snapshot circuit={circuit} sim={sim} view="picture" />
            <span>{title}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Ready circuits to take apart. */
function Examples({ onOpen }: { onOpen: (c: Circuit) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="round" aria-label={ui.examples} title={ui.examples} onClick={() => setOpen(true)}><Album /></button>
      {open && (
        <Dialog className="examples" title={ui.examples} onClose={() => setOpen(false)}>
          <Gallery
            onOpen={(c) => {
              setOpen(false)
              onOpen(c)
            }}
          />
        </Dialog>
      )}
    </>
  )
}

interface ShowProps {
  circuit: Circuit
  sim: Sim
  view: View
  xray: boolean
}

export function ShareList({ circuit, onPicture }: { circuit: Circuit; onPicture: () => void }) {
  const [link, setLink] = useState('')
  // Ready before the press, because browsers let a page copy only right after one.
  useEffect(() => {
    let current = true
    void toCode(circuit).then((code) => current && setLink(`${location.origin}${location.pathname}#${SHARED}${code}`))
    return () => {
      current = false
    }
  }, [circuit])
  return (
    <div className="popup share-list" role="group" aria-label={ui.share}>
      <CopyLink link={link} />
      <button type="button" onClick={onPicture}><Camera /><span>{ui.savePicture}</span></button>
    </div>
  )
}

function ShareMenu(shown: ShowProps) {
  const { open, setOpen, box, button } = usePopup()
  /** What the picture shows, from the press until the file is ready. */
  const [shot, setShot] = useState<ShowProps | null>(null)
  const studio = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!shot) return
    void toPicture(studio.current!.querySelector('svg')!).then((blob) => save(blob, 'circuit.png')).finally(() => setShot(null))
  }, [shot])
  return (
    <div className="sharing" ref={box}>
      <button ref={button} type="button" className="round" aria-label={ui.share} title={ui.share} aria-expanded={open} onClick={() => setOpen(!open)}><Share /></button>
      {open && <ShareList circuit={shown.circuit} onPicture={() => setShot(shown)} />}
      {shot && <div className="studio" ref={studio}><Snapshot {...shot} caption="Circuit Playground" /></div>}
    </div>
  )
}

/** What free play offers besides building. */
export const PlayTools = ({ onOpen, ...shown }: ShowProps & { onOpen: (c: Circuit) => void }) => (
  <div className="extras">
    <Examples onOpen={onOpen} />
    {shown.circuit.parts.length > 0 && <ShareMenu {...shown} />}
  </div>
)
