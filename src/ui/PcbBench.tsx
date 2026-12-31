import { useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { tap } from '../circuit/edit'
import {
  addToPcb, checkPcb, cut, draw, extend, hasMetal, looseOnPcb, moveOnPcb, nearestPoint, neighbour, netAt, padNear, PITCH, pointAt, positionOf, runsOf, runThrough,
  takeOff, touch, turnOnPcb,
} from '../circuit/pcb'
import { recorded } from '../circuit/meter'
import { isTimed, partSim, simulate, type Sim } from '../circuit/simulate'
import type { Circuit, Part, PartType, Pcb, Point } from '../circuit/types'
import { onKnob } from '../parts/knob'
import { turnTowards } from '../parts/turn'
import { partText, pinNames, ui } from '../texts'
import { FIRM, LOOSE, PullHand, TapHand } from './Bench'
import { Hand, Question, Rotate, Scissors, Trash } from './Icons'
import { toPicture, type MeterSide } from './BoardView'
import { copperPath, PcbLayers, placementOn, regionOf, tipsOf } from './PcbView'
import { Backdrop, fit, isShown, PartTools, ShowAll, type Size, stateOf, Tool, Toolbar, useSize } from './stage'
import { useDoubleTap } from './useDoubleTap'
import { useGesture, useScrollGuard } from './useGesture'
import { useZoom } from './useZoom'
import { usePress } from './usePress'
import type { WorkbenchProps } from './Workbench'

const MAX_SCALE = 2.6
/** Grid steps smaller than this many pixels are hard to hit, so the board also uses the room of the toolbar. */
const SMALL_STEP = 26

function fitBoard(b: Pcb, size: Size, timed?: boolean, measures?: boolean) {
  const place = (meters?: MeterSide) => {
    const best = fit(regionOf(b, meters), size, timed, undefined, MAX_SCALE)
    // A multimeter below the board must stay clear of the toolbar, because that turns its knob.
    return { ...(best.scale * PITCH < SMALL_STEP && meters !== 'below' ? fit(regionOf(b, meters), size, timed, 14, MAX_SCALE) : best), meters }
  }
  if (!measures) return place()
  const [right, below] = [place('right'), place('below')]
  return below.scale > right.scale ? below : right
}

/** A line between two taps goes around everything in its way if there is any way at all. */
const FAR = 60

/** How close a probe has to come to a pad to touch it. */
const REACH = 26
/** From the tip of a probe to the middle of its handle. */
const HANDLE = 22

/** The point at a distance from the start of a path. */
function along(points: Point[], distance: number): Point {
  for (let i = 1, left = distance; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]]
    const step = Math.hypot(q.x - p.x, q.y - p.y)
    if (step >= left) return { x: p.x + ((q.x - p.x) * left) / step, y: p.y + ((q.y - p.y) * left) / step }
    left -= step
  }
  return points[points.length - 1]
}

const lengthOf = (points: Point[]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0)

/** A hand that draws a line with all its corners. */
const LineHand = ({ d, ends }: { d: string; ends: Point[] }) => (
  <g className="hand pull">
    <path className="pull-line" d={d} pathLength="1" />
    {ends.map(({ x, y }) => <circle key={`${x},${y}`} className="gap" cx={x} cy={y} r="13" />)}
    <g className="line-hand" style={{ offsetPath: `path('${d}')` }}><Hand /></g>
  </g>
)

interface Probe {
  id: string
  pin: number
}

type Gesture =
  | { kind: 'line'; path: number[]; start: Point; moved: boolean }
  | { kind: 'part'; id: string; start: Point; at: Point; moved: boolean }
  | { kind: 'knob'; id: string; start: Point; moved: boolean }
  /** `under` is the copper that the handle covers. */
  | { kind: 'probe'; probe: Probe; under: number | null; start: Point; grab: Point; at: Point; moved: boolean }

