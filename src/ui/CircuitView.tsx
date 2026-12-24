import { useId, useMemo } from 'react'
import { pinPosition } from '../circuit/geometry'
import { route, type Routes } from '../circuit/router'
import { partSim, simulate, type Sim } from '../circuit/simulate'
import { key, type Circuit, type Part, type Point } from '../circuit/types'
import { glow, PartArt, type View } from '../parts/art'
import { Flow } from './Flow'

const CABLES = ['#5bc8ff', '#ff9fc4', '#c3a6ff', '#ffffff', '#ffb067']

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

export const useSim = (circuit: Circuit): Sim => useMemo(() => simulate(circuit), [circuit])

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
}

export function CircuitLayers({ circuit, sim, routes, view, selected, badges, marked = [] }: Props) {
  const uid = useId()
  const picture = view === 'picture'
  const radius = picture ? 14 : 0
  const plugs = new Map<string, { p: Point; color: string }>()
  for (const w of circuit.wires) {
    const path = routes.paths[w.id]
    if (!path) continue
    plugs.set(key(w.a), { p: path[0], color: CABLES[w.color] })
    plugs.set(key(w.b), { p: path[path.length - 1], color: CABLES[w.color] })
  }

  return (
    <g className={`circuit ${view}`}>
      <defs>
        <radialGradient id={`${uid}warm`}>
          <stop stopColor="#ffd43b" stopOpacity=".85" />
          <stop offset=".45" stopColor="#ffd43b" stopOpacity=".28" />
          <stop offset="1" stopColor="#ffd43b" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}red`}>
          <stop stopColor="#ff5a4d" stopOpacity=".85" />
          <stop offset=".45" stopColor="#ff5a4d" stopOpacity=".28" />
          <stop offset="1" stopColor="#ff5a4d" stopOpacity="0" />
        </radialGradient>
      </defs>

      {circuit.parts.map((p) => {
        const light = glow(partSim(sim, p.id).light)
        if (light === 0) return null
        const r = p.type === 'led' ? 90 : 135
        return (
          <circle
            key={p.id} className="halo" cx={p.x} cy={p.y} r={r} fill={`url(#${uid}${p.type === 'led' ? 'red' : 'warm'})`}
            opacity={Math.min(1, light) * (picture ? 1 : 0.65)} style={{ transform: `scale(${0.55 + 0.45 * light})` }}
          />
        )
      })}

      {circuit.wires.map((w) => {
        const path = routes.paths[w.id]
        if (!path) return null
        const d = pathData(path, radius)
        const { current = 0, hot = false } = sim.wires[w.id] ?? {}
        return (
          <g key={w.id} className={`wire${hot ? ' hot' : ''}${selected === w.id ? ' selected' : ''}${marked.includes(w.id) ? ' marked' : ''}`}>
            <path className="wire-edge" d={d} />
            <path className="wire-core" d={d} style={picture ? { stroke: CABLES[w.color] } : undefined} />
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
        ([0, 1] as const).map((pin) => {
          const id = `${p.id}.${pin}`
          const at = pinPosition(p, pin)
          const plug = plugs.get(id)
          return picture ? (
            <g key={id} className="pin" transform={`translate(${at.x} ${at.y})`}>
              <circle r="11" fill="#d9a65a" stroke="#16263f" strokeWidth="2.5" />
              <circle r="5.5" fill={plug ? plug.color : '#4a3210'} stroke={plug ? '#16263f' : 'none'} strokeWidth="2" />
            </g>
          ) : (
            <circle key={id} className="pin" cx={at.x} cy={at.y} r={plug ? 4 : 6} fill="#fff" stroke="#16263f" strokeWidth={plug ? 2 : 2.5} />
          )
        }),
      )}
    </g>
  )
}

function PartNode({ part, sim, view, selected, marked, badge }: { part: Part; sim: Sim; view: View; selected: boolean; marked: boolean; badge?: number }) {
  const own = partSim(sim, part.id)
  const flowing = part.type !== 'battery' && !(part.type === 'lamp' && part.out)
  const picture = view === 'picture'
  const d = part.type === 'led' && picture ? 'M-60 0H-42V29H-9V12M9 12V19H27V0H60' : 'M-60 0H60'
  return (
    <g transform={`translate(${part.x} ${part.y})`} className={`part ${part.type}${marked ? ' marked' : ''}`}>
      {picture && (
        <rect
          className="part-shadow" x={-50} y={part.type === 'battery' ? -26 : -34} width="100" height={part.type === 'battery' ? 52 : 68} rx="13"
          transform={`translate(4 8) rotate(${part.rot})`}
        />
      )}
      {(selected || marked) && <rect className="part-ring" x={-56} y={-46} width="112" height="92" rx="20" transform={`rotate(${part.rot})`} />}
      <PartArt part={part} sim={own} view={view} flow={flowing ? <Flow d={d} length={part.type === 'led' && picture ? 180 : 120} current={own.current} hot={own.over} /> : undefined} />
      {badge !== undefined && (
        <g className="badge" transform={part.rot === 90 || part.rot === 270 ? 'translate(38 -40)' : 'translate(46 -34)'}>
          <circle r="13" />
          <text y="5.5">{badge}</text>
        </g>
      )}
    </g>
  )
}
