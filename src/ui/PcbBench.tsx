import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { toggleSwitch } from '../circuit/edit'
import {
  addToPcb, checkPcb, cut, draw, extend, hasMetal, moveOnPcb, nearestPoint, neighbour, netAt, PITCH, pointAt, positionOf, runThrough, takeOff, turnOnPcb,
} from '../circuit/pcb'
import { isTimed, partSim, simulate, type Sim } from '../circuit/simulate'
import type { Circuit, PartType, Pcb, Point } from '../circuit/types'
import { formatValue } from '../parts/art'
import { partText, ui } from '../texts'
import { PullHand } from './Bench'
import { Question, Rotate, Scissors, Trash } from './Icons'
import { copperPath, PcbLayers, placementOn, regionOf } from './PcbView'
import { Backdrop, fit, PartTools, Tool, useSize, type Size } from './stage'
import { useDoubleTap } from './useDoubleTap'
import { useGesture } from './useGesture'
import type { WorkbenchProps } from './Workbench'

const MAX_SCALE = 2.6
/** Grid steps smaller than this many pixels are hard to hit, so the board also uses the room of the toolbar. */
const SMALL_STEP = 26

function fitBoard(b: Pcb, size: Size, timed?: boolean) {
  const best = fit(regionOf(b), size, timed, undefined, MAX_SCALE)
  return best.scale * PITCH < SMALL_STEP ? fit(regionOf(b), size, timed, 14, MAX_SCALE) : best
}

/** On small phones the bench gets as high as a board that fills the width needs, and the page scrolls. */
export const roomFor = (b: Pcb, timed: boolean) => {
  const { width, height } = regionOf(b)
  return { '--room': `calc(${(100 * height / width).toFixed(1)}vw + ${timed ? 122 : 74}px)` } as React.CSSProperties
}

/** A line between two taps goes around everything in its way if there is any way at all. */
const FAR = 60

type Gesture =
  | { kind: 'line'; path: number[]; start: Point; moved: boolean }
  | { kind: 'part'; id: string; start: Point; at: Point; moved: boolean }