export function PcbBench({ circuit, sim, side, plan, kept, onEdit, onOperate, onInfo, badges, marked, gaps, hint, timed, onNet, ref }: WorkbenchProps) {
  const b = circuit.pcb!
  const box = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const size = useSize(box, timed ? recorded(circuit).length : 0)
  const measures = circuit.parts.some((p) => p.type === 'meter')
  const whole = useMemo(() => fitBoard(b, size, timed, measures), [b.cols, b.rows, size, timed, measures])
  const [gesture, now, setGesture] = useGesture<Gesture>()
  const { meters } = whole
  const { scale, viewBox, zoomed, showAll } = useZoom(svg, whole, () => now.current !== null, () => (finger.release(), setGesture(null)))
  /** A line that is drawn with single taps or with the arrow keys. */
  const [pen, setPen] = useState<number[] | null>(null)
  /** A probe that was tapped and waits for its pad. */
  const [pending, setPending] = useState<Probe | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [cursor, setCursor] = useState(() => pointAt(b, 0, 0))
  const isSecondTap = useDoubleTap()
  const finger = usePress(circuit, onOperate)
  const typeOf = (id: string) => circuit.parts.find((p) => p.id === id)?.type

  const before = useMemo(() => (plan ? checkPcb(circuit, plan) : null), [circuit, plan])
  const line = gesture?.kind === 'line' && gesture.moved ? gesture.path : pen
  const dragged = gesture?.kind === 'part' && gesture.moved ? gesture : null
  const held = gesture?.kind === 'probe' && gesture.moved ? { ...gesture.probe, at: gesture.at } : null
  const target = held ? padNear(circuit, held.id, held.pin, held.at, REACH) : -1
  const shown = useMemo(() => {
    if (held) return touch(circuit, held.id, held.pin, target)
    if (dragged) return moveOnPcb(circuit, dragged.id, dragged.at.x - dragged.start.x, dragged.at.y - dragged.start.y)
    return line ? draw(circuit, side, line) : circuit
  }, [circuit, side, dragged, line, held?.id, held?.pin, target])
  const check = useMemo(() => (plan && shown !== circuit ? checkPcb(shown, plan) : before), [shown, plan, before])
  // What a line does shows up while it is drawn, before the finger lets go.
  const visible = useMemo<Sim>(() => {
    if (shown === circuit) return sim
    if (!isTimed(circuit)) return simulate(shown)
    return dragged ? { ...sim, wires: {}, parts: Object.fromEntries(circuit.parts.map((p) => [p.id, { ...partSim(sim, p.id), current: 0, middle: 0 }])) } : sim
  }, [shown, circuit, sim, dragged])

  const selectedPart = shown.parts.find((p) => p.id === selected)
  const selectedRun = shown.wires.find((w) => w.id === selected)

  const toLocal = (clientX: number, clientY: number): Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: viewBox.x + (clientX - r.left) / scale, y: viewBox.y + (clientY - r.top) / scale }
  }

  const edit = (next: Circuit) => {
    setPen(null)
    setPending(null)
    if (next !== circuit) onEdit?.(next)
  }

  function place(type: PartType, at?: Point, pads?: number[]) {
    const next = addToPcb(circuit, type, at, plan, kept, pads)
    edit(next)
    // On small screens the toolbar would cover the probes, which come first.
    if (next !== circuit) setSelected(type === 'meter' && scale * PITCH < SMALL_STEP ? null : next.parts.at(-1)!.id)
  }

  useImperativeHandle(ref, () => ({
    drop(type, clientX, clientY) {
      const r = svg.current!.getBoundingClientRect()
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return false
      place(type, toLocal(clientX, clientY))
      box.current!.focus({ preventScroll: true })
      return true
    },
    add: (type, pads) => place(type, undefined, pads),
    rest() {
      showAll()
      setPen(null)
      setPending(null)
      setSelected(null)
    },
  }))

  const isPad = (point: number) => circuit.parts.some((p) => p.pads?.includes(point))
  const distanceTo = (p: Point, point: number) => {
    const at = positionOf(b, point)
    return Math.hypot(at.x - p.x, at.y - p.y)
  }
  const continued = (path: number[], to: number, avoid?: number) => {
    const net = before ? netAt(circuit, before, side, path[0]) : undefined
    return extend(circuit, side, path, to, (point) => net !== undefined && netAt(circuit, before!, side, point) === net, avoid)
  }

  const bodyAt = (p: Point) =>
    circuit.parts.findLast((part) => {
      const { body, half } = placementOn(b, part, meters)
      return Math.abs(p.x - body.x) <= half.x + 2 && Math.abs(p.y - body.y) <= half.y + 2
    })

  const probes = circuit.parts.filter((p) => p.type === 'meter').flatMap(({ id }, _, [part]) => {
    const { leads } = placementOn(b, part, meters)
    return tipsOf(leads).map((tip, pin) => ({ id, pin, tip, handle: along(pin === 0 ? leads[0].points : leads[1].points.toReversed(), HANDLE) }))
  })

  /** The probe that a pointer means, by its tip or its handle, unless another pad is closer. */
  function probeAt(p: Point) {
    const far = (q: Point) => Math.hypot(q.x - p.x, q.y - p.y)
    const near = probes.map((probe) => ({ probe, distance: Math.min(far(probe.tip), far(probe.handle)) })).sort((a, z) => a.distance - z.distance)[0]
    if (!near || near.distance > Math.max(11, 14 / scale)) return null
    const point = nearestPoint(b, p)
    const taken = probes.some(({ tip }) => tip.x === positionOf(b, point).x && tip.y === positionOf(b, point).y)
    return isPad(point) && !taken && distanceTo(p, point) < near.distance ? null : near.probe
  }

  /** The pad or copper that a pointer means. */
  function metalAt(p: Point): number | null {
    const point = nearestPoint(b, p)
    const far = distanceTo(p, point)
    if (isPad(point) && far <= Math.max(11, 14 / scale)) return point
    if (bodyAt(p)) return null
    return far <= Math.max(13, 18 / scale) && hasMetal(circuit, side, point) ? point : null
  }

  // The bare board lets the page scroll.
  useScrollGuard(svg, (x, y) => {
    const p = toLocal(x, y)
    return metalAt(p) !== null || !!bodyAt(p) || !!probeAt(p)
  })

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || now.current) return
    const p = toLocal(e.clientX, e.clientY)
    svg.current!.setPointerCapture(e.pointerId)
    setHover(null)
    if (hint?.kind === 'wire' && pointedRun && isShown(p, along(pointedRun, lengthOf(pointedRun) / 2), scale)) {
      setPending(null)
      tapRun(hint.id)
      return
    }
    const probe = pen ? null : probeAt(p)
    if (probe) {
      const byTip = Math.hypot(probe.tip.x - p.x, probe.tip.y - p.y) < PITCH / 2
      setGesture({ kind: 'probe', probe: { id: probe.id, pin: probe.pin }, under: byTip ? null : metalAt(p), start: p, grab: { x: probe.tip.x - p.x, y: probe.tip.y - p.y }, at: probe.tip, moved: false })
      return
    }
    if (pending) {
      const pad = padNear(circuit, pending.id, pending.pin, p, REACH)
      setPending(null)
      if (pad >= 0) {
        edit(touch(circuit, pending.id, pending.pin, pad))
        return
      }
    }
    const metal = metalAt(p)
    if (metal !== null) {
      setGesture({ kind: 'line', path: [metal], start: p, moved: false })
      return
    }
    const body = bodyAt(p)
    if (body && grabsKnob(body, p)) {
      setPen(null)
      setGesture({ kind: 'knob', id: body.id, start: p, moved: false })
      return
    }
    if (body) {
      if (body.type === 'button') finger.press(body.id)
      setGesture({ kind: 'part', id: body.id, start: p, at: p, moved: false })
      return
    }
    const point = nearestPoint(b, p)
    if (pen && distanceTo(p, point) < 14) tapPoint(point)
    else setPen(null)
    setSelected(null)
  }

  const grabsKnob = (part: Part, p: Point) => part.type === 'potentiometer' && onKnob(toPicture(p, placementOn(b, part, meters)), 'picture')

  function turn(id: string, p: Point) {
    const part = circuit.parts.find((q) => q.id === id)
    const next = part ? turnTowards(circuit, id, toPicture(p, placementOn(b, part, meters)), 'picture') : circuit
    if (next !== circuit) onOperate?.(next)
  }

  function onPointerMove(e: PointerEvent) {
    const gesture = now.current
    const p = toLocal(e.clientX, e.clientY)
    if (!gesture) {
      if (e.pointerType === 'mouse') setHover(metalAt(p))
      return
    }
    const slack = gesture.kind === 'knob' ? LOOSE : gesture.kind === 'part' && typeOf(gesture.id) === 'button' ? FIRM : 8
    const moved = gesture.moved || Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > slack / scale
    if (gesture.kind === 'knob') {
      if (moved) turn(gesture.id, p)
      setGesture({ ...gesture, moved })
      return
    }
    if (moved) finger.release()
    if (gesture.kind === 'part') {
      setGesture({ ...gesture, at: p, moved })
      return
    }
    if (gesture.kind === 'probe') {
      // A finger covers what it points at, so the tip stays a little above it.
      const up = e.pointerType === 'touch' ? Math.min(gesture.grab.y, -26 / scale) : gesture.grab.y
      setGesture({ ...gesture, at: { x: p.x + gesture.grab.x, y: p.y + up }, moved })
      if (moved) {
        setPending(null)
        setSelected(null)
      }
      return
    }
    if (moved && !gesture.moved) {
      setPen(null)
      setSelected(null)
    }
    // Several moves can arrive at once. The points between them keep the line under the finger.
    const seen = e.nativeEvent.getCoalescedEvents?.() ?? []
    const trail = seen.length > 0 ? seen.map((s) => toLocal(s.clientX, s.clientY)) : [p]
    const path = moved ? trail.reduce((path, at) => continued(path, nearestPoint(b, at)), gesture.path) : gesture.path
    if (moved !== gesture.moved || path !== gesture.path) setGesture({ ...gesture, path, moved })
  }

  function onPointerUp() {
    const gesture = now.current
    if (!gesture) return
    finger.release()
    setGesture(null)
    if (gesture.kind === 'knob') {
      if (!gesture.moved) turn(gesture.id, gesture.start)
      setSelected(gesture.id)
      return
    }
    if (gesture.kind === 'probe') {
      const { id, pin } = gesture.probe
      if (gesture.moved) edit(touch(circuit, id, pin, padNear(circuit, id, pin, gesture.at, REACH)))
      else if (gesture.under !== null) tapPoint(gesture.under)
      else pick(gesture.probe)
    } else if (gesture.kind === 'part') {
      if (gesture.moved) {
        edit(moveOnPcb(circuit, gesture.id, gesture.at.x - gesture.start.x, gesture.at.y - gesture.start.y))
        setSelected(gesture.id)
      } else tapPart(gesture.id)
    } else if (gesture.moved) edit(draw(circuit, side, gesture.path))
    else {
      const short = pen ? null : shortRunAt(gesture.start)
      if (short) tapRun(short)
      else tapPoint(gesture.path[0])
    }
  }

  /** Takes a probe in the hand, or puts it back. The next pad gets it. */
  function pick(probe: Probe) {
    const same = pending?.id === probe.id && pending.pin === probe.pin
    setPending(same ? null : probe)
    setSelected(null)
  }

  function tapPoint(point: number) {
    if (pen) {
      if (pen.length === 1 && pen[0] === point) setPen(null)
      else edit(draw(circuit, side, continued(pen, point, FAR)))
      return
    }
    const run = isPad(point) ? undefined : runThrough(circuit, side, point)
    if (!run) {
      setSelected(null)
      if (isPad(point)) setPen([point])
    } else tapRun(run.id)
  }

  function tapRun(id: string) {
    setPen(null)
    if (isSecondTap(id)) remove(id)
    else setSelected(id)
  }

  /** A line between two neighboring pads has no point of its own. Its middle still means the line. */
  function shortRunAt(p: Point): string | null {
    const run = runsOf(circuit).find(({ side: on, points }) => {
      const [q, r] = points.map((point) => positionOf(b, point))
      return on === side && points.length === 2 && Math.hypot((q.x + r.x) / 2 - p.x, (q.y + r.y) / 2 - p.y) < Math.min(distanceTo(p, points[0]), distanceTo(p, points[1]))
    })
    return run?.id ?? null
  }


  function tapPart(id: string) {
    setPen(null)
    setPending(null)
    setSelected(id)
    // What is operated with taps is meant to be tapped quickly, so two taps never remove it.
    const next = tap(circuit, id)
    if (next) onOperate?.(next)
    else if (typeOf(id) !== 'button' && isSecondTap(id)) remove(id)
  }

  function remove(id: string) {
    setSelected(null)
    edit(circuit.wires.some((w) => w.id === id) ? cut(circuit, id) : takeOff(circuit, id))
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') {
      setPen(null)
      setPending(null)
      setSelected(null)
      setGesture(null)
    } else if (selected && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault()
      remove(selected)
    } else if (selectedPart && e.key.toLowerCase() === 'r') edit(turnOnPcb(circuit, selectedPart.id))
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
      const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
      if ((e.target as Element).matches('.cursor')) {
        const next = neighbour(b, cursor, dx, dy)
        if (next === null) return
        setCursor(next)
        setHover(next)
        if (pen) setPen(continued(pen, next))
      } else if (selectedPart) edit(moveOnPcb(circuit, selectedPart.id, dx * 24, dy * 24))
    }
  }

  function press() {
    if (pending) edit(touch(circuit, pending.id, pending.pin, isPad(cursor) ? cursor : -1))
    else if (pen && pen.length > 1) edit(draw(circuit, side, pen))
    else tapPoint(cursor)
  }

  const contents = (point: number) => {
    const part = circuit.parts.find((p) => p.pads?.includes(point))
    const pin = part?.pads!.indexOf(point) ?? 0
    if (part) return `${partText[part.type].name} ${pinNames[part.type]?.[pin] ?? (pin === 0 ? '+' : '−')}`
    return hasMetal(circuit, side, point) ? partText.wire.name : ''
  }
  const nameOf = (point: number) => `${(point % b.cols) + 1}, ${Math.floor(point / b.cols) + 1}`

  const start = line?.[0] ?? null
  const netOf = (point: number | null) => (point !== null && before ? netAt(circuit, before, side, point) : undefined)
  const net = netOf(start)
  const pointed = net ?? before?.runs.get(selected ?? '') ?? netOf(hover)
  useEffect(() => {
    onNet?.(pointed ?? null)
    return () => onNet?.(null)
  }, [pointed])
  const partners = net === undefined || !before ? [] : [...before.pads].filter(([point, n]) => n === net && point !== start).map(([point]) => point)
  const at = (point: number) => {
    const p = positionOf(b, point)
    return { cx: p.x, cy: p.y }
  }
  const spot = ([col, row]: [number, number]) => positionOf(b, pointAt(b, col, row))
  const pointedPart = hint?.kind === 'part' || hint?.kind === 'shift' ? circuit.parts.find((p) => p.id === hint.id) : undefined
  const pointedAt = pointedPart && placementOn(b, pointedPart, meters).body
  const pointedRun = hint?.kind === 'wire' ? runsOf(circuit).find((r) => r.id === hint.id)?.points.map((p) => positionOf(b, p)) : undefined
  const hinted = hint?.kind === 'draw' ? [spot(hint.from), spot(hint.to)]
    : hint?.kind === 'touch' && probes.length > 0 ? [probes[hint.pin].tip, spot(hint.to)]
    : hint?.kind === 'shift' && pointedAt ? [pointedAt, { x: pointedAt.x + hint.by.x, y: pointedAt.y + hint.by.y }] : null
  // With a schematic the missing lines themselves stand out.
  const loose = gaps && !plan ? looseOnPcb(circuit).filter((t) => gaps.includes(t.part)).map(({ part, pin }) => {
    const point = circuit.parts.find((p) => p.id === part)!.pads?.[pin]
    return point === undefined ? probes.find((q) => q.id === part && q.pin === pin)!.tip : positionOf(b, point)
  }) : []

  return (
    <div className="bench picture on-board on-pcb" ref={box} tabIndex={-1} onKeyDown={onKeyDown}>
      <svg
        ref={svg} viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`} role="group" aria-label={partText.pcb.name}
        className={dragged || held ? 'dragging' : ''}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => (finger.release(), setGesture(null))} onPointerLeave={() => setHover(null)}
      >
        <Backdrop box={viewBox} view="picture" />
        <PcbLayers circuit={shown} sim={visible} side={side} check={check} selected={selected} badges={badges} marked={marked} gaps={!!gaps} parts={side === 1 || line ? 'faint' : 'solid'} meters={meters} held={held} />

        {partners.map((point) => <circle key={point} className="partner" {...at(point)} r="13" />)}
        {line && line.length > 1 && <path className="drawn" d={copperPath(b, line)} />}
        {line && [line[0], line[line.length - 1]].map((point, i) => <circle key={i} className="picked" {...at(point)} r="13" />)}
        {!line && hover !== null && <circle className="picked" {...at(hover)} r="13" />}
        {target >= 0 && <circle className="picked" {...at(target)} r="13" />}
        {pending && probes.filter((q) => q.id === pending.id && q.pin === pending.pin).map(({ tip }) => <circle key={pending.pin} className="picked" cx={tip.x} cy={tip.y} r="13" />)}
        {loose.map(({ x, y }) => <circle key={`${x},${y}`} className="gap" cx={x} cy={y} r="13" />)}
        {!gesture && !pen && !pending && !selected && (
          <>
            {hinted && <PullHand a={hinted[0]} b={hinted[1]} size={13} />}
            {hint?.kind === 'line' && <LineHand d={copperPath(b, hint.path)} ends={[hint.path[0], hint.path.at(-1)!].map((p) => positionOf(b, p))} />}
            {hint?.kind === 'part' && <TapHand at={pointedAt} />}
            {pointedRun && <TapHand at={along(pointedRun, lengthOf(pointedRun) / 2)} />}
          </>
        )}

        {/* Pointers are handled on the whole board. These targets serve the keyboard and screen readers. */}
        <g className="keys">
          {circuit.parts.map((p) => {
            const { body, half } = placementOn(b, p, meters)
            return (
              <rect
                key={p.id} x={body.x - half.x} y={body.y - half.y} width={2 * half.x} height={2 * half.y} rx="8" tabIndex={0} role="button"
                aria-label={`${partText[p.type].name} ${badges?.[p.id] ?? ''} ${stateOf(p, sim)} ${(p.pads ?? []).map(nameOf).join('; ')}`} aria-pressed={p.type === 'switch' || p.type === 'button' ? !!p.closed : undefined}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && setSelected(p.id)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  if (p.type === 'button' && !e.repeat) finger.press(p.id)
                  tapPart(p.id)
                }}
                onKeyUp={finger.release} onBlur={finger.release}
              />
            )
          })}
          {probes.map((q) => {
            const point = circuit.parts.find((p) => p.id === q.id)!.tips![q.pin]
            return (
              <circle
                key={q.pin} className="probe-key" cx={q.tip.x} cy={q.tip.y} r="11" tabIndex={0} role="button" aria-pressed={pending?.pin === q.pin}
                aria-label={`${partText.meter.name} ${q.pin === 0 ? '+' : '−'} ${point < 0 ? '' : `${nameOf(point)} ${contents(point)}`}`}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  pick({ id: q.id, pin: q.pin })
                }}
              />
            )
          })}
          <circle
            className="cursor" {...at(cursor)} r="10" tabIndex={0} role="button" aria-label={`${nameOf(cursor)} ${contents(cursor)}`}
            onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover(cursor)} onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              press()
            }}
          />
        </g>
      </svg>
      {zoomed && <ShowAll onClick={showAll} />}
      <p className="unseen" role="status">{hover === cursor ? `${nameOf(cursor)} ${contents(cursor)}` : ''}</p>

      {!gesture && selectedPart && (
        <Toolbar>
          <PartTools circuit={circuit} part={selectedPart} onEdit={edit} onOperate={onOperate} />
          {selectedPart.pads && selectedPart.type !== 'battery' && <Tool label={ui.rotate} onClick={() => edit(turnOnPcb(circuit, selectedPart.id))}><Rotate /></Tool>}
          <Tool label={ui.remove} onClick={() => remove(selectedPart.id)}><Trash /></Tool>
          <Tool label={ui.about} onClick={() => onInfo(selectedPart.type)}><Question /></Tool>
        </Toolbar>
      )}
      {!gesture && selectedRun && (
        <Toolbar>
          <Tool label={ui.cutLine} onClick={() => remove(selectedRun.id)}><Scissors /></Tool>
          <Tool label={ui.about} onClick={() => onInfo('pcb')}><Question /></Tool>
        </Toolbar>
      )}
    </div>
  )
}
