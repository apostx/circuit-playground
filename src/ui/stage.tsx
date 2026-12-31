import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { flipPart, nextTint, setHeat, setMode, setShine, setSun, stepValue, toggleBulb, turnKnob, valueOf } from '../circuit/edit'
import { halfExtents, type Box } from '../circuit/geometry'
import { readingOf } from '../circuit/meter'
import type { Routes } from '../circuit/router'
import { partSim, type Sim } from '../circuit/simulate'
import { setLean } from '../circuit/tilt'
import { isPolar, SEGMENTS, SIGNS, type Circuit, type Part, type Tint, type Point } from '../circuit/types'
import { leanText, showsText, ui } from '../texts'
import { formatValue, tintClass, type View } from '../parts/art'
import { Flame, Flip, Frame, LeanLeft, LeanRight, Minus, Moon, Phone, Plus, Snow, Sun, Unscrew } from './Icons'
import { canFollow, followDevice, useFollowing } from './deviceLean'

const MAX_SCALE = 1.7

export const contains = (a: Box, b: Box) =>
  b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height

export function union(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y }
}

/** The space that a circuit takes up with its wires, or null for an empty one. */
/** On a small screen, many things are within reach of one finger. The one that the hand of a hint points at comes first. */
export const isShown = (p: Point, hand: Point | null | undefined, scale: number) => !!hand && Math.hypot(hand.x - p.x, hand.y - p.y) <= Math.max(9, 14 / scale)

export function circuitBox(parts: Part[], routes: Routes, margin: number): Box | null {
  const around = (x: number, y: number, w: number, h: number): Box => ({ x: x - w, y: y - h, width: 2 * w, height: 2 * h })
  const boxes = parts.map((p) => {
    const h = halfExtents(p, true)
    return around(p.x, p.y, h.x + margin, h.y + margin)
  })
  if (boxes.length === 0) return null
  return [...boxes, ...Object.values(routes.paths).flat().map((p) => around(p.x, p.y, 8, 8))].reduce(union)
}

export interface Size {
  w: number
  h: number
  /** The strip on the left that the goal card covers. */
  inset: number
  /** How far down the controls for time reach, below the buttons at the top. */
  bar: number
}

// Pixels kept free for the buttons above and the toolbar below.
const TOP = 60
const BOTTOM = 72
const SHORT_BENCH = 400
/** How far the controls for time reach into the bench. */
const TIME_BAR = 276

/** Fits a region into the clear part of the bench. `area` is that clear part in circuit units, and `free` is where new parts may go. */
export function fit(region: Box, size: Size, timed = false, bottom = BOTTOM, maxScale = MAX_SCALE) {
  const w = size.w - size.inset
  const squeeze = Math.min(1, size.h / SHORT_BENCH)
  const below = (top: number) => {
    const h = Math.max(80, size.h - top - bottom * squeeze)
    return { top, h, scale: Math.min(w / region.width, h / region.height, maxScale) }
  }
  // Short benches are used up to the top, because the buttons leave gaps to look through.
  // The time bar covers everything below it, so the circuit has to fit next to it or start lower.
  const high = below(TOP * squeeze)
  const { top, h, scale } = timed && (w - region.width * high.scale) / 2 < TIME_BAR ? below(TOP + size.bar) : high
  // New parts never land under the buttons.
  const lost = TOP + (timed ? size.bar : 0) - top
  const area: Box = {
    x: region.x + region.width / 2 - w / scale / 2,
    y: region.y + region.height / 2 - h / scale / 2,
    width: w / scale,
    height: h / scale,
  }
  const viewBox: Box = { x: area.x - size.inset / scale, y: area.y - top / scale, width: size.w / scale, height: size.h / scale }
  const free: Box = { ...area, y: area.y + lost / scale, height: area.height - lost / scale }
  return { scale, area, free, viewBox }
}

/** On small phones the bench gets as high as a board that fills the width needs, and the page scrolls. */
export const roomFor = ({ width, height }: Box, timed: boolean, measures: boolean) =>
  ({ '--room': `calc(${(100 * height / width).toFixed(1)}vw + ${74 + (timed ? (measures ? 80 : 48) : 0) + (measures ? 58 : 0)}px)` }) as React.CSSProperties

/** Follows the size of the bench on screen. With `curves` of multimeters, the controls for time are higher. */
export function useSize(box: RefObject<HTMLDivElement | null>, curves = 0): Size {
  const [size, setSize] = useState<Size>({ w: 800, h: 560, inset: 0, bar: 0 })
  // Measured before the first paint, so the bench never flashes at a wrong size.
  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => {
      const style = getComputedStyle(el)
      const pixels = (name: string) => parseFloat(style.getPropertyValue(name)) || 0
      setSize({ w: Math.max(1, el.clientWidth), h: Math.max(1, el.clientHeight), inset: pixels('--inset'), bar: pixels('--time-bar') })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [box, curves])
  return size
}

