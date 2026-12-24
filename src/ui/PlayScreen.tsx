import { useEffect, useReducer, useRef, useState } from 'react'
import { historyReducer, startHistory } from '../circuit/edit'
import { EMPTY, PART_TYPES, type Circuit, type Part } from '../circuit/types'
import { ui, useText } from '../i18n'
import { wires } from '../levels/levels'
import { loadCircuit, saveCircuit } from '../storage'
import { Bench, type BenchHandle } from './Bench'
import { HistoryButtons, StatusChip } from './Extras'
import type { ScreenProps } from './LevelScreen'
import { TimeBar } from './TimeBar'
import { TopBar } from './TopBar'
import { Tray } from './Tray'
import { useHistoryKeys } from './useHistoryKeys'
import { useSim, type Pace } from './useSim'

const MAX_PARTS = 24

const FIRST: Circuit = {
  parts: [
    { id: 'b1', type: 'battery', x: -200, y: 0, rot: 90 },
    { id: 's1', type: 'switch', x: 0, y: -140, rot: 0, closed: true },
    { id: 'l1', type: 'lamp', x: 200, y: 0, rot: 90 },
  ] satisfies Part[],
  wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
}

/** The free bench. A circuit brought in from a level is an ordinary edit, so undo brings the old one back. */
export function PlayScreen({ view, onView, onLang, onInfo, incoming }: ScreenProps & { incoming: Circuit | null }) {
  const text = useText()
  const [history, dispatch] = useReducer(historyReducer, null, () => {
    const saved = startHistory(loadCircuit('play') ?? FIRST)
    return incoming ? historyReducer(saved, { type: 'edit', circuit: incoming }) : saved
  })
  const circuit = history.present
  const [pace, setPace] = useState<Pace>('normal')
  const { sim, rate, engine } = useSim(circuit, pace)
  const bench = useRef<BenchHandle>(null)
  useEffect(() => saveCircuit('play', circuit), [circuit])
  const undo = () => dispatch({ type: 'undo' })
  const redo = () => dispatch({ type: 'redo' })
  useHistoryKeys(undo, redo)
  const full = circuit.parts.length >= MAX_PARTS

  return (
    <main className={`screen play ${view}`}>
      <TopBar title={text(ui.play)} view={view} onView={onView} onLang={onLang} play />
      <section className="stage">
        <Bench
          ref={bench} circuit={circuit} sim={sim} view={view} onInfo={onInfo} timed={!!engine}
          onEdit={(c) => dispatch({ type: 'edit', circuit: c })} onOperate={(c) => dispatch({ type: 'operate', circuit: c })}
        />
        <StatusChip status={sim.status} rate={rate} />
        {engine && <TimeBar engine={engine} circuit={circuit} pace={pace} onPace={setPace} />}
        <HistoryButtons
          canUndo={history.past.length > 0} canRedo={history.future.length > 0} onUndo={undo} onRedo={redo} empties
          onReset={() => circuit.parts.length > 0 && dispatch({ type: 'edit', circuit: EMPTY })}
        />
      </section>
      <Tray
        items={PART_TYPES.map((type) => (full ? { type, left: 0 } : { type }))} view={view} onInfo={onInfo}
        onAdd={(t) => bench.current?.add(t)} onDrop={(t, x, y) => bench.current?.drop(t, x, y) ?? false}
      />
    </main>
  )
}
