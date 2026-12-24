import { useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from 'react'
import { addToBoard } from '../circuit/board'
import {
  addPart, canConnect, connect, movePart, removePart, removeWire, rotatePart, toggleSwitch,
} from '../circuit/edit'
import { distanceToPath, GRID, halfExtents, pinPosition, pinsOf, snap, terminalPosition, type Box } from '../circuit/geometry'
import { looseTerminals, type Sim } from '../circuit/simulate'
import { sameTerminal, type Circuit, type PartType, type Point, type Terminal } from '../circuit/types'
import { partText, relayPins, ui, useText, type InfoTopic } from '../i18n'
import type { Hint } from '../levels/levels'
import { formatValue, type View } from '../parts/art'
import { CircuitLayers, useRoutes } from './CircuitView'
import { Hand, Question, Rotate, Scissors, Tap, Trash } from './Icons'
import { Backdrop, circuitBox, contains, fit, PartTools, Tool, union, useSize } from './stage'

const STAGE: Box = { x: -276, y: -190, width: 552, height: 320 }
const MARGIN = 12

export interface BenchHandle {
  /** Adds a part where the pointer is. Returns false when that is outside the bench. */
  drop: (type: PartType, clientX: number, clientY: number) => boolean
  add: (type: PartType) => void
}

export interface BenchProps {
  circuit: Circuit
  sim: Sim
  view: View
  /** Look, but do not touch: tapping a part explains it. */
  locked?: boolean
  /** The breadboard that `circuit` is the drawing of. All edits go there, and connections are only made on the board itself. */
  board?: Circuit
  plan?: Circuit
  onEdit?: (c: Circuit) => void
  onOperate?: (c: Circuit) => void
  onInfo: (topic: InfoTopic) => void
  badges?: Record<string, number>
  marked?: string[]
  /** Points at the contacts that touch nothing. */
  gaps?: boolean
  hint?: Hint
  /** Announces an event on a wire or lamp in "what if" levels. */
  event?: { target: string; kind: 'cut' | 'unscrew' | 'close' }
  /** The time bar needs room at the top. */
  timed?: boolean
  ref?: Ref<BenchHandle>
}

type Gesture =
  | { kind: 'wire'; from: Terminal; start: Point; at: Point; target: Terminal | null; moved: boolean }
  | { kind: 'part'; id: string; grab: Point; start: Point; at: Point; moved: boolean }

export function Bench({ circuit, sim, view, locked, onEdit, onOperate, onInfo, badges, marked, gaps, hint, event, timed, board, plan, ref }: BenchProps) {
  const text = useText()
  const box = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const size = useSize(box)
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [pending, setPending] = useState<Terminal | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const source = board ?? circuit

  // The view only changes when something would not fit otherwise, so nothing jumps after a move.
  const settled = useRoutes(circuit)
  const { scale, area, viewBox } = useMemo(() => {
    const usual = fit(STAGE, size, timed)
    const all = circuitBox(circuit.parts, settled, MARGIN - 4)
    return !all || contains(usual.area, all) ? usual : fit(union(STAGE, all), size, timed)
  }, [circuit.parts, settled, size, timed])
  const bounds: Box = { x: area.x + MARGIN, y: area.y + MARGIN, width: area.width - 2 * MARGIN, height: area.height - 2 * MARGIN }

  const dragged = gesture?.kind === 'part' && gesture.moved ? gesture : null
  const shown = useMemo<Circuit>(() => {
    if (!dragged) return circuit
    return { ...circuit, parts: circuit.parts.map((p) => (p.id === dragged.id ? { ...p, x: snap(dragged.at.x), y: snap(dragged.at.y) } : p)) }
  }, [circuit, dragged])
  const routes = useRoutes(shown)

  const selectedPart = shown.parts.find((p) => p.id === selected)
  const selectedWire = shown.wires.find((w) => w.id === selected)

  const toLocal = (clientX: number, clientY: number): Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: viewBox.x + (clientX - r.left) / scale, y: viewBox.y + (clientY - r.top) / scale }
  }

  const edit = (next: Circuit) => {
    setPending(null)
    if (next !== source) onEdit?.(next)
  }

  useImperativeHandle(ref, () => ({
    drop(type, clientX, clientY) {
      const r = svg.current!.getBoundingClientRect()
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return false
      place(type, toLocal(clientX, clientY))
      // The keyboard now acts on the part that was dropped.
      box.current!.focus({ preventScroll: true })
      return true
    },
    add: (type) => place(type),
  }))

  function place(type: PartType, at?: Point) {
    let next = board ? addToBoard(board, type, undefined, plan) : addPart(circuit, type, at?.x ?? 0, at?.y ?? -140, bounds)
    if (next === source) return
    if (board && at) next = movePart(next, next.parts.at(-1)!.id, at.x, at.y, bounds)
    edit(next)
    setSelected(next.parts.at(-1)!.id)
  }

  function nearestPin(p: Point, radius: number, accept: (t: Terminal) => boolean = () => true): Terminal | null {
    let best: Terminal | null = null
    let bestDistance = radius
    for (const part of circuit.parts) {
      for (const t of pinsOf(part)) {
        const at = pinPosition(part, t.pin)
        const distance = Math.hypot(at.x - p.x, at.y - p.y)
        if (distance < bestDistance && accept(t)) {
          best = t
          bestDistance = distance
        }
      }
    }
    return best
  }

  const partAt = (p: Point) =>
    circuit.parts.findLast((part) => {
      const h = halfExtents(part)
      return Math.abs(part.x - p.x) <= h.x && Math.abs(part.y - p.y) <= h.y
    })

  function wireAt(p: Point): string | null {
    let best: string | null = null
    let bestDistance = Math.max(12, 16 / scale)
    for (const w of circuit.wires) {
      const path = routes.paths[w.id]
      const distance = path ? distanceToPath(p, path) : Infinity
      if (distance < bestDistance) {
        best = w.id
        bestDistance = distance
      }
    }
    return best
  }

  const pinReach = Math.max(23, 22 / scale)

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return
    const p = toLocal(e.clientX, e.clientY)
    if (locked) {
      const part = partAt(p)
      if (part) onInfo(part.type)
      return
    }
    if (gesture) return
    svg.current!.setPointerCapture(e.pointerId)
    const pin = board ? null : nearestPin(p, pinReach)
    if (pin) {
      setSelected(null)
      setGesture({ kind: 'wire', from: pin, start: p, at: p, target: null, moved: false })
      return
    }
    const part = partAt(p)
    if (part) {
      setGesture({ kind: 'part', id: part.id, grab: { x: p.x - part.x, y: p.y - part.y }, start: p, at: { x: part.x, y: part.y }, moved: false })
      return
    }
    setPending(null)
    setSelected(board ? null : wireAt(p))
  }

  function onPointerMove(e: PointerEvent) {
    if (!gesture) return
    const p = toLocal(e.clientX, e.clientY)
    const moved = gesture.moved || Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > 8 / scale
    if (gesture.kind === 'wire') {
      setGesture({ ...gesture, at: p, moved, target: nearestPin(p, 48, (t) => canConnect(circuit, gesture.from, t)) })
    } else {
      setGesture({ ...gesture, at: { x: p.x - gesture.grab.x, y: p.y - gesture.grab.y }, moved })
    }
  }

  function onPointerUp() {
    if (!gesture) return
    setGesture(null)
    if (gesture.kind === 'wire') {
      if (gesture.moved) {
        setPending(null)
        if (gesture.target) edit(connect(circuit, gesture.from, gesture.target))
      } else tapPin(gesture.from)
      return
    }
    if (gesture.moved) {
      edit(movePart(source, gesture.id, gesture.at.x, gesture.at.y, bounds))
      setSelected(gesture.id)
    } else tapPart(gesture.id)
  }

  function tapPin(t: Terminal) {
    if (!pending) setPending(t)
    else if (sameTerminal(pending, t)) setPending(null)
    else edit(connect(circuit, pending, t))
  }

  function tapPart(id: string) {
    setPending(null)
    setSelected(id)
    if (circuit.parts.find((p) => p.id === id)?.type === 'switch') onOperate?.(toggleSwitch(source, id))
  }

  function remove(id: string) {
    setSelected(null)
    edit(circuit.wires.some((w) => w.id === id) ? removeWire(circuit, id) : removePart(source, id))
  }

  function onKeyDown(e: KeyboardEvent) {
    if (locked || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') {
      setPending(null)
      setSelected(null)
      setGesture(null)
    } else if (selected && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault()
      remove(selected)
    } else if (selectedPart && e.key.toLowerCase() === 'r') edit(rotatePart(source, selectedPart.id, bounds))
    else if (selectedPart && e.key.startsWith('Arrow')) {
      e.preventDefault()
      const dx = e.key === 'ArrowRight' ? GRID : e.key === 'ArrowLeft' ? -GRID : 0
      const dy = e.key === 'ArrowDown' ? GRID : e.key === 'ArrowUp' ? -GRID : 0
      edit(movePart(source, selectedPart.id, selectedPart.x + dx, selectedPart.y + dy, bounds))
    }
  }

  const pinName = (t: Terminal) => {
    const part = circuit.parts.find((p) => p.id === t.part)!
    const polar = part.type === 'battery' || part.type === 'led' || part.type === 'capacitor'
    const sign = part.type === 'relay' ? text(relayPins[t.pin]) : polar ? (t.pin === 0 ? '+' : '−') : String(t.pin + 1)
    return `${text(partText[part.type].name)} ${badges?.[part.id] ?? ''} ${sign} ${text(ui.pin)}`
  }

  const from = gesture?.kind === 'wire' && gesture.moved ? gesture.from : pending
  const fromAt = from && terminalPosition(circuit, from)
  const target = gesture?.kind === 'wire' && gesture.moved ? gesture.target : null
  const targetAt = target && terminalPosition(circuit, target)
  const loose = gesture?.kind === 'wire' && gesture.moved ? (targetAt ?? gesture.at) : null

  const middle = (wireId: string): Point | null => {
    const path = routes.paths[wireId]
    if (!path) return null
    let best = { x: 0, y: 0, length: -1 }
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]]
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      if (length > best.length) best = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, length }
    }
    return best
  }

  const eventPart = event && circuit.parts.find((p) => p.id === event.target)
  const eventAt = event && (eventPart ? { x: eventPart.x, y: eventPart.y - 78 } : middle(event.target))

  return (
    <div className={`bench ${view}`} ref={box} tabIndex={-1} onKeyDown={onKeyDown}>
      <svg
        ref={svg} viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`} role="group" aria-label={text(ui.workspace)}
        className={`${gesture?.kind === 'part' && gesture.moved ? 'dragging' : ''}${locked ? ' locked' : ''}`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => setGesture(null)}
      >
        <Backdrop box={viewBox} view={view} />
        <CircuitLayers circuit={shown} sim={sim} routes={routes} view={view} selected={selected} badges={badges} marked={marked} />

        {from && (
          <g className="targets" aria-hidden="true">
            {circuit.parts.flatMap((p) =>
              pinsOf(p).map((t) => {
                if (!canConnect(circuit, from, t)) return null
                const at = pinPosition(p, t.pin)
                return <circle key={`${p.id}${t.pin}`} cx={at.x} cy={at.y} r={target && sameTerminal(target, t) ? 24 : 17} className={target && sameTerminal(target, t) ? 'on' : ''} />
              }),
            )}
          </g>
        )}
        {fromAt && loose && <path className={`draft${target ? ' on' : ''}`} d={`M${fromAt.x} ${fromAt.y}L${loose.x} ${loose.y}`} />}
        {fromAt && <circle className="picked" cx={fromAt.x} cy={fromAt.y} r="19" />}

        {gaps && looseTerminals(circuit).map((t) => {
          const at = terminalPosition(circuit, t)
          return at && <circle key={`${t.part}${t.pin}`} className="gap" cx={at.x} cy={at.y} r="18" />
        })}

        {eventAt && (
          <g className="event" transform={`translate(${eventAt.x} ${eventAt.y})`}>
            <circle r="25" />
            <svg x="-15" y="-15" width="30" height="30">{event.kind === 'cut' ? <Scissors /> : event.kind === 'close' ? <Tap /> : <Rotate />}</svg>
          </g>
        )}

        {!gesture && !pending && !selected && hint && <HintHand hint={hint} circuit={circuit} middle={middle} />}

        {/* Pointers are handled on the whole bench. These targets serve the keyboard and screen readers. */}
        {!locked && (
          <g className="keys">
            {circuit.parts.map((p) => {
              const h = halfExtents(p)
              const state = p.type === 'switch' ? (p.closed ? '●' : '○') : formatValue(p)
              return (
                <rect
                  key={p.id} x={p.x - h.x} y={p.y - h.y} width={2 * h.x} height={2 * h.y} rx="16" tabIndex={0} role="button"
                  aria-label={`${text(partText[p.type].name)} ${badges?.[p.id] ?? ''} ${state}`} aria-pressed={p.type === 'switch' ? !!p.closed : undefined}
                  onFocus={(e) => e.currentTarget.matches(':focus-visible') && setSelected(p.id)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return
                    e.preventDefault()
                    tapPart(p.id)
                  }}
                />
              )
            })}
            {!board && circuit.parts.flatMap((p) =>
              pinsOf(p).map((t) => {
                const at = pinPosition(p, t.pin)
                return (
                  <circle
                    key={`${p.id}.${t.pin}`} cx={at.x} cy={at.y} r="17" tabIndex={0} role="button" aria-label={pinName(t)}
                    aria-pressed={!!pending && sameTerminal(pending, t)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return
                      e.preventDefault()
                      tapPin(t)
                    }}
                  />
                )
              }),
            )}
          </g>
        )}
      </svg>

      {!locked && !gesture && selectedPart && (
        <div className="toolbar" role="toolbar">
          <PartTools circuit={source} part={selectedPart} onEdit={edit} onOperate={onOperate} />
          <Tool label={text(ui.rotate)} onClick={() => edit(rotatePart(source, selectedPart.id, bounds))}><Rotate /></Tool>
          <Tool label={text(ui.remove)} onClick={() => remove(selectedPart.id)}><Trash /></Tool>
          <Tool label={text(ui.about)} onClick={() => onInfo(selectedPart.type)}><Question /></Tool>
        </div>
      )}
      {!locked && !gesture && selectedWire && middle(selectedWire.id) && (
        <div className="toolbar" role="toolbar">
          <Tool label={text(ui.cut)} onClick={() => remove(selectedWire.id)}><Scissors /></Tool>
          <Tool label={text(ui.about)} onClick={() => onInfo('wire')}><Question /></Tool>
        </div>
      )}
    </div>
  )
}

function HintHand({ hint, circuit, middle }: { hint: Hint; circuit: Circuit; middle: (id: string) => Point | null }) {
  if (hint.kind === 'tray' || hint.kind === 'plug') return null
  if (hint.kind === 'wire') {
    const at = middle(hint.id)
    return at && <g className="hand tap" transform={`translate(${at.x} ${at.y})`}><g><Hand /></g></g>
  }
  const a = terminalPosition(circuit, { part: hint.from[0], pin: hint.from[1] })
  const b = terminalPosition(circuit, { part: hint.to[0], pin: hint.to[1] })
  if (!a || !b) return null
  return <PullHand a={a} b={b} />
}

/** A hand that shows a drag from one place to another. */
export function PullHand({ a, b, size = 18 }: { a: Point; b: Point; size?: number }) {
  return (
    <g className="hand pull" style={{ '--dx': `${b.x - a.x}px`, '--dy': `${b.y - a.y}px` } as React.CSSProperties}>
      <path className="pull-line" d={`M${a.x} ${a.y}L${b.x} ${b.y}`} pathLength="1" />
      <circle className="gap" cx={a.x} cy={a.y} r={size} />
      <circle className="gap" cx={b.x} cy={b.y} r={size} />
      <g transform={`translate(${a.x} ${a.y})`}><g className="pull-hand"><Hand /></g></g>
    </g>
  )
}
