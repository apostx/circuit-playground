import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Sim } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'
import { obstacleFor, type Kind, type Obstacle } from '../levels/maker'
import type { View } from '../parts/art'
import { OWN, SHARED } from '../routes'
import { toCode } from '../share'
import type { Level } from '../levels/levels'
import { taskOf } from '../levels/task'
import { obstacleText, partText, taskText, ui } from '../texts'
import { CopyLink } from './CopyLink'
import { Dialog } from './Dialog'
import { Album, Camera, Puzzle, Share, ToCopper } from './Icons'
import { MiniTopic } from './Mini'
import { announce } from './notice'
import { save, toPicture } from './picture'
import { PrintButton } from './PrintSheet'
import { Gallery, Shelf } from './Shelf'
import { TaskCard } from './Task'
import { Snapshot } from './Snapshot'
import { usePopup } from './usePopup'

/** Everything there is to put on the bench: what somebody has kept, and ready circuits to take apart. */
function Circuits({ circuit, onOpen }: { circuit: Circuit; onOpen: (c: Circuit) => void }) {
  const [open, setOpen] = useState(false)
  const take = (c: Circuit) => {
    setOpen(false)
    onOpen(c)
  }
  return (
    <>
      <button type="button" className="round" aria-label={ui.circuits} title={ui.circuits} onClick={() => setOpen(true)}><Album /></button>
      {open && (
        <Dialog className="examples" title={ui.mine} onClose={() => setOpen(false)}>
          <Shelf circuit={circuit} onOpen={take} />
          <h2>{ui.examples}</h2>
          <Gallery onOpen={take} />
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

export function ShareList({ circuit, onPicture, onTask }: { circuit: Circuit; onPicture: () => void; onTask: () => void }) {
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
      <button type="button" onClick={onTask}><Puzzle /><span>{ui.makeTask}</span></button>
      {(circuit.pcb || circuit.board) && <PrintButton circuit={circuit}><span>{ui.print}</span></PrintButton>}
    </div>
  )
}

function ShareMenu(shown: ShowProps) {
  const { open, setOpen, box, button } = usePopup()
  /** What the picture shows, from the press until the file is ready. */
  const [shot, setShot] = useState<ShowProps | null>(null)
  const [task, setTask] = useState<Level | null>(null)
  const make = () => {
    const found = taskOf(shown.circuit)
    setOpen(false)
    if ('level' in found) setTask(found.level)
    else announce(taskText[found.obstacle])
  }
  const studio = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!shot) return
    void toPicture(studio.current!.querySelector('svg')!).then((blob) => save(blob, 'circuit.png')).finally(() => setShot(null))
  }, [shot])
  return (
    <div className="sharing" ref={box}>
      <button ref={button} type="button" className="round" aria-label={ui.share} title={ui.share} aria-expanded={open} onClick={() => setOpen(!open)}><Share /></button>
      {open && <ShareList circuit={shown.circuit} onPicture={() => setShot(shown)} onTask={make} />}
      {task && <TaskCard circuit={shown.circuit} level={task} onClose={() => setTask(null)} />}
      {shot && <div className="studio" ref={studio}><Snapshot {...shot} caption="Circuit Playground" /></div>}
    </div>
  )
}

/** Turns the circuit on the free bench into a task: to build the same on a board. From a breadboard, only one way leads on. */
export function MakeButton({ circuit, sim }: { circuit: Circuit; sim: Sim }) {
  const { open, setOpen, box, button } = usePopup()
  const [problem, setProblem] = useState<{ what: Obstacle; circuit: Circuit } | null>(null)
  const make = (kind: Kind) => {
    const what = obstacleFor(circuit, sim, kind)
    setOpen(false)
    setProblem(what && { what, circuit })
    if (!what) void toCode(circuit).then((code) => (location.hash = OWN[kind] + code))
  }
  const name = circuit.board ? ui.makeBoard : ui.makeReal
  return (
    <div className="sharing" ref={box}>
      <button ref={button} type="button" className="round" aria-label={name} title={name} aria-expanded={circuit.board ? undefined : open} onClick={() => (circuit.board ? make('pcb') : setOpen(!open))}><ToCopper /></button>
      {open && (
        <div className="popup share-list" role="group" aria-label={name}>
          <button type="button" onClick={() => make('plug')}><MiniTopic topic="board" view="picture" /><span>{partText.board.name}</span></button>
          <button type="button" onClick={() => make('pcb')}><MiniTopic topic="pcb" view="picture" /><span>{partText.pcb.name}</span></button>
        </div>
      )}
      {/* It goes away with the next change. */}
      {problem?.circuit === circuit && !open && <p className="obstacle" role="status">{obstacleText[problem.what]}</p>}
    </div>
  )
}

/** What free play offers besides building. */
export const PlayTools = ({ onOpen, ...shown }: ShowProps & { onOpen: (c: Circuit) => void }) => (
  <div className="extras">
    <Circuits circuit={shown.circuit} onOpen={onOpen} />
    {shown.circuit.parts.length > 0 && !shown.circuit.pcb && <MakeButton circuit={shown.circuit} sim={shown.sim} />}
    {shown.circuit.parts.length > 0 && <ShareMenu {...shown} />}
  </div>
)