/** Where the last tap ended. */
const tapped = { x: -1, y: -1 }
if (typeof addEventListener === 'function') addEventListener('pointerup', (e) => Object.assign(tapped, { x: e.clientX, y: e.clientY }), true)

/** The way back from an enlarged bench. */
export const ShowAll = ({ onClick }: { onClick: () => void }) =>
  <button type="button" className="round show-all" aria-label={ui.showAll} title={ui.showAll} onClick={onClick}><Frame /></button>

/** The tools for whatever is selected. When they appear right where somebody has just tapped, a second quick tap goes through them. */
export function Toolbar({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const { left, right, top, bottom } = bar.current!.getBoundingClientRect()
    if (tapped.x >= left && tapped.x <= right && tapped.y >= top && tapped.y <= bottom) bar.current!.classList.add('under')
  }, [])
  return <div ref={bar} className="toolbar" role="toolbar">{children}</div>
}

/** The label of the tool that a hint is about. */
export const Hinted = createContext<string | null>(null)

export function Tool({ label, children, onClick, disabled, pressed }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  const hinted = useContext(Hinted) === label
  return <button type="button" className={hinted ? 'hinted' : undefined} aria-label={label} title={label} onClick={onClick} disabled={disabled} aria-pressed={pressed}>{children}</button>
}

export function Backdrop({ box, view }: { box: Box; view: View }) {
  const picture = view === 'picture'
  return (
    <>
      <defs>
        <pattern id={`grid-${view}`} width={picture ? 40 : 20} height={picture ? 40 : 20} patternUnits="userSpaceOnUse">
          {picture ? <circle cx="20" cy="20" r="2" fill="var(--dot)" /> : <path d="M20 0H0V20" fill="none" stroke="var(--rule)" strokeWidth="1.2" />}
        </pattern>
      </defs>
      <rect x={box.x} y={box.y} width={box.width} height={box.height} fill={picture ? 'var(--canvas)' : 'var(--paper)'} />
      <rect x={box.x} y={box.y} width={box.width} height={box.height} fill={`url(#grid-${view})`} />
    </>
  )
}

/** The digit or letter that a number display shows, or the names of its bars. */
function signOf(segments: number[]): string {
  const lit = SEGMENTS.filter((_, i) => segments[i] >= 0.035).join('')
  return Object.keys(SIGNS).find((sign) => SIGNS[sign] === lit) ?? lit
}

/** What a screen reader says about a part after its name. */
export function stateOf(part: Part, sim: Sim): string {
  if (part.type === 'switch' || part.type === 'button') return part.closed ? '●' : '○'
  if (part.type === 'meter') return readingOf(part, partSim(sim, part.id))
  if (part.type === 'display') return showsText(signOf(partSim(sim, part.id).segments))
  if (part.type === 'timer') return partSim(sim, part.id).pulled ? ui.on : ui.off
  if (part.type === 'tilt') return `${partSim(sim, part.id).ball === 1 ? '●' : '○'} ${leaning(part.lean!)}`
  if (part.type === 'thermistor') return `${formatValue(part)} ${degrees(part.heat!)}`
  const share = part.type === 'potentiometer' ? part.knob : part.shine
  return share === undefined ? formatValue(part) : `${formatValue(part)} ${percent(share)}`
}

const leaning = (lean: number) => leanText[lean < -0.3 ? 'left' : lean > 0.3 ? 'right' : 'level']
const percent = (share: number) => `${Math.round(100 * share)} %`
const degrees = (heat: number) => `${Math.round(100 * heat)} °C`

function Slider({ value, label, spoken = percent, onSlide }: { value: number; label: string; spoken?: (value: number) => string; onSlide: (to: number) => void }) {
  const hinted = useContext(Hinted) === label
  return (
    <input
      type="range" className={`slider${hinted ? ' hinted' : ''}`} min="0" max="100" value={Math.round(100 * value)} aria-label={label} aria-valuetext={spoken(value)}
      onChange={(e) => onSlide(Number(e.target.value) / 100)}
      // On the bench the arrow keys move parts.
      onKeyDown={(e) => e.key.startsWith('Arrow') && e.stopPropagation()}
    />
  )
}