export function PcbBench({ circuit, sim, side, plan, onEdit, onOperate, onInfo, badges, marked, gaps, hint, timed, onNet, ref }: WorkbenchProps) {
  const b = circuit.pcb!
  const box = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const size = useSize(box)
  const { scale, viewBox } = useMemo(() => fitBoard(b, size, timed), [b.cols, b.rows, size, timed])
  const [gesture, now, setGesture] = useGesture<Gesture>()
  /** A line that is drawn with single taps or with the arrow keys. */
  const [pen, setPen] = useState<number[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [cursor, setCursor] = useState(() => pointAt(b, 0, 0))
  const isSecondTap = useDoubleTap()

  const before = useMemo(() => (plan ? checkPcb(circuit, plan) : null), [circuit, plan])
  const line = gesture?.kind === 'line' && gesture.moved ? gesture.path : pen
  const dragged = gesture?.kind === 'part' && gesture.moved ? gesture : null
  const shown = useMemo(() => {
    if (dragged) return moveOnPcb(circuit, dragged.id, dragged.at.x - dragged.start.x, dragged.at.y - dragged.start.y)
    return line ? draw(circuit, side, line) : circuit
  }, [circuit, side, dragged, line])
  const check = useMemo(() => (plan && shown !== circuit ? checkPcb(shown, plan) : before), [shown, plan, before])
  // What a line does shows up while it is drawn, before the finger lets go.
  const visible = useMemo<Sim>(() => {
    if (shown === circuit) return sim
    if (!isTimed(circuit)) return simulate(shown)
    return dragged ? { ...sim, wires: {}, parts: Object.fromEntries(circuit.parts.map((p) => [p.id, { ...partSim(sim, p.id), current: 0 }])) } : sim
  }, [shown, circuit, sim, dragged])

  const selectedPart = shown.parts.find((p) => p.id === selected)
  const selectedRun = shown.wires.find((w) => w.id === selected)

  const toLocal = (clientX: number, clientY: number): Point => {
    const r = svg.current!.getBoundingClientRect()
    return { x: viewBox.x + (clientX - r.left) / scale, y: viewBox.y + (clientY - r.top) / scale }
  }

  const edit = (next: Circuit) => {
    setPen(null)
    if (next !== circuit) onEdit?.(next)
  }

  function place(type: PartType, at?: Point) {
    const next = addToPcb(circuit, type, at, plan)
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
    add: (type) => place(type),
  }))

  const isPad = (point: number) => circuit.parts.some((p) => p.pads!.includes(point))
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
      const { body, half } = placementOn(b, part)
      return Math.abs(p.x - body.x) <= half.x + 2 && Math.abs(p.y - body.y) <= half.y + 2
    })

  /** The pad or copper that a pointer means. */
  function metalAt(p: Point): number | null {
    const point = nearestPoint(b, p)
    const far = distanceTo(p, point)
    if (isPad(point) && far <= Math.max(11, 14 / scale)) return point
    if (bodyAt(p)) return null
    return far <= Math.max(13, 18 / scale) && hasMetal(circuit, side, point) ? point : null
  }

  // Where the page scrolls, a finger on the bare board moves it. On parts and copper it must not.
  const grabs = (p: Point) => metalAt(p) !== null || !!bodyAt(p)
  const latest = useRef({ grabs, toLocal })
  latest.current = { grabs, toLocal }
  useLayoutEffect(() => {
    const el = svg.current!
    const onTouch = (e: TouchEvent) => {
      const { grabs, toLocal } = latest.current
      if (grabs(toLocal(e.touches[0].clientX, e.touches[0].clientY))) e.preventDefault()
    }
    el.addEventListener('touchstart', onTouch, { passive: false })
    return () => el.removeEventListener('touchstart', onTouch)
  }, [])

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || now.current) return
    const p = toLocal(e.clientX, e.clientY)
    svg.current!.setPointerCapture(e.pointerId)
    setHover(null)
    const metal = metalAt(p)
    if (metal !== null) {
      setGesture({ kind: 'line', path: [metal], start: p, moved: false })
      return
    }
    const body = bodyAt(p)
    if (body) {
      setGesture({ kind: 'part', id: body.id, start: p, at: p, moved: false })
      return
    }
    const point = nearestPoint(b, p)
    if (pen && distanceTo(p, point) < 14) tapPoint(point)
    else setPen(null)
    setSelected(null)
  }

  function onPointerMove(e: PointerEvent) {
    const gesture = now.current
    const p = toLocal(e.clientX, e.clientY)
    if (!gesture) {
      if (e.pointerType === 'mouse') setHover(metalAt(p))
      return
    }
    const moved = gesture.moved || Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > 8 / scale
    if (gesture.kind === 'part') {
      setGesture({ ...gesture, at: p, moved })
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
    setGesture(null)
    if (gesture.kind === 'part') {
      if (gesture.moved) {
        edit(moveOnPcb(circuit, gesture.id, gesture.at.x - gesture.start.x, gesture.at.y - gesture.start.y))
        setSelected(gesture.id)
      } else tapPart(gesture.id)
    } else if (gesture.moved) edit(draw(circuit, side, gesture.path))
    else tapPoint(gesture.path[0])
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
    } else if (isSecondTap(run.id)) remove(run.id)
    else setSelected(run.id)
  }

  const isSwitch = (id: string) => circuit.parts.find((p) => p.id === id)?.type === 'switch'

  function tapPart(id: string) {
    setPen(null)
    setSelected(id)
    // A switch is meant to be flipped back and forth quickly, so two taps never remove it.
    if (isSwitch(id)) onOperate?.(toggleSwitch(circuit, id))
    else if (isSecondTap(id)) remove(id)
  }

  function remove(id: string) {
    setSelected(null)
    edit(circuit.wires.some((w) => w.id === id) ? cut(circuit, id) : takeOff(circuit, id))
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') {
      setPen(null)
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
    if (pen && pen.length > 1) edit(draw(circuit, side, pen))
    else tapPoint(cursor)
  }

  const contents = (point: number) => {
    const part = circuit.parts.find((p) => p.pads!.includes(point))
    if (part) return `${partText[part.type].name} ${part.pads!.indexOf(point) === 0 ? '+' : '−'}`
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
  const hinted = hint?.kind === 'draw' ? [hint.from, hint.to].map(([col, row]) => positionOf(b, pointAt(b, col, row))) : null

  return (
    <div className="bench picture on-board on-pcb" ref={box} tabIndex={-1} onKeyDown={onKeyDown}>
      <svg
        ref={svg} viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`} role="group" aria-label={partText.pcb.name}
        className={dragged ? 'dragging' : ''}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => setGesture(null)} onPointerLeave={() => setHover(null)}
      >
        <Backdrop box={viewBox} view="picture" />
        <PcbLayers circuit={shown} sim={visible} side={side} check={check} selected={selected} badges={badges} marked={marked} gaps={!!gaps} parts={side === 1 || line ? 'faint' : 'solid'} />

        {partners.map((point) => <circle key={point} className="partner" {...at(point)} r="13" />)}
        {line && line.length > 1 && <path className="drawn" d={copperPath(b, line)} />}
        {line && [line[0], line[line.length - 1]].map((point, i) => <circle key={i} className="picked" {...at(point)} r="13" />)}
        {!line && hover !== null && <circle className="picked" {...at(hover)} r="13" />}
        {!gesture && !pen && !selected && hinted && <PullHand a={hinted[0]} b={hinted[1]} size={13} />}

        {/* Pointers are handled on the whole board. These targets serve the keyboard and screen readers. */}
        <g className="keys">
          {circuit.parts.map((p) => {
            const { body, half } = placementOn(b, p)
            const state = p.type === 'switch' ? (p.closed ? '●' : '○') : formatValue(p)
            return (
              <rect
                key={p.id} x={body.x - half.x} y={body.y - half.y} width={2 * half.x} height={2 * half.y} rx="8" tabIndex={0} role="button"
                aria-label={`${partText[p.type].name} ${badges?.[p.id] ?? ''} ${state} ${p.pads!.map(nameOf).join('; ')}`} aria-pressed={p.type === 'switch' ? !!p.closed : undefined}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && setSelected(p.id)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  tapPart(p.id)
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
      <p className="unseen" role="status">{hover === cursor ? `${nameOf(cursor)} ${contents(cursor)}` : ''}</p>

      {!gesture && selectedPart && (
        <div className="toolbar" role="toolbar">
          <PartTools circuit={circuit} part={selectedPart} onEdit={edit} onOperate={onOperate} />
          {selectedPart.type !== 'battery' && <Tool label={ui.rotate} onClick={() => edit(turnOnPcb(circuit, selectedPart.id))}><Rotate /></Tool>}
          <Tool label={ui.remove} onClick={() => remove(selectedPart.id)}><Trash /></Tool>
          <Tool label={ui.about} onClick={() => onInfo(selectedPart.type)}><Question /></Tool>
        </div>
      )}
      {!gesture && selectedRun && (
        <div className="toolbar" role="toolbar">
          <Tool label={ui.cutLine} onClick={() => remove(selectedRun.id)}><Scissors /></Tool>
          <Tool label={ui.about} onClick={() => onInfo('pcb')}><Question /></Tool>
        </div>
      )}
    </div>
  )
}
