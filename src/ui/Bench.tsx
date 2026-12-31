import { useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from 'react'
import { addToBoard } from '../circuit/board'
import {
  addPart, canConnect, connect, movePart, removePart, removeWire, rotatePart, tap,
} from '../circuit/edit'
import { distanceToPath, GRID, halfExtents, pinPosition, pinsOf, snap, terminalPosition, toPart, type Box } from '../circuit/geometry'
import { recorded } from '../circuit/meter'
import { addToPcb, takeOff } from '../circuit/pcb'
import { looseTerminals, type Sim } from '../circuit/simulate'
import { isPolar, sameTerminal, type Circuit, type Part, type PartType, type Point, type Terminal } from '../circuit/types'
import { partText, pinNames, ui, type InfoTopic } from '../texts'
import type { Hint } from '../levels/levels'
import type { View } from '../parts/art'
import { onKnob } from '../parts/knob'
import { turnTowards } from '../parts/turn'
import { CircuitLayers, useRoutes } from './CircuitView'
import { Hand, Question, Rotate, Scissors, Trash } from './Icons'
import { Backdrop, circuitBox, contains, fit, isShown, PartTools, ShowAll, stateOf, Tool, Toolbar, union, useSize } from './stage'
import { useDoubleTap } from './useDoubleTap'
import { useGesture, useScrollGuard } from './useGesture'
import { useZoom } from './useZoom'
import { usePress } from './usePress'

const STAGE: Box = { x: -276, y: -190, width: 552, height: 320 }
const MARGIN = 12
/** A knob starts to turn after this many pixels. */
export const LOOSE = 3
/** A finger that holds a button may move this many pixels before the button moves along. */
export const FIRM = 26

export interface BenchHandle {
  /** Adds a part where the pointer is. Returns false when that is outside the bench. */
  drop: (type: PartType, clientX: number, clientY: number) => boolean
  /** With `holes`, a hint has named the place on a board. */
  add: (type: PartType, holes?: number[]) => void
  /** Puts down whatever is selected or half done. */
  rest: () => void
}

export interface BenchProps {
  circuit: Circuit
  sim: Sim
  view: View
  /** The breadboard or circuit board that `circuit` is the drawing of. All edits go there, and connections are only made on the board itself. */
  board?: Circuit
  plan?: Circuit
  /** Parts that come back from the tray as they were. */
  kept?: Part[]
  onEdit?: (c: Circuit) => void
  onOperate?: (c: Circuit) => void
  onInfo: (topic: InfoTopic) => void
  badges?: Record<string, number>
  marked?: string[]
  /** Parts whose loose ends are pointed out. */
  gaps?: string[]
  hint?: Hint
  /** The time bar needs room at the top. */
  timed?: boolean
  ref?: Ref<BenchHandle>
}

type Gesture =
  | { kind: 'wire'; from: Terminal; start: Point; at: Point; target: Terminal | null; moved: boolean }
  | { kind: 'part'; id: string; grab: Point; start: Point; at: Point; moved: boolean }
  | { kind: 'knob'; id: string; start: Point; moved: boolean }

export function Bench({ circuit, sim, view, onEdit, onOperate, onInfo, badges, marked, gaps, hint, timed, board, plan, kept, ref }: BenchProps) {
  const box = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const size = useSize(box, timed ? recorded(circuit).length : 0)
  const [gesture, now, setGesture] = useGesture<Gesture>()
  const [pending, setPending] = useState<Terminal | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const source = board ?? circuit
  const isSecondTap = useDoubleTap()
  const finger = usePress(source, onOperate)
  const typeOf = (id: string) => circuit.parts.find((p) => p.id === id)?.type

  // The view only changes when something would not fit otherwise, so nothing jumps after a move.
  const settled = useRoutes(circuit)
  const whole = useMemo(() => {
    const usual = fit(STAGE, size, timed)
    const all = circuitBox(circuit.parts, settled, MARGIN - 4)
    return !all || contains(usual.area, all) ? usual : fit(union(STAGE, all), size, timed)
  }, [circuit.parts, settled, size, timed])
  const { free } = whole
  const { scale, viewBox, zoomed, showAll } = useZoom(svg, whole, () => now.current !== null, () => (finger.release(), setGesture(null)))
  const bounds: Box = { x: free.x + MARGIN, y: free.y + MARGIN, width: free.width - 2 * MARGIN, height: free.height - 2 * MARGIN }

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
    rest() {
      showAll()
      setPending(null)
      setSelected(null)
    },
  }))

  function place(type: PartType, at?: Point) {
    let next = board ? (board.pcb ? addToPcb(board, type, undefined, plan, kept) : addToBoard(board, type, undefined, plan)) : addPart(circuit, type, at?.x ?? 0, at?.y ?? -140, bounds, kept)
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

  const distanceTo = (p: Point, t: Terminal) => {
    const at = terminalPosition(circuit, t)!
    return Math.hypot(at.x - p.x, at.y - p.y)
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
  useScrollGuard(svg, (x, y) => {
    const p = toLocal(x, y)
    return !!partAt(p) || (!board && (!!nearestPin(p, pinReach) || !!wireAt(p)))
  })

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return
    const p = toLocal(e.clientX, e.clientY)
    if (now.current) return
    svg.current!.setPointerCapture(e.pointerId)
    const part = partAt(p)
    // The knob comes first, even close to the contacts.
    if (part?.type === 'potentiometer' && onKnob(toPart(part, p), view)) {
      setPending(null)
      setGesture({ kind: 'knob', id: part.id, start: p, moved: false })
      return
    }
    const hinted = hint?.kind === 'wire' && !board ? hint.id : null
    const isHinted = !!hinted && isShown(p, openSpot(hinted), scale)
    const pin = board || isHinted || (hinted && wireAt(p) === hinted && !nearestPin(p, pinReach / 2)) ? null : nearestPin(p, pinReach)
    // On a small screen, all of a part is within reach of its contacts. Its middle still means the part.
    if (pin && !(part && distanceTo(p, pin) > Math.hypot(part.x - p.x, part.y - p.y))) {
      setSelected(null)
      setGesture({ kind: 'wire', from: pin, start: p, at: p, target: null, moved: false })
      return
    }
    if (part && !isHinted) {
      if (part.type === 'button') finger.press(part.id)
      setGesture({ kind: 'part', id: part.id, grab: { x: p.x - part.x, y: p.y - part.y }, start: p, at: { x: part.x, y: part.y }, moved: false })
      return
    }
    setPending(null)
    const wire = isHinted ? hinted : board ? null : wireAt(p)
    if (wire && isSecondTap(wire)) remove(wire)
    else setSelected(wire)
  }

  function turn(id: string, p: Point) {
    const part = circuit.parts.find((q) => q.id === id)
    const next = part ? turnTowards(source, id, toPart(part, p), view) : source
    if (next !== source) onOperate?.(next)
  }

  function onPointerMove(e: PointerEvent) {
    const gesture = now.current
    if (!gesture) return
    const p = toLocal(e.clientX, e.clientY)
    const slack = gesture.kind === 'knob' ? LOOSE : gesture.kind === 'part' && typeOf(gesture.id) === 'button' ? FIRM : 8
    const moved = gesture.moved || Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > slack / scale
    if (gesture.kind === 'knob') {
      if (moved) turn(gesture.id, p)
      setGesture({ ...gesture, moved })
      return
    }
    if (moved) finger.release()
    if (gesture.kind === 'wire') {
      setGesture({ ...gesture, at: p, moved, target: nearestPin(p, 48, (t) => canConnect(circuit, gesture.from, t)) })
    } else {
      setGesture({ ...gesture, at: { x: p.x - gesture.grab.x, y: p.y - gesture.grab.y }, moved })
    }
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
    // What is operated with taps is meant to be tapped quickly, so two taps never remove it.
    const next = tap(source, id)
    if (next) onOperate?.(next)
    else if (typeOf(id) !== 'button' && isSecondTap(id)) remove(id)
  }

  function remove(id: string) {
    setSelected(null)
    edit(circuit.wires.some((w) => w.id === id) ? removeWire(circuit, id) : (source.pcb ? takeOff : removePart)(source, id))
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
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
    const sign = pinNames[part.type]?.[t.pin] ?? (isPolar(part.type) ? (t.pin === 0 ? '+' : '−') : String(t.pin + 1))
    return `${partText[part.type].name} ${badges?.[part.id] ?? ''} ${sign} ${ui.pin}`
  }

  const from = gesture?.kind === 'wire' && gesture.moved ? gesture.from : pending
  const fromAt = from && terminalPosition(circuit, from)
  const target = gesture?.kind === 'wire' && gesture.moved ? gesture.target : null
  const targetAt = target && terminalPosition(circuit, target)
  const loose = gesture?.kind === 'wire' && gesture.moved ? (targetAt ?? gesture.at) : null

  /** Where a finger hits this wire and nothing else. */
  const openSpot = (wireId: string): Point | null => {
    const path = routes.paths[wireId]
    if (!path) return null
    const others = circuit.wires.filter((w) => w.id !== wireId && routes.paths[w.id]).map((w) => routes.paths[w.id])
    const pins = circuit.parts.flatMap((part) => pinsOf(part).map((t) => pinPosition(part, t.pin)))
    let best = { x: 0, y: 0, room: -1 }
    path.slice(1).forEach((b, i) => {
      const a = path[i]
      const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10))
      for (let s = 0; s <= steps; s++) {
        const p = { x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps }
        const room = partAt(p) ? 0 : Math.min(...pins.map((pin) => Math.hypot(pin.x - p.x, pin.y - p.y)), ...others.map((other) => distanceToPath(p, other)))
        if (room > best.room) best = { ...p, room }
      }
    })
    return best
  }

  return (
    <div className={`bench ${view}${board?.pcb && plan ? ' nets' : ''}`} ref={box} tabIndex={-1} onKeyDown={onKeyDown}>
      <svg
        ref={svg} viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`} role="group" aria-label={ui.workspace}
        className={gesture?.kind === 'part' && gesture.moved ? 'dragging' : ''}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => (finger.release(), setGesture(null))}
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

        {gaps && looseTerminals(circuit).filter((t) => gaps.includes(t.part)).map((t) => {
          const at = terminalPosition(circuit, t)
          return at && <circle key={`${t.part}${t.pin}`} className="gap" cx={at.x} cy={at.y} r="18" />
        })}

        {!gesture && !pending && !selected && hint && <HintHand hint={hint} circuit={circuit} openSpot={openSpot} />}

        {/* Pointers are handled on the whole bench. These targets serve the keyboard and screen readers. */}
        <g className="keys">
          {circuit.parts.map((p) => {
            const h = halfExtents(p)
            return (
              <rect
                key={p.id} x={p.x - h.x} y={p.y - h.y} width={2 * h.x} height={2 * h.y} rx="16" tabIndex={0} role="button"
                aria-label={`${partText[p.type].name} ${badges?.[p.id] ?? ''} ${stateOf(p, sim)}`} aria-pressed={p.type === 'switch' || p.type === 'button' ? !!p.closed : undefined}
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
      </svg>
      {zoomed && <ShowAll onClick={showAll} />}

      {!gesture && selectedPart && (
        <Toolbar>
          <PartTools circuit={source} part={selectedPart} onEdit={edit} onOperate={onOperate} />
          <Tool label={ui.rotate} onClick={() => edit(rotatePart(source, selectedPart.id, bounds))}><Rotate /></Tool>
          <Tool label={ui.remove} onClick={() => remove(selectedPart.id)}><Trash /></Tool>
          <Tool label={ui.about} onClick={() => onInfo(selectedPart.type)}><Question /></Tool>
        </Toolbar>
      )}
      {!gesture && selectedWire && (
        <Toolbar>
          <Tool label={ui.cut} onClick={() => remove(selectedWire.id)}><Scissors /></Tool>
          <Tool label={ui.about} onClick={() => onInfo('wire')}><Question /></Tool>
        </Toolbar>
      )}
    </div>
  )
}

function HintHand({ hint, circuit, openSpot }: { hint: Hint; circuit: Circuit; openSpot: (id: string) => Point | null }) {
  if (hint.kind === 'wire') return <TapHand at={openSpot(hint.id)} />
  if (hint.kind === 'part') return <TapHand at={circuit.parts.find((p) => p.id === hint.id)} />
  if (hint.kind !== 'connect') return null
  const a = terminalPosition(circuit, { part: hint.from[0], pin: hint.from[1] })
  const b = terminalPosition(circuit, { part: hint.to[0], pin: hint.to[1] })
  if (!a || !b) return null
  return <PullHand a={a} b={b} />
}

/** A hand that points at something to press. */
export const TapHand = ({ at }: { at?: Point | null }) => at && <g className="hand tap" transform={`translate(${at.x} ${at.y})`}><g><Hand /></g></g>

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
