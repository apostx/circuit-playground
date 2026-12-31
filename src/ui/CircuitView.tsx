import { useId, useMemo } from 'react'
import { pinPosition, pinsOf, shapeOf } from '../circuit/geometry'
import { endNode } from '../circuit/holes'
import { route, type Routes } from '../circuit/router'
import { intake, isTimed, partSim, type PartSim, type Sim } from '../circuit/simulate'
import { key, TINTS, type Circuit, type Part, type Point, type Wire } from '../circuit/types'
import { glow, PartArt, tintClass, type View } from '../parts/art'
import { contactAt, SLIDE, TRACK } from '../parts/knob'
import { Flow } from './Flow'
import { metalIn, useVoltColor } from './volts'

/** The last one is for circuit boards only, where every connection needs its own color. */
export const CABLES = ['var(--cable-0)', 'var(--cable-1)', 'var(--cable-2)', 'var(--cable-3)', 'var(--cable-4)', 'var(--cable-5)']

export function pathData(points: Point[], radius: number): string {
  if (points.length < 2) return ''
  let d = `M${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const [a, p, b] = [points[i - 1], points[i], points[i + 1]]
    const before = Math.hypot(p.x - a.x, p.y - a.y)
    const after = Math.hypot(b.x - p.x, b.y - p.y)
    const r = Math.min(radius, before / 2, after / 2)
    if (r < 1) {
      d += `L${p.x} ${p.y}`
      continue
    }
    d += `L${p.x - ((p.x - a.x) / before) * r} ${p.y - ((p.y - a.y) / before) * r}`
    d += `Q${p.x} ${p.y} ${p.x + ((b.x - p.x) / after) * r} ${p.y + ((b.y - p.y) / after) * r}`
  }
  const end = points[points.length - 1]
  return `${d}L${end.x} ${end.y}`
}

const pathLength = (points: Point[]) =>
  points.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.abs(p.x - points[i - 1].x) + Math.abs(p.y - points[i - 1].y)), 0)

function longestSegment(points: Point[]): { p: Point; angle: number } {
  let best = { p: points[0], angle: 0, length: -1 }
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length > best.length) {
      best = { p: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, length }
    }
  }
  return best
}

/** Routes depend only on where parts and wires are, not on switch positions or values. */
export function useRoutes(circuit: Circuit): Routes {
  const shape = JSON.stringify([circuit.parts.map((p) => [p.id, p.x, p.y, p.rot]), circuit.wires.map((w) => [w.id, key(w.a), key(w.b)])])
  return useMemo(() => route(circuit), [shape])
}

interface Props {
  circuit: Circuit
  sim: Sim
  routes: Routes
  view: View
  selected?: string | null
  /** Small numbers that tell equal parts apart. */
  badges?: Record<string, number>
  /** Wires or parts to point at. */
  marked?: string[]
  /** Wires that belong to what the learner is pointing at. */
  lit?: string[]
}

export function CircuitLayers({ circuit, sim, routes, view, selected, badges, marked = [], lit = [] }: Props) {
  const picture = view === 'picture'
  const paint = useVoltColor(sim)
  const colorOf = (w: Wire) => paint?.(endNode(w.a)) ?? CABLES[w.color]
  const radius = picture ? 14 : 0
  const plugs = new Map<string, { p: Point; color: string }>()
  for (const w of circuit.wires) {
    const path = routes.paths[w.id]
    if (!path) continue
    plugs.set(key(w.a), { p: path[0], color: colorOf(w) })
    plugs.set(key(w.b), { p: path[path.length - 1], color: colorOf(w) })
  }

  return (
    <g className={`circuit notranslate ${view}${isTimed(circuit) ? ' live' : ''}${paint ? ' by-volts' : ''}`}>
      <Halos parts={circuit.parts} sim={sim} strength={picture ? 1 : 0.65} />
      {circuit.wires.map((w) => {
        const path = routes.paths[w.id]
        if (!path) return null
        const d = pathData(path, radius)
        const { current = 0, hot = false } = sim.wires[w.id] ?? {}
        return (
          <g key={w.id} style={paint ? metalIn(colorOf(w)) : ({ '--cable': colorOf(w) } as React.CSSProperties)} className={`wire${hot ? ' hot' : ''}${selected === w.id ? ' selected' : ''}${marked.includes(w.id) ? ' marked' : ''}${lit.includes(w.id) ? ' picked-out' : ''}`}>
            <path className="wire-edge" d={d} />
            <path className="wire-core" d={d} />
            {picture && <path className="wire-shine" d={d} />}
            <Flow d={d} length={pathLength(path)} current={current} hot={hot} arrowAt={longestSegment(path)} />
          </g>
        )
      })}

      {routes.junctions.map((p) => (
        <circle key={`${p.x},${p.y}`} className="junction" cx={p.x} cy={p.y} r={picture ? 7 : 6} />
      ))}

      {circuit.parts.map((p) => (
        <PartNode key={p.id} part={p} sim={sim} view={view} selected={selected === p.id} marked={marked.includes(p.id)} badge={badges?.[p.id]} />
      ))}

      {circuit.parts.flatMap((p) =>
        pinsOf(p).map(({ pin }) => {
          const id = `${p.id}.${pin}`
          const at = pinPosition(p, pin)
          const plug = plugs.get(id)
          return picture ? (
            <g key={id} className="pin" transform={`translate(${at.x} ${at.y})`}>
              <circle className="pin-ring" r="11" />
              <circle r={plug ? 6.5 : 5} fill={plug ? plug.color : 'var(--pin-hole)'} />
            </g>
          ) : (
            <circle key={id} className="pin" cx={at.x} cy={at.y} r={plug ? 4 : 6} strokeWidth={plug ? 2 : 2.5} />
          )
        }),
      )}
    </g>
  )
}

export const relayFlow = (own: PartSim, picture: boolean) => (
  <>
    <Flow d={picture ? 'M-80 40H-40M40 40H80' : 'M-80 40H-26M26 40H80'} length={picture ? 80 : 108} current={own.current} />
    {!own.rattling && <Flow d={own.pulled ? 'M-80-40H-50L50 0H80' : 'M-80-40H80'} length={own.pulled ? 168 : 160} current={own.contact} />}
  </>
)

/** The small current joins the large one on its way out. */
const transistorFlow = (own: PartSim, picture: boolean) => (
  <>
    <Flow d={picture ? 'M20-60V6' : 'M20-60V-24L-6-9V9'} length={picture ? 66 : 84} current={own.current} hot={own.over} />
    <Flow d={picture ? 'M-60 0H-8' : 'M-60 0H-6'} length={53} current={own.middle} hot={own.over} />
    <Flow d={picture ? 'M20 6V60' : 'M-6 9L20 24V60'} length={picture ? 54 : 66} current={own.current + own.middle} hot={own.over} />
  </>
)

/** From both ends of the resistor to the contact, and from there out through the middle leg. */
export function knobFlow(part: Part, own: PartSim, picture: boolean) {
  const { knob = 0.5 } = part
  const [first, middle, last] = intake(part, own)
  const { x, y } = contactAt(knob)
  const slide = SLIDE * (2 * knob - 1)
  const side = (sign: 1 | -1, share: number, current: number) => {
    const d = picture ? `M${sign * 60} 0H${sign * TRACK}${share > 0 ? `A${TRACK} ${TRACK} 0 0 ${sign < 0 ? 1 : 0} ${x} ${y}` : ''}` : `M${sign * 60} 0H${slide}`
    return <Flow d={d} length={picture ? 60 - TRACK + Math.PI * TRACK * share : 60 - sign * slide} current={current} hot={own.over} />
  }
  return (
    <>
      {side(-1, knob, first)}
      {side(1, 1 - knob, last)}
      <Flow d={picture ? `M${x} ${y}L0 0V60` : `M${slide} 0V38H0V60`} length={picture ? TRACK + 60 : 60 + Math.abs(slide)} current={-middle} hot={own.over} />
    </>
  )
}

function PartNode({ part, sim, view, selected, marked, badge }: { part: Part; sim: Sim; view: View; selected: boolean; marked: boolean; badge?: number }) {
  const own = partSim(sim, part.id)
  const flowing = part.type !== 'battery' && part.type !== 'solar' && !(part.type === 'lamp' && part.out)
  const picture = view === 'picture'
  const relay = part.type === 'relay'
  const { body } = shapeOf(part.type)
  const meter = part.type === 'meter'
  const transistor = part.type === 'transistor'
  const knob = part.type === 'potentiometer'
  const [w, h] = part.type === 'display' ? [148, 144] : part.type === 'timer' ? [164, 144] : relay ? [140, 124] : transistor || knob ? [100, 100] : meter ? [128, 128] : [100, part.type === 'battery' ? 52 : 68]
  let flow = undefined
  if (relay) {
    flow = relayFlow(own, picture)
  } else if (transistor) {
    flow = transistorFlow(own, picture)
  } else if (knob) {
    flow = knobFlow(part, own, picture)
  } else if (flowing && part.type !== 'display' && part.type !== 'timer') {
    // Charge gathers on the plates of a capacitor. Nothing crosses the gap.
    const [d, length] = meter ? (picture ? ['M-80 0H-64M64 0H80', 32] : ['M-80 0H-30M30 0H80', 100])
      : part.type === 'led' && picture ? ['M-60 0H-42V29H-9V12M9 12V19H27V0H60', 180]
      : part.type === 'buzzer' && !picture ? ['M-60 0H-38V20H-11V4M11 4V20H38V0H60', 170]
      : part.type === 'motor' && !picture ? ['M-60 0H-26M26 0H60', 68]
      : part.type === 'capacitor' ? (picture ? ['M-60 0H-34M34 0H60', 52] : ['M-60 0H-8M8 0H60', 104]) : ['M-60 0H60', 120]
    flow = <Flow d={d as string} length={length as number} current={own.current} hot={own.over} />
  }
  return (
    <g transform={`translate(${part.x} ${part.y})`} className={`part ${part.type}${marked ? ' marked' : ''}`}>
      {picture && (
        <rect
          className="part-shadow" x={-w / 2} y={-h / 2} width={w} height={h} rx="13"
          transform={`translate(4 8) rotate(${part.rot})`}
        />
      )}
      {picture && part.type !== 'battery' && <rect className="part-edge" x={-w / 2} y={-h / 2} width={w} height={h} rx="16" transform={`translate(0 6) rotate(${part.rot})`} />}
      {(selected || marked) && <rect className="part-ring" x={-body.x - 4} y={-body.y - 4 + (relay ? -2 : 0)} width={2 * body.x + 8} height={2 * body.y + 8 + (relay ? 4 : 0)} rx="20" transform={`rotate(${part.rot})`} />}
      <PartArt part={part} sim={own} view={view} flow={flow} />
      {badge !== undefined && (
        <g className="badge" transform={part.rot === 90 || part.rot === 270 ? 'translate(38 -40)' : 'translate(46 -34)'}>
          <circle r="13" />
          <text y="5.5">{badge}</text>
        </g>
      )}
    </g>
  )
}

/** The light that lamps throw on the bench around them. */
export function Halos({ parts, sim, strength, size = 1, at }: { parts: Part[]; sim: Sim; strength: number; size?: number; at?: (p: Part) => Point }) {
  const uid = useId()
  return (
    <>
      <defs>
        <radialGradient id={`${uid}warm`}>
          <stop stopColor="var(--halo)" stopOpacity=".85" />
          <stop offset=".45" stopColor="var(--halo)" stopOpacity="var(--halo-mid)" />
          <stop offset="1" stopColor="var(--halo)" stopOpacity="0" />
        </radialGradient>
        {TINTS.map((tint) => (
          <radialGradient key={tint} id={uid + tint} className={tintClass(tint)}>
            <stop stopColor="var(--led)" stopOpacity=".85" />
            <stop offset=".45" stopColor="var(--led)" stopOpacity="var(--halo-mid)" />
            <stop offset="1" stopColor="var(--led)" stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>

      {parts.map((p) => {
        const light = glow(partSim(sim, p.id).halo)
        if (light === 0) return null
        const r = (p.type === 'led' ? 90 : 135) * size
        const c = at?.(p) ?? p
        return (
          <circle
            key={p.id} className="halo" cx={c.x} cy={c.y} r={r} fill={`url(#${uid}${p.type === 'led' ? p.tint ?? 'red' : 'warm'})`}
            opacity={Math.min(1, light) * strength} style={{ transform: `scale(${0.55 + 0.45 * light})` }}
          />
        )
      })}
    </>
  )
}
