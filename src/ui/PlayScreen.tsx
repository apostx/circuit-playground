import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { noRoom } from '../circuit/board'
import { historyReducer, startHistory } from '../circuit/edit'
import { addToPcb, type Side } from '../circuit/pcb'
import { tidy } from '../circuit/tidy'
import { BOARD_PARTS, EMPTY, EMPTY_BOARD, EMPTY_PCB, PART_TYPES, type Circuit, type Part, type PartType } from '../circuit/types'
import { type Place } from '../routes'
import { partText, ui } from '../texts'
import { board as onBoard, pcb as onPcb, wires } from '../levels/levels'
import { loadCircuit, saveCircuit } from '../circuits'
import type { BenchHandle } from './Bench'
import { useDeviceLean } from './deviceLean'
import { HistoryButtons, StatusChip } from './Extras'
import { Copper, Holes, Table, Tidy } from './Icons'
import type { ScreenProps } from './LevelScreen'
import { PlayTools } from './PlayTools'
import { announce } from './notice'
import { answer, isAudible, play, useSound } from './sound'
import { Free } from './stage'
import { TimeBar } from './TimeBar'
import { TopBar } from './TopBar'
import { Tray } from './Tray'
import { VoltSwitch, VoltView, useVoltsOn } from './volts'
import { useHistoryKeys } from './useHistoryKeys'
import { useSim, type Pace } from './useSim'
import { Workbench } from './Workbench'

const MAX_PARTS = 24
const MAX_ON_BOARD = 14

const FIRST: Circuit = {
  parts: [
    { id: 'b1', type: 'battery', x: -200, y: 0, rot: 90 },
    { id: 's1', type: 'switch', x: 0, y: -140, rot: 0, closed: true },
    { id: 'l1', type: 'lamp', x: 200, y: 0, rot: 90 },
  ] satisfies Part[],
  wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
}

/** The three free benches by their route: what they start with, and what is left after clearing them. */
export const PLACES: Record<Place, { name: string; icon: ReactNode; first: Circuit; empty: Circuit }> = {
  play: { name: ui.bench, icon: <Table />, first: FIRST, empty: EMPTY },
  'play-board': { name: partText.board.name, icon: <Holes />, first: onBoard(FIRST.parts, ['+1 -1', 'c4 c7', 'd7 d10'], '+4 a4', '-10 a10'), empty: EMPTY_BOARD },
  'play-pcb': {
    name: partText.pcb.name, icon: <Copper />, empty: EMPTY_PCB,
    first: onPcb([13, 11, 2], FIRST.parts, ['4 0', '2 3 90', '6 7'], '4,0 4,1 2,1 2,3', '2,7 2,9 6,9 6,7', '8,0 10,0 10,7'),
  },
}
export const placeFor = (c: Circuit): Place => (c.pcb ? 'play-pcb' : c.board ? 'play-board' : 'play')

/** There is always a second side to use in free play. */
const free = (c: Circuit): Circuit => (c.pcb ? { ...c, pcb: { ...c.pcb, sides: 2 } } : c)

/** The free bench: a table, a breadboard or a circuit board. A circuit brought in from a level is an ordinary edit, so undo brings the old one back. */
export function PlayScreen({ view, onView, xray, onXray, onInfo, place, incoming, onPlay }: ScreenProps & { place: Place; incoming: Circuit | null; onPlay: (c: Circuit) => void }) {
  const { first, empty } = PLACES[place]
  const { board, pcb } = empty
  const [history, dispatch] = useReducer(historyReducer, null, () => {
    const saved = startHistory(loadCircuit(place) ?? first)
    return incoming ? historyReducer(saved, { type: 'edit', circuit: free(incoming) }) : saved
  })
  const circuit = history.present
  const [pace, setPace] = useState<Pace>('normal')
  const [side, setSide] = useState<Side>(0)
  const { sim, rate, engine } = useSim(circuit, pace)
  useSound(circuit, sim, pace === 'paused')
  const bench = useRef<BenchHandle>(null)
  const volts = useVoltsOn()
  useEffect(() => saveCircuit(place, circuit), [place, circuit])
  const edit = (c: Circuit) => {
    answer(circuit, c)
    dispatch({ type: 'edit', circuit: c })
  }
  const order = () => {
    bench.current?.rest()
    const next = tidy(circuit)
    if (next === circuit) return announce(ui.isTidy)
    play('place')
    dispatch({ type: 'edit', circuit: next })
  }
  const undo = () => dispatch({ type: 'undo' })
  const redo = () => dispatch({ type: 'redo' })
  useHistoryKeys(undo, redo)
  useDeviceLean(circuit, (c) => dispatch({ type: 'operate', circuit: c }))
  const full = circuit.parts.length >= (board ? MAX_ON_BOARD : MAX_PARTS)
  // A circuit board is full when there is no free place for a part.
  const none = (type: PartType) => full || (pcb ? addToPcb(circuit, type) === circuit : board && noRoom(circuit, type))

  return (
    <Free value>
    <main className={`screen play ${view}`}>
      <TopBar title={ui.play} view={view} onView={onView} play {...(board && { xray, onXray })} {...(pcb && { side, onSide: setSide })}>
        <nav className="switcher">
          {Object.entries(PLACES).map(([route, { name, icon }]) => (
            <a key={route} href={`#${route}`} aria-current={route === place} aria-label={name} title={name}>{icon}</a>
          ))}
        </nav>
      </TopBar>
      <section className="stage">
        <VoltView value={volts}>
        <Workbench
          ref={bench} circuit={circuit} sim={sim} view={view} xray={xray} side={side} onInfo={onInfo} timed={!!engine}
          onEdit={edit} onOperate={(c) => dispatch({ type: 'operate', circuit: c })}
        />
        </VoltView>
        <VoltSwitch sim={sim} onInfo={onInfo} />
        {!board && !pcb && circuit.parts.length > 2 && <button type="button" className="round tidy" aria-label={ui.tidy} title={ui.tidy} onClick={order}><Tidy /></button>}
        <StatusChip status={sim.status} rate={rate} />
        {engine && <TimeBar engine={engine} circuit={circuit} pace={pace} onPace={setPace} />}
        <HistoryButtons
          canUndo={history.past.length > 0} canRedo={history.future.length > 0} onUndo={undo} onRedo={redo} empties audible={isAudible(circuit)}
          onReset={() => circuit.parts.length > 0 && edit(empty)}
        />
      </section>
      <PlayTools
        circuit={circuit} sim={sim} view={view} xray={xray}
        onOpen={(c) => {
          bench.current?.rest()
          if (placeFor(c) === place) dispatch({ type: 'edit', circuit: free(c) })
          else onPlay(c)
        }}
      />
      <Tray
        items={(board ? BOARD_PARTS : PART_TYPES).map((type) => (none(type) ? { type, left: 0 } : { type }))} view={view} onInfo={onInfo}
        onAdd={(t) => bench.current?.add(t)} onDrop={(t, x, y) => bench.current?.drop(t, x, y) ?? false}
      />
    </main>
    </Free>
  )
}
