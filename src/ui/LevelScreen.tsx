import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { selfShorted } from '../circuit/board'
import { historyReducer, startHistory } from '../circuit/edit'
import { isTimed } from '../circuit/simulate'
import { PART_TYPES, type Circuit } from '../circuit/types'
import { lightText, reasonText, ui, useText, type InfoTopic } from '../i18n'
import { applyRow, evaluate, holdOf, naturalRoles, type Light, type Reason, type Verdict } from '../levels/evaluate'
import { afterEvent, GUESSES, hasStates, levels, outcome, stockLeft, type BuildLevel, type Level, type PredictLevel } from '../levels/levels'
import { loadCircuit, saveCircuit, saveIntroduced, wasIntroduced } from '../storage'
import { Bench, type BenchHandle } from './Bench'
import { HistoryButtons, StatusChip } from './Extras'
import { GoalRows, Mark } from './GoalCard'
import { Next, Play, Question, Rotate, Scissors, Tap } from './Icons'
import { Mini, MiniStrip } from './Mini'
import { PlanCard } from './PlanCard'
import { TimeBar } from './TimeBar'
import { TopBar, type ViewProps } from './TopBar'
import { Tray } from './Tray'
import { useHistoryKeys } from './useHistoryKeys'
import { useSim, type Pace } from './useSim'
import { WinCard } from './WinCard'
import { Workbench } from './Workbench'

export interface ScreenProps extends Required<ViewProps> {
  onLang: () => void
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

export function LevelScreen({ level, ...props }: LevelProps & { level: Level }) {
  const { introduces } = level
  const { onInfo } = props
  useEffect(() => {
    if (!introduces || wasIntroduced(introduces)) return
    saveIntroduced(introduces)
    onInfo(introduces)
    // Only when the level opens.
  }, [introduces])
  return level.kind === 'build' ? <BuildScreen level={level} {...props} /> : <PredictScreen level={level} {...props} />
}

type Phase = 'idle' | 'testing' | 'failed' | 'won'

function BuildScreen({ level, next, allDone, view, onView, xray, onXray, onLang, onInfo, onDone, onPlay }: LevelProps & { level: BuildLevel }) {
  const text = useText()
  const { rows } = level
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
    <main className={`screen ${view}`}>
      <TopBar title={text(level.title)} task={text(level.task)} view={view} onView={onView} onLang={onLang} {...(level.start.board && { xray, onXray })} />
      <aside className="goal" aria-label={text(ui.goal)}>
        {level.plan && <PlanCard plan={level.plan} tall={planCells === 2} />}
        <GoalRows rows={rows} roles={roles} view={view} numbers={badges} marks={marks} active={active} safe={showSafe ? { verdict: safe } : null} />
        <button type="button" className={`primary test${(cells + planCells) % 2 ? ' wide' : ''}${report.passed && phase === 'idle' ? ' ready' : ''}`} onClick={() => void test()} disabled={phase === 'testing'}>
          <Play />{text(ui.test)}
        </button>
      </aside>
      <section className="stage">
        <Workbench
          ref={bench} circuit={shown} sim={sim} view={view} xray={xray} plan={level.plan} onEdit={edit} onOperate={operate} onInfo={onInfo} badges={badges} marked={marked} timed={timedLevel}
          gaps={reason === 'gap'} hint={!edited && phase === 'idle' && circuit.wires.length === level.start.wires.length ? level.hint : undefined}
        />
        <StatusChip status={sim.status} rate={rate} />
        {engine && <TimeBar engine={engine} circuit={shown} badges={badges} pace={pace} onPace={setPace} />}
        {reason && <p className="reason" role="status">{text(reasonText[reason])}</p>}
        <HistoryButtons
          canUndo={history.past.length > 0} canRedo={history.future.length > 0} onUndo={undo} onRedo={redo}
          onReset={() => edit(level.start)}
        />
        {cardOpen && (
          <WinCard learned={text(level.learned)} next={next} onPlay={() => onPlay(circuit)} onClose={() => setCardOpen(false)} heading={allDone && !next ? text(ui.allDone) : undefined} />
        )}
      </section>
      <Tray
        items={trayTypes.map((type) => ({ type, left: stockLeft(level, shown, type) }))} view={view} onInfo={onInfo}
        nudge={level.hint?.kind === 'tray' && !edited} onAdd={(t) => bench.current?.add(t)} onDrop={(t, x, y) => bench.current?.drop(t, x, y) ?? false}
      />
    </main>
  )
}

