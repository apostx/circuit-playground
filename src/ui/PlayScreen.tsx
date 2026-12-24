import { useEffect, useReducer, useRef, useState } from 'react'
import { BOARD_PARTS, MAX_BATTERIES } from '../circuit/board'
import { historyReducer, startHistory } from '../circuit/edit'
import { EMPTY, EMPTY_BOARD, PART_TYPES, type Circuit, type Part, type PartType } from '../circuit/types'
import { partText, ui, useText } from '../i18n'
import { board as onBoard, wires } from '../levels/levels'
import { loadCircuit, saveCircuit } from '../storage'
import type { BenchHandle } from './Bench'
import { HistoryButtons, StatusChip } from './Extras'
import { Holes, Table } from './Icons'
import type { ScreenProps } from './LevelScreen'
import { TimeBar } from './TimeBar'
import { TopBar } from './TopBar'
import { Tray } from './Tray'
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

const FIRST_ON_BOARD = onBoard(FIRST.parts, ['+1 -1', 'c4 c7', 'd7 d10'], '+4 a4', '-10 a10')

/** The free bench, a table or a breadboard. A circuit brought in from a level is an ordinary edit, so undo brings the old one back. */
export function PlayScreen({ view, onView, xray, onXray, onLang, onInfo, board, incoming }: ScreenProps & { board: boolean; incoming: Circuit | null }) {
  const text = useText()
  const place = board ? 'play-board' : 'play'
  const [history, dispatch] = useReducer(historyReducer, null, () => {
    const saved = startHistory(loadCircuit(place) ?? (board ? FIRST_ON_BOARD : FIRST))
    return incoming ? historyReducer(saved, { type: 'edit', circuit: incoming }) : saved
  })
  const circuit = history.present
  const [pace, setPace] = useState<Pace>('normal')
  const { sim, rate, engine } = useSim(circuit, pace)
  const bench = useRef<BenchHandle>(null)
  useEffect(() => saveCircuit(place, circuit), [place, circuit])
  const undo = () => dispatch({ type: 'undo' })
  const redo = () => dispatch({ type: 'redo' })
  useHistoryKeys(undo, redo)
  const full = circuit.parts.length >= (board ? MAX_ON_BOARD : MAX_PARTS)
  const batteries = circuit.parts.filter((p) => p.type === 'battery').length
  const none = (type: PartType) => full || (board && type === 'battery' && batteries >= MAX_BATTERIES)

  return (
    <main className={`screen play ${view}`}>
      <TopBar title={text(ui.play)} view={view} onView={onView} onLang={onLang} play {...(board && { xray, onXray })}>
        <nav className="view-toggle">
          <a href="#play" aria-current={!board} aria-label={text(ui.bench)} title={text(ui.bench)}><Table /></a>
          <a href="#play-board" aria-current={board} aria-label={text(partText.board.name)} title={text(partText.board.name)}><Holes /></a>
        </nav>
      </TopBar>
      <section className="stage">
        <Workbench
          ref={bench} circuit={circuit} sim={sim} view={view} xray={xray} onInfo={onInfo} timed={!!engine}
          onEdit={(c) => dispatch({ type: 'edit', circuit: c })} onOperate={(c) => dispatch({ type: 'operate', circuit: c })}
        />
        <StatusChip status={sim.status} rate={rate} />
        {engine && <TimeBar engine={engine} circuit={circuit} pace={pace} onPace={setPace} />}
        <HistoryButtons
          canUndo={history.past.length > 0} canRedo={history.future.length > 0} onUndo={undo} onRedo={redo} empties
          onReset={() => circuit.parts.length > 0 && dispatch({ type: 'edit', circuit: board ? EMPTY_BOARD : EMPTY })}
        />
      </section>
      <Tray
        items={(board ? BOARD_PARTS : PART_TYPES).map((type) => (none(type) ? { type, left: 0 } : { type }))} view={view} onInfo={onInfo}
        onAdd={(t) => bench.current?.add(t)} onDrop={(t, x, y) => bench.current?.drop(t, x, y) ?? false}
      />
    </main>
  )
}
