import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { selfShorted } from '../circuit/board'
import { historyReducer, spare, startHistory } from '../circuit/edit'
import { checkPcb, runsOf, type Side } from '../circuit/pcb'
import { isTimed, simulate, UNSAFE } from '../circuit/simulate'
import { PART_TYPES, type Circuit, type PartType } from '../circuit/types'
import { compareWith } from '../levels/steps'
import { reducedMotion } from '../parts/ticker'
import { reasonText, ui, type InfoTopic } from '../texts'
import { applyRow, evaluate, holdOf, naturalRoles, openParts, type Reason, type Verdict } from '../levels/evaluate'
import { STAR } from '../routes'
import { chapterOf, chapters, hasStates, levels, stockLeft, tintsOf, type Level } from '../levels/levels'
import { isNew, loadDone, saveIntroduced, wasIntroduced } from '../storage'
import { loadCircuit, saveCircuit } from '../circuits'
import { chapterColor } from '../theme'
import { advise, type Advice } from './advice'
import { AdviceText } from './AdviceText'
import type { BenchHandle } from './Bench'
import { boardRegion } from './BoardBench'
import { Confetti } from './Confetti'
import { useDeviceLean } from './deviceLean'
import { HistoryButtons, StatusChip } from './Extras'
import { GoalRows } from './GoalCard'
import { Play, Point, Send } from './Icons'
import { regionOf } from './PcbView'
import { OtherWay } from './OtherWay'
import { PlanCard } from './PlanCard'
import { answer, isAudible, play, useSound, wake } from './sound'
import { Hinted, roomFor } from './stage'
import { TimeBar } from './TimeBar'
import { TopBar, type ViewProps } from './TopBar'
import { Tray } from './Tray'
import { VoltSwitch, VoltView, useVoltsOn } from './volts'
import { useHistoryKeys } from './useHistoryKeys'
import { useSim, type Pace } from './useSim'
import { WinCard } from './WinCard'
import { Workbench } from './Workbench'

export interface ScreenProps extends Required<Omit<ViewProps, 'side' | 'onSide'>> {
  onInfo: (topic: InfoTopic) => void
}

