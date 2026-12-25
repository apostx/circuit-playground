import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { selfShorted } from '../circuit/board'
import { historyReducer, startHistory } from '../circuit/edit'
import { isTimed } from '../circuit/simulate'
import { PART_TYPES, type Circuit } from '../circuit/types'
import { reasonText, ui, type InfoTopic } from '../texts'
import { applyRow, evaluate, holdOf, naturalRoles, type Reason, type Verdict } from '../levels/evaluate'
import { chapterOf, hasStates, levels, stockLeft, type Level } from '../levels/levels'
import { loadCircuit, saveCircuit, saveIntroduced, wasIntroduced } from '../storage'
import { chapterColor } from '../theme'
import type { BenchHandle } from './Bench'
import { HistoryButtons, StatusChip } from './Extras'
import { GoalRows } from './GoalCard'
import { Play } from './Icons'
import { PlanCard } from './PlanCard'
import { TimeBar } from './TimeBar'
import { TopBar, type ViewProps } from './TopBar'
import { Tray } from './Tray'
import { useHistoryKeys } from './useHistoryKeys'
import { useSim, type Pace } from './useSim'
import { WinCard } from './WinCard'
import { Workbench } from './Workbench'

export interface ScreenProps extends Required<ViewProps> {
  onInfo: (topic: InfoTopic) => void
}

