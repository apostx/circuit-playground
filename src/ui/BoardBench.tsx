import { useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import {
  addToBoard, canPlug, isBeside, jump, leadHole, looseHoles, moveOnBoard, nearestHole, plug, turnOnBoard,
} from '../circuit/board'
import { removePart, removeWire, tap } from '../circuit/edit'
import { distanceToPath, type Box } from '../circuit/geometry'
import { COLS, colOf, covered, hole, holeAt, holeName, holePosition, isStiff, PITCH, plugged, ROWS, rowOf, stripOf, type Lead } from '../circuit/holes'
import { recorded } from '../circuit/meter'
import { isTimed, partSim, simulate, type Sim } from '../circuit/simulate'
import type { Circuit, Part, PartType, Point } from '../circuit/types'
import { partText, pinNames, ui } from '../texts'
import { onKnob } from '../parts/knob'
import { turnTowards } from '../parts/turn'
import { FIRM, LOOSE, PullHand, TapHand } from './Bench'
import { BOARD, BoardLayers, jumperCurve, METER_ROOM, placementOf, toPicture, type MeterSide } from './BoardView'
import { Question, Rotate, Trash } from './Icons'
import { Backdrop, fit, isShown, PartTools, ShowAll, stateOf, Tool, Toolbar, useSize } from './stage'
import { useDoubleTap } from './useDoubleTap'
import { useGesture, useScrollGuard } from './useGesture'
import { useZoom } from './useZoom'
import { usePress } from './usePress'
import type { WorkbenchProps } from './Workbench'

/** The board with the battery on its left, room for the wires that arch above it, and a multimeter beside or below it. */
export const boardRegion = (meters?: MeterSide): Box => ({ x: -214, y: -170, width: 374 + (meters === 'right' ? METER_ROOM : 0), height: 330 + (meters === 'below' ? METER_ROOM : 0) })

/** What the learner holds: a leg or wire end that is plugged in, or the start of a new wire. */
type Held = { lead: Lead } | { hole: number }

type Gesture =
  | { kind: 'held'; held: Held; start: Point; grab: Point; at: Point; target: number | null; moved: boolean; wire: string | null }
  | { kind: 'part'; id: string; start: Point; at: Point; moved: boolean }
  | { kind: 'knob'; id: string; start: Point; moved: boolean }

const ownerOf = (lead: Lead) => ('part' in lead ? lead.part : lead.wire)

/** While a leg is in the air no current runs through it. Timed circuits keep their light and only hide the flow. */
function lifted(circuit: Circuit, sim: Sim, owner: string): Sim {
  if (!isTimed(circuit)) return simulate(removeWire(removePart(circuit, owner), owner))
  return { ...sim, wires: {}, parts: Object.fromEntries(circuit.parts.map((p) => [p.id, { ...partSim(sim, p.id), current: 0, middle: 0 }])) }
}

export function BoardBench({ circuit, sim, xray, plan, onEdit, onOperate, onInfo, badges, marked, gaps, hint, timed, ref }: WorkbenchProps) {
  const box = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const size = useSize(box, timed ? recorded(circuit).length : 0)
  const measures = [circuit, plan].some((c) => c?.parts.some((p) => p.type === 'meter'))
  const whole = useMemo(() => {
    // On small screens large holes matter more than keeping the last rows clear of the toolbar.
    const place = (meters?: MeterSide) => {
      const region = boardRegion(meters)
      const roomy = fit(region, size, timed)
      // A multimeter below the board must stay clear of it, because the toolbar turns its knob.
      return { ...(roomy.scale >= 1 || meters === 'below' ? roomy : fit(region, size, timed, 14)), meters: meters ?? 'right' }
    }
    if (!measures) return place()
    const [right, below] = [place('right'), place('below')]
    return below.scale > right.scale ? below : right
  }, [size, timed, measures])
  const [gesture, now, setGesture] = useGesture<Gesture>()
  const { meters } = whole
  const { scale, viewBox, zoomed, showAll } = useZoom(svg, whole, () => now.current !== null, () => (finger.release(), setGesture(null)))
  const [pending, setPending] = useState<Held | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [cursor, setCursor] = useState(hole('a1'))
  const isSecondTap = useDoubleTap()
  const finger = usePress(circuit, onOperate)

  const used = useMemo(() => plugged(circuit), [circuit])
  const under = useMemo(() => covered(circuit), [circuit])
  const from = (held: Held) => ('hole' in held ? held.hole : leadHole(circuit, held.lead)!)
  const fits = (held: Held) => (h: number) => ('hole' in held ? !used.has(h) && !under.has(h) && h !== held.hole : canPlug(circuit, held.lead, h))
  const put = (held: Held, h: number) => ('hole' in held ? jump(circuit, held.hole, h) : plug(circuit, held.lead, h))

  const holding = gesture?.kind === 'held' && gesture.moved ? gesture : null
  const dragged = gesture?.kind === 'part' && gesture.moved ? gesture : null
  const shown = useMemo(() => {
    if (dragged) return moveOnBoard(circuit, dragged.id, dragged.at.x - dragged.start.x, dragged.at.y - dragged.start.y)
    return holding && holding.target !== null ? put(holding.held, holding.target) : circuit
  }, [circuit, dragged, holding])
  const inAir = dragged?.id ?? (holding && 'lead' in holding.held ? ownerOf(holding.held.lead) : null)
  const visible = useMemo(() => (inAir ? lifted(circuit, sim, inAir) : sim), [circuit, sim, inAir])

  const selectedPart = shown.parts.find((p) => p.id === selected)
  const selectedWire = shown.wires.find((w) => w.id === selected)

  const toLocal = (clientX: number, clientY: number): Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: viewBox.x + (clientX - r.left) / scale, y: viewBox.y + (clientY - r.top) / scale }
  }

  const edit = (next: Circuit) => {
    setPending(null)
    if (next !== circuit) onEdit?.(next)
  }

  function place(type: PartType, at?: Point, holes?: number[]) {
    const next = addToBoard(circuit, type, at, plan, holes)
    edit(next)
    if (next !== circuit) setSelected(next.parts.at(-1)!.id)
  }

  useImperativeHandle(ref, () => ({
    drop(type, clientX, clientY) {
      const r = svg.current!.getBoundingClientRect()
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return false
      place(type, toLocal(clientX, clientY))
      box.current!.focus({ preventScroll: true })
      return true
    },
    add: (type, holes) => place(type, undefined, holes),
    rest() {
      showAll()
      setPending(null)
      setSelected(null)
    },
  }))

  /** The free hole meant by a point. An occupied one stands for its strip, where any other hole does the same job. */
  function aim(held: Held, p: Point): number | null {
    if (Math.abs(p.x) > BOARD.x + 24 || Math.abs(p.y) > BOARD.y + 24) return null
    const accept = fits(held)
    const nearest = nearestHole(p, Infinity)!
    if (nearest === from(held)) return null
    if (accept(nearest)) return nearest
    return nearestHole(p, Infinity, (h) => stripOf(h) === stripOf(nearest) && accept(h)) ?? nearestHole(p, Infinity, accept)
  }

  const bodyAt = (p: Point) =>
    circuit.parts.findLast((part) => {
      const { body, half } = placementOf(part, circuit, meters)
      return Math.abs(p.x - body.x) <= half.x + 3 && Math.abs(p.y - body.y) <= half.y + 3
    })

  function wireAt(p: Point): string | null {
    let best: string | null = null
    let bestDistance = Math.max(7, 9 / scale)
    for (const w of circuit.wires) {
      const distance = distanceToPath(p, jumperCurve(holePosition(w.a.pin), holePosition(w.b.pin)).points)
      if (distance < bestDistance) {
        best = w.id
        bestDistance = distance
      }
    }
    return best
  }

  useScrollGuard(svg, (x, y) => {
    const p = toLocal(x, y)
    return (Math.abs(p.x) <= BOARD.x && Math.abs(p.y) <= BOARD.y) || !!bodyAt(p) || !!wireAt(p)
  })

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || now.current) return
    const p = toLocal(e.clientX, e.clientY)
    svg.current!.setPointerCapture(e.pointerId)
    if (hint?.kind === 'wire' && isShown(p, middleOf(hint.id), scale)) return tapWire(hint.id)
    const body = bodyAt(p)
    if (body && grabsKnob(body, p)) {
      setPending(null)
      setGesture({ kind: 'knob', id: body.id, start: p, moved: false })
      return
    }
    // Generous for fingers, but never so far that a lead takes the touch meant for the next hole.
    const tip = nearestHole(p, Math.min(0.95 * PITCH, Math.max(9, 13 / scale)), (h) => used.has(h))
    const lead = tip === null ? undefined : used.get(tip)
    // Legs that cannot be bent move together.
    if (lead && 'part' in lead && isStiff(typeOf(lead.part)!) && !(hint?.kind === 'plug' && holeName(tip!) === hint.from)) {
      setGesture({ kind: 'part', id: lead.part, start: p, at: p, moved: false })
      return
    }
    // The cap of a button is for pressing, even close to its legs, unless a hint asks for one of them.
    const isHinted = hint?.kind === 'plug' && tip !== null && holeName(tip) === hint.from
    if (lead && (!body || isHinted || (ownerOf(lead) === body.id && body.type !== 'button'))) return hold({ lead }, p, null)
    if (body) {
      if (body.type === 'button') finger.press(body.id)
      setGesture({ kind: 'part', id: body.id, start: p, at: p, moved: false })
      return
    }
    const wire = wireAt(p)
    const free = nearestHole(p, 15)
    if (free !== null) return hold({ hole: free }, p, wire)
    tapWire(wire)
  }

  function tapWire(wire: string | null) {
    setPending(null)
    if (wire && isSecondTap(wire)) remove(wire)
    else setSelected(wire)
  }

  function hold(held: Held, p: Point, wire: string | null) {
    const at = holePosition(from(held))
    setHover(null)
    setGesture({ kind: 'held', held, start: p, grab: { x: at.x - p.x, y: at.y - p.y }, at, target: null, moved: false, wire })
  }

  const grabsKnob = (part: Part, p: Point) => part.type === 'potentiometer' && onKnob(toPicture(p, placementOf(part, circuit, meters)), 'picture')

  function turn(id: string, p: Point) {
    const part = circuit.parts.find((q) => q.id === id)
    const next = part ? turnTowards(circuit, id, toPicture(p, placementOf(part, circuit, meters)), 'picture') : circuit
    if (next !== circuit) onOperate?.(next)
  }

  function onPointerMove(e: PointerEvent) {
    const gesture = now.current
    const p = toLocal(e.clientX, e.clientY)
    if (!gesture) {
      if (e.pointerType === 'mouse') setHover(bodyAt(p) ? null : nearestHole(p, 14))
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
    // A finger covers the hole it points at, so what it holds floats a little above it.
    const at = { x: p.x + gesture.grab.x, y: p.y + gesture.grab.y - (e.pointerType === 'touch' ? 26 / scale : 0) }
    setGesture({ ...gesture, at, moved, target: moved ? aim(gesture.held, at) : null })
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
    if (gesture.kind === 'part') {
      if (gesture.moved) {
        edit(moveOnBoard(circuit, gesture.id, gesture.at.x - gesture.start.x, gesture.at.y - gesture.start.y))
        setSelected(gesture.id)
      } else tapPart(gesture.id)
      return
    }
    if (gesture.moved) {
      if (gesture.target !== null) edit(put(gesture.held, gesture.target))
      else setPending(null)
      return
    }
    const { held, wire } = gesture
    const owner = 'lead' in held ? ownerOf(held.lead) : pending ? null : wire
    if (owner && isSecondTap(owner) && !isOperated(owner)) remove(owner)
    else if (wire && !pending) setSelected(wire)
    else tapHole(from(held))
  }

  function tapHole(h: number) {
    if (pending) {
      const target = h === from(pending) ? null : aim(pending, holePosition(h))
      setPending(null)
      if (target !== null) edit(put(pending, target))
      return
    }
    const lead = used.get(h)
    if (lead && 'part' in lead && isStiff(typeOf(lead.part)!)) return tapPart(lead.part)
    setPending(lead ? { lead } : { hole: h })
    setSelected(lead ? ownerOf(lead) : null)
  }

  const typeOf = (id: string) => circuit.parts.find((p) => p.id === id)?.type
  // These are operated with taps, often quickly one after the other, so two taps never remove them.
  const isOperated = (id: string) => ['solar', 'switch', 'button', 'tilt', 'sensor', 'thermistor'].includes(typeOf(id)!)

  function tapPart(id: string) {
    setPending(null)
    setSelected(id)
    const next = tap(circuit, id)
    if (next) onOperate?.(next)
    else if (!isOperated(id) && isSecondTap(id)) remove(id)
  }

  function remove(id: string) {
    setSelected(null)
    edit(circuit.wires.some((w) => w.id === id) ? removeWire(circuit, id) : removePart(circuit, id))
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
    } else if (selectedPart && e.key.toLowerCase() === 'r') edit(turnOnBoard(circuit, selectedPart.id))
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
      const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
      if ((e.target as Element).matches('.cursor')) {
        const row = Math.max(0, Math.min(ROWS - 1, rowOf(cursor) + dy))
        const next = holeAt(row, Math.max(0, Math.min(COLS - 1, colOf(cursor) + dx)))
        setCursor(next)
        setHover(next)
        // A little more than one hole, which also reaches across the trench.
      } else if (selectedPart) edit(moveOnBoard(circuit, selectedPart.id, dx * 24, dy * 24))
    }
  }

  const contents = (h: number) => {
    const lead = used.get(h)
    if (!lead) return ''
    if ('wire' in lead) return partText.wire.name
    const part = circuit.parts.find((p) => p.id === lead.part)!
    return `${partText[part.type].name} ${pinNames[part.type]?.[lead.pin] ?? (lead.pin === 0 ? '+' : '−')}`
  }

  const middleOf = (id: string): Point | undefined => {
    const part = circuit.parts.find((p) => p.id === id)
    if (part) return placementOf(part, circuit, meters).body
    const wire = circuit.wires.find((w) => w.id === id)
    if (!wire) return
    const { points } = jumperCurve(holePosition(wire.a.pin), holePosition(wire.b.pin))
    return points[Math.floor(points.length / 2)]
  }

  const held = holding?.held ?? pending
  const start = held && from(held)
  const target = holding?.target ?? null
  const lit = [start, target, held ? null : hover].filter((h) => h !== null).map(stripOf)
  const rubber = holding && target === null && 'hole' in holding.held ? holding : null
  const at = (p: Point) => ({ cx: p.x, cy: p.y })

  return (
    <div className="bench picture on-board" ref={box} tabIndex={-1} onKeyDown={onKeyDown}>
      <svg
        ref={svg} viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`} role="group" aria-label={partText.board.name}
        className={gesture?.moved ? 'dragging' : ''}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => (finger.release(), setGesture(null))} onPointerLeave={() => setHover(null)}
      >
        <Backdrop box={viewBox} view="picture" />
        <BoardLayers circuit={shown} sim={visible} xray={xray} selected={selected} badges={badges} marked={marked} lit={[...new Set(lit)]} meters={meters} />

        {rubber && <path className="draft" d={`M${holePosition(from(rubber.held)).x} ${holePosition(from(rubber.held)).y}L${rubber.at.x} ${rubber.at.y}`} />}
        {start !== null && !(target !== null && holding && 'lead' in holding.held) && <circle className="picked" {...at(holePosition(start))} r="10" />}
        {target !== null && <circle className="picked" {...at(holePosition(target))} r="10" />}

        {gaps && looseHoles(circuit).filter((h) => gaps.includes(ownerOf(used.get(h)!))).map((h) => <circle key={h} className="gap" {...at(holePosition(h))} r="13" />)}
        {!gesture && !pending && !selected && hint?.kind === 'plug' && <PullHand a={holePosition(hole(hint.from))} b={holePosition(hole(hint.to))} size={12} />}
        {!gesture && !pending && !selected && (hint?.kind === 'part' || hint?.kind === 'wire') && <TapHand at={middleOf(hint.id)} />}

        {/* Pointers are handled on the whole board. These targets serve the keyboard and screen readers. */}
        <g className="keys">
          {circuit.parts.map((p) => {
            const { body, half } = placementOf(p, circuit, meters)
            return (
              <rect
                key={p.id} x={body.x - half.x} y={body.y - half.y} width={2 * half.x} height={2 * half.y} rx="8" tabIndex={0} role="button"
                aria-label={`${partText[p.type].name} ${badges?.[p.id] ?? ''} ${stateOf(p, sim)} ${p.holes!.map(holeName).join(' ')}`} aria-pressed={p.type === 'switch' || p.type === 'button' ? !!p.closed : undefined}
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
          <circle
            className="cursor" {...at(holePosition(cursor))} r="9" tabIndex={0} role="button" aria-label={`${holeName(cursor)} ${ui.hole} ${contents(cursor)}`}
            onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover(cursor)} onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return
              e.preventDefault()
              tapHole(cursor)
            }}
          />
        </g>
      </svg>
      {zoomed && <ShowAll onClick={showAll} />}
      <p className="unseen" role="status">{hover === cursor ? `${holeName(cursor)} ${contents(cursor)}` : ''}</p>

      {!gesture && selectedPart && (
        <Toolbar>
          <PartTools circuit={circuit} part={selectedPart} onEdit={edit} onOperate={onOperate} />
          {!isBeside(selectedPart.type) && <Tool label={ui.rotate} onClick={() => edit(turnOnBoard(circuit, selectedPart.id))}><Rotate /></Tool>}
          <Tool label={ui.remove} onClick={() => remove(selectedPart.id)}><Trash /></Tool>
          <Tool label={ui.about} onClick={() => onInfo(selectedPart.type)}><Question /></Tool>
        </Toolbar>
      )}
      {!gesture && selectedWire && (
        <Toolbar>
          <Tool label={ui.pull} onClick={() => remove(selectedWire.id)}><Trash /></Tool>
          <Tool label={ui.about} onClick={() => onInfo('wire')}><Question /></Tool>
        </Toolbar>
      )}
    </div>
  )
}