/** For the keyboard, and for everyone who finds the knob itself too small. */
export const KnobSlider = ({ part, onTurn }: { part: Part; onTurn: (knob: number) => void }) =>
  <Slider value={part.knob!} label={ui.turnKnob} onSlide={onTurn} />

/** A tap on a light sensor changes between dark and bright. This is for everything in between. */
export const ShineSlider = ({ part, onShine }: { part: Part; onShine: (shine: number) => void }) =>
  <span className="shine"><Moon /><Slider value={part.shine!} label={ui.shine} onSlide={onShine} /><Sun /></span>

/** The same for the heat. */
export const HeatSlider = ({ part, onHeat }: { part: Part; onHeat: (heat: number) => void }) =>
  <span className="shine heat"><Snow /><Slider value={part.heat!} label={ui.heat} spoken={degrees} onSlide={onHeat} /><Flame /></span>

/** A tap makes everything lean to one side, then to the other. This is for everything in between. */
export const LeanSlider = ({ lean, onLean }: { lean: number; onLean: (lean: number) => void }) =>
  <span className="shine lean"><LeanLeft /><Slider value={(lean + 1) / 2} label={ui.lean} spoken={(share) => leaning(2 * share - 1)} onSlide={(share) => onLean(2 * share - 1)} /><LeanRight /></span>

/** The same button on the card that explains the part. */
export function FollowButton() {
  const on = useFollowing()
  return canFollow() ? <button type="button" className="chunky" aria-label={ui.follow} title={ui.follow} aria-pressed={on} onClick={() => void followDevice(!on)}><Phone /></button> : null
}

/** Lets everything lean with the phone or tablet itself. */
function FollowTool() {
  const on = useFollowing()
  return canFollow() ? <Tool label={ui.follow} pressed={on} onClick={() => void followDevice(!on)}><Phone /></Tool> : null
}

/** In free play, everything about a part can be changed. In a level, the color of an LED belongs to the problem. */
export const Free = createContext(false)

export const Swatch = ({ tint }: { tint?: Tint }) => <span className={`swatch ${tintClass(tint) ?? ''}`} />

/** Everything one can change on the part itself, the same on every kind of bench. */
export function PartTools({ circuit, part, onEdit, onOperate }: { circuit: Circuit; part: Part; onEdit: (c: Circuit) => void; onOperate?: (c: Circuit) => void }) {
  const value = valueOf(part)
  const free = useContext(Free)
  return (
    <>
      {free && part.type === 'led' && <Tool label={ui.recolor} onClick={() => onEdit(nextTint(circuit, part.id))}><Swatch tint={part.tint} /></Tool>}
      {value && (
        <>
          <Tool label={ui.less} disabled={value.value === value.values[0]} onClick={() => onEdit(stepValue(circuit, part.id, -1))}><Minus /></Tool>
          <output translate="no">{formatValue(part)}</output>
          <Tool label={ui.more} disabled={value.value === value.values.at(-1)} onClick={() => onEdit(stepValue(circuit, part.id, 1))}><Plus /></Tool>
        </>
      )}
      {part.type === 'potentiometer' && <KnobSlider part={part} onTurn={(knob) => onOperate?.(turnKnob(circuit, part.id, knob))} />}
      {part.type === 'sensor' && <ShineSlider part={part} onShine={(shine) => onOperate?.(setShine(circuit, part.id, shine))} />}
      {part.type === 'solar' && <ShineSlider part={part} onShine={(shine) => onOperate?.(setSun(circuit, shine))} />}
      {part.type === 'tilt' && <LeanSlider lean={part.lean!} onLean={(lean) => onOperate?.(setLean(circuit, lean))} />}
      {part.type === 'tilt' && onOperate && <FollowTool />}
      {part.type === 'thermistor' && <HeatSlider part={part} onHeat={(heat) => onOperate?.(setHeat(circuit, part.id, heat))} />}
      {part.type === 'meter' && (['V', 'A', 'Ω'] as const).map((mode) => (
        <Tool key={mode} label={ui.measure[mode]} pressed={part.mode === mode} onClick={() => onEdit(setMode(circuit, part.id, mode))}><b className="letter" translate="no">{mode}</b></Tool>
      ))}
      {(isPolar(part.type) || (part.type === 'tilt' && !circuit.pcb)) && (
        <Tool label={ui.flip} onClick={() => onEdit(flipPart(circuit, part.id))}><Flip /></Tool>
      )}
      {part.type === 'lamp' && (
        <Tool label={part.out ? ui.screwIn : ui.unscrew} pressed={!!part.out} onClick={() => onOperate?.(toggleBulb(circuit, part.id))}><Unscrew /></Tool>
      )}
    </>
  )
}