interface LevelProps extends ScreenProps {
  next: string | null
  allDone: boolean
  onDone: (id: string) => void
  onPlay: (c: Circuit) => void
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Numbers for equal parts, only when there is something to tell apart. */
function useBadges(circuit: Circuit, counts: { switch?: number; lamp?: number }): Record<string, number> {
  return useMemo(() => {
    const roles = naturalRoles(circuit)
    const badges: Record<string, number> = {}
    if ((counts.switch ?? 0) > 1) roles.switches.forEach((id, i) => (badges[id] = i + 1))
    if ((counts.lamp ?? 0) > 1) roles.lamps.forEach((id, i) => (badges[id] = i + 1))
    return badges
  }, [circuit, counts.switch, counts.lamp])
}

type Phase = 'idle' | 'testing' | 'failed' | 'won'

export function LevelScreen({ level, next, allDone, view, onView, xray, onXray, onInfo, onDone, onPlay }: LevelProps & { level: Level }) {
  const { rows, introduces } = level
  useEffect(() => {
    if (!introduces || wasIntroduced(introduces)) return
    saveIntroduced(introduces)
    onInfo(introduces)
    // Only when the level opens.
  }, [introduces])

  const [history, dispatch] = useReducer(historyReducer, null, () => startHistory(loadCircuit(level.id) ?? level.start))
  const circuit = history.present
  const report = useMemo(() => evaluate(circuit, rows), [circuit, rows])
  const badges = useBadges(circuit, level.stock)

  const [phase, setPhase] = useState<Phase>('idle')
  const [staged, setStaged] = useState<Circuit | null>(null)
  const [active, setActive] = useState<number | null>(null)
  const [marks, setMarks] = useState<(Verdict | null)[]>([])
  const [safe, setSafe] = useState<Verdict | null>(null)
  const [reason, setReason] = useState<Reason | null>(null)
  const [cardOpen, setCardOpen] = useState(false)
  const run = useRef(0)
  const solved = useRef(false)
  const bench = useRef<BenchHandle>(null)

  const shown = staged ?? circuit
  const [pace, setPace] = useState<Pace>('normal')
  const { sim, rate, engine, restart } = useSim(shown, phase === 'testing' ? 'normal' : pace)

  useEffect(() => saveCircuit(level.id, circuit), [level.id, circuit])
  useEffect(() => () => void run.current++, [])

  const stop = () => {
    run.current++
    setPhase('idle')
    setStaged(null)
    setActive(null)
    setMarks([])
    setSafe(null)
    setReason(null)
    setCardOpen(false)
  }

  /** The tester flips the switches itself, one goal at a time, on the learner's own circuit. */
  async function test() {
    stop()
    const id = ++run.current
    const alive = () => run.current === id
    setPhase('testing')
    const states = hasStates(rows)
    const timed = isTimed(circuit)
    // The test starts with empty capacitors, exactly like the evaluation it illustrates.
    restart()
    setPace('normal')
    for (let i = 0; i < rows.length; i++) {
      setActive(i)
      setStaged(applyRow(circuit, rows[i], report.roles))
      await wait(timed ? holdOf(rows[i]) * 1000 : states ? 750 : 350)
      if (!alive()) return
      setMarks((m) => [...m, report.rows[i].verdict])
      await wait(states ? 300 : 200)
      if (!alive()) return
    }
    setSafe(report.safe)
    setActive(null)
    if (report.passed) {
      solved.current = true
      setPhase('won')
      setCardOpen(true)
      onDone(level.id)
    } else {
      const failure = report.failure ?? { row: 0, reason: 'unknown' as const }
      setActive(failure.row)
      setReason(failure.reason)
      setPhase('failed')
      // Leave the circuit in the state that went wrong, so the reason stays visible.
      // The first goal went wrong with empty capacitors. By now they have filled up.
      if (timed && failure.row === 0) restart()
      setStaged(applyRow(circuit, rows[failure.row], report.roles))
    }
  }

  const edited = history.past.length > 0
  useEffect(() => {
    if (hasStates(rows) || !report.passed || !edited || solved.current || phase !== 'idle') return
    const timer = setTimeout(() => void test(), 450)
    return () => clearTimeout(timer)
  }, [circuit])

  // Whatever the learner touches continues from what they see on the bench.
  const edit = (c: Circuit) => {
    stop()
    dispatch({ type: 'edit', circuit: c })
  }
  const operate = (c: Circuit) => {
    stop()
    dispatch({ type: 'operate', circuit: c })
  }
  const undo = () => (stop(), dispatch({ type: 'undo' }))
  const redo = () => (stop(), dispatch({ type: 'redo' }))
  useHistoryKeys(undo, redo)

  const trayTypes = PART_TYPES.filter((t) => (level.stock[t] ?? 0) > level.start.parts.filter((p) => p.type === t).length || stockLeft(level, shown, t) > 0)
  const marked = reason === 'reversed' || reason === 'polarity' ? shown.parts.filter((p) => p.type === (reason === 'polarity' ? 'capacitor' : 'led')).map((p) => p.id)
    : reason === 'sameStrip' ? selfShorted(shown)
    : reason === 'bypass' ? shown.wires.filter((w) => Math.abs(sim.wires[w.id]?.current ?? 0) > 0.001).map((w) => w.id)
    : undefined
  // Safety joins the goals once the short-circuit level has shown what it means.
  const showSafe = levels.indexOf(level) >= 3 || safe === 'fail'
  const timedLevel = !!(level.stock.capacitor || level.stock.relay)
  // On phones the goals form two columns. The schematic takes two cells when there is room for it.
  const cells = rows.length + Number(showSafe) + 1
  const planCells = !level.plan ? 0 : cells <= 4 ? 2 : 1
  const roles = phase === 'idle' ? naturalRoles(circuit) : report.roles

  return (
    <main className={`screen ${view}`} style={chapterColor(chapterOf(level))}>
      <TopBar title={level.title} task={level.task} view={view} onView={onView} {...(level.start.board && { xray, onXray })} />
      <aside className="goal" aria-label={ui.goal}>
        {level.plan && <PlanCard plan={level.plan} tall={planCells === 2} />}
        <GoalRows rows={rows} roles={roles} view={view} numbers={badges} marks={marks} active={active} safe={showSafe ? { verdict: safe } : null} />
        <button type="button" className={`primary test${(cells + planCells) % 2 ? ' wide' : ''}${report.passed && phase === 'idle' ? ' ready' : ''}`} onClick={() => void test()} disabled={phase === 'testing'}>
          <Play /><span>{ui.test}</span>
        </button>
      </aside>
      <section className="stage">
        <Workbench
          ref={bench} circuit={shown} sim={sim} view={view} xray={xray} plan={level.plan} onEdit={edit} onOperate={operate} onInfo={onInfo} badges={badges} marked={marked} timed={timedLevel}
          gaps={reason === 'gap'} hint={!edited && phase === 'idle' && circuit.wires.length === level.start.wires.length ? level.hint : undefined}
        />
        <StatusChip status={sim.status} rate={rate} />
        {engine && <TimeBar engine={engine} circuit={shown} badges={badges} pace={pace} onPace={setPace} />}
        {reason && <p className="reason" role="status">{reasonText[reason]}</p>}
        <HistoryButtons
          canUndo={history.past.length > 0} canRedo={history.future.length > 0} onUndo={undo} onRedo={redo}
          onReset={() => edit(level.start)}
        />
        {cardOpen && (
          <WinCard learned={level.learned} next={next} onPlay={() => onPlay(circuit)} onClose={() => setCardOpen(false)} heading={allDone && !next ? ui.allDone : undefined} />
        )}
      </section>
      <Tray
        items={trayTypes.map((type) => ({ type, left: stockLeft(level, shown, type) }))} view={view} onInfo={onInfo}
        nudge={level.hint?.kind === 'tray' && !edited} onAdd={(t) => bench.current?.add(t)} onDrop={(t, x, y) => bench.current?.drop(t, x, y) ?? false}
      />
    </main>
  )
}