function PredictScreen({ level, next, view, onView, onLang, onInfo, onDone, onPlay }: LevelProps & { level: PredictLevel }) {
  const text = useText()
  const [guess, setGuess] = useState<Light | null>(null)
  const [phase, setPhase] = useState<'ask' | 'watch' | 'shown'>('ask')
  const [cardOpen, setCardOpen] = useState(true)
  const { event, start } = level
  const after = useMemo(() => afterEvent(level), [level])
  const timed = isTimed(start)
  const circuit = phase === 'ask' ? start : after
  const [pace, setPace] = useState<Pace>('normal')
  const { sim, engine, restart } = useSim(circuit, pace)
  const answer = useMemo(() => outcome(level), [level])
  const badges = useBadges(start, { lamp: start.parts.filter((p) => p.type === 'lamp').length })
  const target = event.kind === 'cut' ? event.wire : event.kind === 'close' ? event.switch : event.lamp
  const EventIcon = event.kind === 'cut' ? Scissors : event.kind === 'close' ? Tap : Rotate

  useEffect(() => {
    if (phase !== 'watch') return
    const timer = setTimeout(() => {
      setPhase('shown')
      setCardOpen(true)
      onDone(level.id)
    }, timed ? 2200 : 1300)
    return () => clearTimeout(timer)
  }, [phase])

  return (
    <main className={`screen ${view}`}>
      <TopBar title={text(level.title)} task={text(level.task)} view={view} onView={onView} onLang={onLang} />
      <aside className="goal" aria-label={text(ui.goal)}>
        <ul className="goal-rows">
          <li>
            <span className="inputs"><span className="event-icon">{event.kind === 'close' ? <Mini tight type="switch" view={view} closed /> : <EventIcon />}</span></span>
            <span className="arrow"><Next /></span>
            <span className="outputs what"><Mini tight type="lamp" view={view} badge={badges[level.watch]} /><Question /></span>
          </li>
        </ul>
        <div className="guesses" role="group">
          {(level.guesses ?? GUESSES).map((g) => (
            <button
              key={g} type="button" disabled={phase !== 'ask'} aria-pressed={guess === g} aria-label={text(lightText[g])}
              onClick={() => {
                setGuess(g)
                setPace('normal')
                setPhase('watch')
              }}
            >
              <Mini tight type="lamp" view={view} light={g} />
              <span>{text(lightText[g])}<MiniStrip light={g} /></span>
              {phase === 'shown' && (g === answer ? <Mark verdict="pass" /> : g === guess ? <Mark verdict="fail" /> : null)}
            </button>
          ))}
        </div>
      </aside>
      <section className="stage">
        <Bench circuit={circuit} sim={sim} view={view} locked onInfo={onInfo} badges={badges} timed={timed} event={phase === 'ask' ? { target, kind: event.kind } : undefined} marked={phase === 'ask' ? [target] : undefined} />
        <StatusChip status={sim.status} />
        {engine && <TimeBar engine={engine} circuit={circuit} pace={pace} onPace={setPace} />}
        {phase === 'shown' && cardOpen && (
          <WinCard
            heading={text(guess === answer ? ui.yes : ui.surprise)} learned={text(level.learned)} next={next}
            onPlay={() => onPlay(circuit)} onClose={() => setCardOpen(false)}
            onAgain={() => {
              setGuess(null)
              restart()
              setPhase('ask')
            }}
          />
        )}
      </section>
    </main>
  )
}