interface LevelProps extends ScreenProps {
  next: string | null
  allDone: boolean
  /** This is the last unsolved level of its chapter. */
  isLast: boolean
  onDone: (id: string, circuit: Circuit) => void
  onPlay: (c: Circuit) => void
  /** In the workshop: the level that was broken, how many repairs there will be with this one, and the way to what comes next. */
  repair?: { origin: Level; count: number; onNext: () => void; next?: string }
  /** Here the circuit works, and somebody breaks it for a friend. */
  breaking?: { origin: Level; onSend: (c: Circuit) => void }
  /** For the second problem of a level: the level itself. */
  star?: { origin: Level; next: string | null }
  /** Whether the star of this level is won. Without a value, there is none. */
  starred?: boolean
  /** A board for somebody's own circuit. */
  own?: boolean
  /** A friend has made this problem. */
  friend?: boolean
  /** Takes the place of the way to free play. */
  last?: ReactNode
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Numbers for equal parts, only when there is something to tell apart. */
function useBadges(circuit: Circuit, counts: { switch?: number; button?: number; potentiometer?: number; sensor?: number; lamp?: number }): Record<string, number> {
  return useMemo(() => {
    const roles = naturalRoles(circuit)
    const badges: Record<string, number> = {}
    if ((counts.switch ?? 0) > 1) roles.switches.forEach((id, i) => (badges[id] = i + 1))
    if ((counts.button ?? 0) > 1) roles.buttons.forEach((id, i) => (badges[id] = i + 1))
    if ((counts.potentiometer ?? 0) > 1) roles.knobs.forEach((id, i) => (badges[id] = i + 1))
    if ((counts.sensor ?? 0) > 1) roles.sensors.forEach((id, i) => (badges[id] = i + 1))
    if ((counts.lamp ?? 0) > 1) roles.lamps.forEach((id, i) => (badges[id] = i + 1))
    return badges
  }, [circuit, counts.switch, counts.button, counts.potentiometer, counts.sensor, counts.lamp])
}

/** Reasons that point at the multimeter. */
const AT_METER: Reason[] = ['wrongMode', 'swapped', 'readsLow', 'readsHigh', 'curveLow', 'curveHigh', 'noZigzag', 'zigzagFast', 'zigzagSlow', 'around', 'live']

/** Reasons that point at the motor. */
const AT_MOTOR: Reason[] = ['turning', 'wrongWay', 'tooSlow']

/** Reasons that point at the speaker. */
const AT_SPEAKER: Reason[] = ['mustRest', 'onlyClicks', 'steady', 'toneStops', 'tooLow', 'tooHigh', 'oneTone', 'sirenSlow', 'sirenFast']

/** Reasons that point at the buzzer. */
const AT_BUZZER: Reason[] = ['backwards', 'noisy', 'tooSoon', 'tooQuiet', 'tooLoud', 'noPulse', 'pulseFast', 'pulseSlow']

/** The chapter that lends its color to somebody's own boards. */
const BOARDS = { pcb: chapters.findIndex((c) => c.badge === 'pcb'), plug: chapters.findIndex((c) => c.badge === 'board') }

/** In the first levels the hand comes back by itself: after a test that fails, and when nothing has happened for a while. */
const GUIDED = 5
const IDLE_SECONDS = 8
/** After this many tests that fail in a row, the button for hints waves. */
const ENOUGH = 2

/** From the chapter about voltage on, wires can show theirs. */
const VOLTAGE = chapters.findIndex((c) => c.badge === 'V')

type Phase = 'idle' | 'testing' | 'failed' | 'won'

export function LevelScreen({ level, next, allDone, isLast, view, onView, xray, onXray, onInfo, onDone, onPlay, repair, breaking, star, starred, own, friend, last }: LevelProps & { level: Level }) {
  const { rows, introduces } = level
  const origin = (repair ?? breaking ?? star)?.origin ?? level
  const chapter = own ? BOARDS[level.start.pcb ? 'pcb' : 'plug'] : friend ? 0 : chapterOf(origin)
  const kept = useMemo(() => [...level.start.parts.filter((p) => p.unmarked || p.tint), ...(level.tray ?? [])], [level])
  /** Heat is only worth a line of its own where something gets hot. */
  const hot = useMemo(() => UNSAFE.includes(simulate(level.start).status), [level])
  useEffect(() => {
    if (!introduces || wasIntroduced(introduces)) return
    saveIntroduced(introduces)
    onInfo(introduces)
    // Only when the level opens.
  }, [introduces])

  const [history, dispatch] = useReducer(historyReducer, null, () => startHistory(loadCircuit(level.id) ?? level.start))
  const circuit = history.present
  const report = useMemo(() => evaluate(circuit, rows, level.plan, level.most), [circuit, level])
  const badges = useBadges(circuit, level.stock)

  const [phase, setPhase] = useState<Phase>('idle')
  const [staged, setStaged] = useState<Circuit | null>(null)
  const [active, setActive] = useState<number | null>(null)
  const [marks, setMarks] = useState<(Verdict | null)[]>([])
  const [safe, setSafe] = useState<Verdict | null>(null)
  const [reason, setReason] = useState<Reason | null>(null)
  const [cardOpen, setCardOpen] = useState(false)
  const [won, setWon] = useState(false)
  /** As it was when the level opened, so nothing appears or disappears while somebody is at it. */
  const [{ plain, guided }] = useState(() => {
    const [done, at] = [loadDone(), levels.indexOf(origin)]
    const alone = !repair && !breaking && !star && !own && !friend
    return { plain: alone && at < 4 && isNew(done), guided: alone && at < GUIDED && !done.includes(level.id) }
  })
  const [fails, setFails] = useState(0)
  const [advice, setAdvice] = useState<Advice | null>(null)
  const [side, setSide] = useState<Side>(0)
  const [net, setNet] = useState<number | null>(null)
  const run = useRef(0)
  const solved = useRef(false)
  const bench = useRef<BenchHandle>(null)
  // Where somebody should measure, colors would give the answer away.
  const colors = (friend || chapter >= VOLTAGE) && !level.stock.meter
  const volts = useVoltsOn() && colors

  const shown = staged ?? circuit
  const [pace, setPace] = useState<Pace>('normal')
  const { sim, rate, engine, restart } = useSim(shown, phase === 'testing' ? 'normal' : pace)
  useSound(shown, sim, pace === 'paused')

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
    setAdvice(null)
    const id = ++run.current
    const alive = () => run.current === id
    setPhase('testing')
    // The lamps are on the top side.
    setSide(0)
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
    // On a breadboard it takes longer to find out what is wrong, so that waits until somebody asks.
    const off = report.layout && circuit.board && !report.passed ? compareWith(circuit, level.plan!) : null
    if (report.layout) {
      setMarks((m) => [...m, ...(off ? [off.missing || off.loose || off.facing ? 'fail' : 'pass', off.joined ? 'fail' : 'pass'] as const : [report.layout!.connected, report.layout!.apart])])
      await wait(300)
      if (!alive()) return
    }
    setSafe(report.safe)
    setActive(null)
    if (report.passed) {
      solved.current = true
      setPhase('won')
      setFails(0)
      setCardOpen(true)
      setWon(isLast)
      play(isLast ? 'badge' : 'win')
      onDone(level.id, circuit)
    } else {
      const failure = off ? { row: Number(off.joined), reason: off.joined ? 'joined' as const : off.missing ? 'missing' as const : off.loose ? 'loose' as const : 'facing' as const } : report.failure ?? { row: 0, reason: 'unknown' as const }
      setActive(failure.row)
      setReason(failure.reason)
      setPhase('failed')
      setFails((n) => n + 1)
      play('fail')
      // Leave the circuit in the state that went wrong, so the reason stays visible.
      // The first goal went wrong with empty capacitors. By now they have filled up.
      if (timed && failure.row === 0) restart()
      if (rows.length > 0) setStaged(applyRow(circuit, rows[Math.min(failure.row, rows.length - 1)], report.roles))
      // Show the side with the wrong line on it.
      if (failure.reason === 'touching') setSide(runsOf(circuit).find((r) => r.id === checkPcb(circuit, level.plan!).bridges[0])!.side)
    }
  }

  /** Shows the hand again, without taking the reason or the rings away. */
  const guide = () => {
    // A part that is still selected would hide the hand.
    bench.current?.rest()
    setAdvice(advise(origin, circuit, report))
  }
  useEffect(() => {
    if (!(guided || (level.shows && phase === 'failed')) || report.passed || phase === 'testing' || phase === 'won') return
    let timer = setTimeout(guide, phase === 'failed' ? 1200 : 1000 * IDLE_SECONDS)
    // Whoever is busy needs no help.
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(guide, 1000 * IDLE_SECONDS)
    }
    for (const type of ['pointerdown', 'pointerup', 'keydown'] as const) addEventListener(type, later, true)
    return () => {
      clearTimeout(timer)
      for (const type of ['pointerdown', 'pointerup', 'keydown'] as const) removeEventListener(type, later, true)
    }
  }, [guided, circuit, phase, report])

  const edited = history.past.length > 0
  useEffect(() => {
    if (breaking || hasStates(rows) || !report.passed || !edited || solved.current || phase !== 'idle') return
    const timer = setTimeout(() => void test(), 450)
    return () => clearTimeout(timer)
  }, [circuit])

  // Whatever the learner touches continues from what they see on the bench.
  const edit = (c: Circuit) => {
    answer(circuit, c)
    stop()
    setAdvice(null)
    dispatch({ type: 'edit', circuit: c })
  }
  const operate = (c: Circuit) => {
    stop()
    dispatch({ type: 'operate', circuit: c })
  }
  useDeviceLean(circuit, operate, phase !== 'idle')
  /** On small phones the page scrolls. The whole bench is at its end. */
  const showBench = () => requestAnimationFrame(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: reducedMotion() ? 'auto' : 'smooth' }))
  const add = (type: PartType) => {
    bench.current?.add(type, advice?.take === type ? advice.holes : undefined)
    showBench()
  }
  const step = (type: 'undo' | 'redo') => {
    stop()
    setAdvice(null)
    dispatch({ type })
  }
  const undo = () => step('undo')
  const redo = () => step('redo')
  useHistoryKeys(undo, redo)

  /** Shows the next step from here to a solution, whatever the circuit looks like. */
  const help = () => {
    stop()
    bench.current?.rest()
    setFails(0)
    const next = advise(star ? level : origin, circuit, report)
    // Breadboards and circuit boards are only built in the picture.
    if (next.hand && (circuit.board || circuit.pcb)) onView('picture')
    if (next.side !== undefined) setSide(next.side)
    setAdvice(next)
    if (!report.passed) showBench()
  }

  // The dashed line belongs to the state that the switches are in, during the test and before it.
  const stands = rows.findIndex((row) => row.curves && applyRow(shown, row, report.roles).parts.every((p, i) => !!p.closed === !!shown.parts[i].closed))
  const curved = stands < 0 ? undefined : { row: stands, curves: rows[stands].curves!, seconds: holdOf(rows[stands]) }

  /** What the level shows on its own until somebody does something. */
  const opening = !advice && !edited && phase === 'idle' && circuit.wires.length === level.start.wires.length ? level.hint : undefined
  /** The button that belongs to what the hand points at. */
  const openingTool = opening?.kind === 'wire' || opening?.kind === 'part' ? advise(star ? level : origin, circuit, report).tool ?? null : null

  const trayTypes = PART_TYPES.filter((t) => (level.stock[t] ?? 0) > level.start.parts.filter((p) => p.type === t).length || stockLeft(level, shown, t) > 0)
  const marked = reason === 'reversed' || reason === 'polarity' ? shown.parts.filter((p) => p.type === (reason === 'polarity' ? 'capacitor' : 'led')).map((p) => p.id)
    : reason && AT_METER.includes(reason) ? shown.parts.filter((p) => p.type === 'meter').map((p) => p.id)
    : reason && AT_MOTOR.includes(reason) ? shown.parts.filter((p) => p.type === 'motor').map((p) => p.id)
    : reason && AT_BUZZER.includes(reason) ? shown.parts.filter((p) => p.type === 'buzzer').map((p) => p.id)
    : reason && AT_SPEAKER.includes(reason) ? shown.parts.filter((p) => p.type === 'speaker').map((p) => p.id)
    : reason === 'blocked' ? shown.parts.filter((p) => p.type === 'diode').map((p) => p.id)
    : reason === 'crossed' ? shown.parts.filter((p) => p.type === 'transistor').map((p) => p.id)
    : reason === 'sameStrip' ? selfShorted(shown)
    : reason === 'touching' ? checkPcb(shown, level.plan!).bridges
    : reason === 'bypass' ? shown.wires.filter((w) => Math.abs(sim.wires[w.id]?.current ?? 0) > 0.001).map((w) => w.id)
    : undefined
  // Safety joins the goals once the short-circuit level has shown what it means.
  // On circuit boards with a schematic two checks of the copper take its place.
  const copper = !!level.start.pcb
  const layout = !!level.plan && (copper || rows.length === 0)
  /** While somebody breaks the circuit, the goals always show how it does. */
  const live = breaking && { safe: report.safe, marks: [...report.rows.map((r) => r.verdict), ...(report.layout ? [report.layout.connected, report.layout.apart] : [])] }
  const showSafe = layout ? reason === 'overload' : hot || safe === 'fail'
  const timedLevel = !!(level.stock.capacitor || level.stock.relay) || (level.stock.transistor ?? 0) > 1
  // On phones the goals form two columns. The schematic takes two cells when there is room for it.
  const cells = rows.length + (layout ? 2 : 0) + Number(!!report.limit) + Number(showSafe) + 1
  const planCells = !level.plan ? 0 : cells <= 4 ? 2 : 1
  const roles = phase === 'idle' ? naturalRoles(circuit) : report.roles

  // The tray of a circuit board goes away when everything is placed. That leaves more room for drawing.
  // Breadboards only need that on small phones.
  const items = trayTypes.map((type) => {
    const left = stockLeft(level, shown, type)
    // An empty tile keeps the value it had.
    const planned = spare(shown, type, level.plan?.parts) ?? (left > 0 ? undefined : level.plan?.parts.findLast((p) => p.type === type))
    const back = spare(shown, type, kept)
    return { type, left, ohms: planned?.ohms ?? (back?.unmarked ? undefined : back?.ohms), uf: planned?.uf, tint: planned?.tint ?? back?.tint, unmarked: back?.unmarked }
  })
  const placed = (copper || !!level.plan) && items.every((item) => item.left <= 0)
  const drawing = copper && placed
  const meters = level.stock.meter ? 'below' : undefined
  const region = level.start.pcb ? regionOf(level.start.pcb, meters) : level.start.board ? boardRegion(meters) : null

  return (
    <main className={`screen ${view}${copper ? ' copper' : ''}${region ? ' roomy' : ''}${drawing ? ' drawing' : placed ? ' placed' : ''}`} style={{ ...chapterColor(chapter), ...(region && roomFor(region, timedLevel, !!meters)) }}>
      <TopBar title={level.title} task={level.task} view={view} onView={onView} last={last} plain={plain} {...(level.start.board && { xray, onXray })} {...(level.start.pcb?.sides === 2 && { side, onSide: setSide })} />
      <aside className="goal" aria-label={ui.goal}>
        {level.plan && <PlanCard plan={level.plan} tall={planCells === 2} colored={layout} net={net} />}
        <GoalRows rows={rows} tints={tintsOf(origin)} roles={roles} view={view} numbers={badges} marks={live ? live.marks : marks} active={active} safe={showSafe ? { verdict: live ? live.safe : safe } : null} layout={layout && (copper ? 'pcb' : 'board')} limit={report.limit} />
        <div className={`actions${(cells + planCells) % 2 ? ' wide' : ''}`}>
          {breaking ? (
            <button type="button" className="primary test" onClick={() => breaking.onSend(circuit)} disabled={report.passed}>
              {!report.passed && <Send />}<span>{report.passed ? ui.stillWorks : ui.send}</span>
            </button>
          ) : (
            <>
              <button type="button" className={`primary test${report.passed && phase === 'idle' ? ' ready' : ''}`} onClick={() => (wake(true), void test())} disabled={phase === 'testing'}>
                <Play /><span>{ui.test}</span>
              </button>
              <button type="button" className={fails >= ENOUGH ? 'help wave' : 'help'} aria-label={ui.hint} title={ui.hint} onClick={help} disabled={phase === 'testing'}><Point /></button>
            </>
          )}
        </div>
      </aside>
      <section className="stage">
        <Hinted value={advice?.tool ?? openingTool}>
        <VoltView value={volts}>
        <Workbench
          ref={bench} circuit={shown} sim={sim} view={view} xray={xray} side={side} onNet={setNet} plan={level.plan} kept={kept} onEdit={edit} onOperate={operate} onInfo={onInfo} badges={badges} marked={marked} timed={timedLevel}
          gaps={reason === 'gap' || reason === 'unconnected' || reason === 'loose' ? openParts(shown, rows) : undefined} hint={advice?.hand ?? opening}
        />
        </VoltView>
        </Hinted>
        {colors && <VoltSwitch sim={sim} onInfo={onInfo} />}
        <StatusChip status={sim.status} rate={rate} />
        {engine && <TimeBar engine={engine} circuit={shown} badges={badges} pace={pace} onPace={setPace} goal={curved} />}
        {/* A gap without a loose end is not at any place: a switch, a relay or a sensor keeps the circuit open. */}
        {reason && <p className="reason" role="status">{reasonText[reason === 'gap' && openParts(shown, rows).length === 0 ? 'idle' : reason]}</p>}
        {advice && !reason && !cardOpen && <AdviceText key={JSON.stringify(advice)} {...advice} />}
        {(!plain || history.past.length + history.future.length > 0) && <HistoryButtons
          canUndo={history.past.length > 0} canRedo={history.future.length > 0} onUndo={undo} onRedo={redo}
          onReset={() => edit(level.start)} audible={isAudible(shown)}
        />}
        {cardOpen && (
          <>
            {won && <Confetti />}
            <WinCard
              other={!repair && !star && !own && !friend && <OtherWay level={level} circuit={circuit} onPlay={onPlay} />}
              learned={level.learned} next={next} onPlay={plain ? undefined : () => onPlay(circuit)} onClose={() => setCardOpen(false)}
              heading={own ? (copper ? ui.ownDone : ui.plugDone) : friend ? ui.taskDone : repair ? ui.repaired : star ? ui.starWon : allDone && (won || !next) ? ui.allDone : won ? ui.badge : undefined} completes={won ? chapter : undefined}
              star={star ? { won: true, next: star.next } : starred === undefined ? undefined : { won: starred, open: `#${STAR}${level.id}` }}
              repair={repair && { ...repair, chapter }} board={own ? circuit : undefined}
            />
          </>
        )}
      </section>
      <Tray
        items={drawing ? [] : items} view={view} onInfo={onInfo}
        nudge={advice ? advice.take : level.hint?.kind === 'tray' && !edited} onAdd={add} onDrop={(t, x, y) => bench.current?.drop(t, x, y) ?? false}
      />
    </main>
  )
}
