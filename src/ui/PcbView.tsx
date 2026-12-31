import { middleOf, PITCH, positionOf, runsOf, turnOf, type Check, type Side } from '../circuit/pcb'
import { pinPosition, type Box } from '../circuit/geometry'
import { endNode } from '../circuit/holes'
import { partSim, type Sim } from '../circuit/simulate'
import { isPolar, type Circuit, type Part, type Pcb, type Point } from '../circuit/types'
import { formatValue, PartArt } from '../parts/art'
import { bezier, Body, KNOB_HALF, Leads, METER_HALF, METER_ROOM, meterAt, straight, type MeterSide, type Placement } from './BoardView'
import { CABLES, Halos, relayFlow } from './CircuitView'
import { Flow } from './Flow'
import { metalIn, useVoltColor } from './volts'

/** Bare board around the outermost grid points. */
const RIM = 22
const CORNER = 8
const RELAY_SIZE = 0.5
const BATTERY_ABOVE = 40

export const frameOf = (b: Pcb): Box => {
  const [w, h] = [(b.cols - 1) * PITCH + 2 * RIM, (b.rows - 1) * PITCH + 2 * RIM]
  return { x: -w / 2, y: -h / 2, width: w, height: h }
}

/** The board with room for the battery above it, and for a multimeter on one side. */
export function regionOf(b: Pcb, meters?: MeterSide): Box {
  const { x, y, width, height } = frameOf(b)
  const above = BATTERY_ABOVE + 32
  return { x: x - 6, y: y - above, width: width + 12 + (meters === 'right' ? METER_ROOM : 0), height: height + above + 12 + (meters === 'below' ? METER_ROOM : 0) }
}

/** A probe in the hand of the learner: over a pad it already touches it, elsewhere it is in the air. */
export interface HeldProbe {
  id: string
  pin: number
  at: Point
}

/** The multimeter beside the board, with its probes on their pads. */
function meterOn(b: Pcb, part: Part, side: MeterSide, held?: HeldProbe | null): Placement {
  const { width, height } = frameOf(b)
  const body = side === 'right' ? { x: width / 2 + 12 + METER_HALF, y: 0 } : { x: 0, y: height / 2 + 12 + METER_HALF }
  return meterAt(body, side, part.tips!.map((tip, pin) => (tip >= 0 ? positionOf(b, tip) : held?.id === part.id && held.pin === pin ? held.at : null)))
}

/** The metal tips of both probes. */
export const tipsOf = ([plus, minus]: Placement['leads']): Point[] => [plus.points[0], minus.points.at(-1)!]

/** Where the body of a part stands on its pads. */
export function placementOn(b: Pcb, part: Part, meters: MeterSide = 'right', held?: HeldProbe | null): Placement {
  if (part.type === 'meter') return meterOn(b, part, meters, held)
  const pads = part.pads!.map((p) => positionOf(b, p))
  const [p, q, e] = pads
  const mid = middleOf(b, part.pads!)
  const angle = turnOf(b, part.pads!)
  const upright = angle % 180 === 90
  if (part.type === 'battery') {
    const body = { x: mid.x, y: frameOf(b).y - BATTERY_ABOVE }
    const ends = [{ x: body.x + (p.x < q.x ? -50 : 50), y: body.y }, { x: body.x + (p.x < q.x ? 45 : -45), y: body.y }]
    const cable = (pad: Point, end: Point) => {
      const out = Math.sign(end.x - body.x) * 24
      return [{ x: pad.x, y: pad.y - 34 }, { x: end.x + out, y: end.y + 4 }, end] as const
    }
    const [c1, c2, plus] = cable(p, ends[0])
    const [d1, d2, minus] = cable(q, ends[1])
    return { body, half: { x: 46, y: 25 }, light: body, angle, leads: [bezier(p, c1, c2, plus), bezier(minus, d2, d1, q)] }
  }
  const legs = (reach: number): Placement['leads'] => {
    const [ux, uy] = [Math.sign(q.x - p.x), Math.sign(q.y - p.y)]
    return [straight(p, { x: mid.x - ux * reach, y: mid.y - uy * reach }), straight({ x: mid.x + ux * reach, y: mid.y + uy * reach }, q)]
  }
  switch (part.type) {
    case 'lamp':
      return { body: mid, half: { x: 19, y: 25 }, light: { x: mid.x, y: mid.y + 2 }, angle: 0, leads: legs(6) }
    case 'led':
      return { body: mid, half: { x: 16, y: 18 }, light: { x: mid.x, y: mid.y + 7 }, angle: 0, leads: legs(6) }
    case 'motor':
      return { body: mid, half: { x: 21, y: 21 }, light: mid, angle: 0, leads: legs(6) }
    case 'solar':
      return { body: mid, half: upright ? { x: 20, y: 26 } : { x: 26, y: 20 }, light: mid, angle, leads: legs(16) }
    case 'speaker':
      return { body: mid, half: { x: 20, y: 20 }, light: mid, angle, leads: legs(16) }
    case 'button':
    case 'buzzer':
      return { body: mid, half: { x: 18, y: 18 }, light: mid, angle, leads: legs(16) }
    case 'sensor':
    case 'thermistor':
      return { body: mid, half: upright ? { x: 17, y: 18 } : { x: 18, y: 17 }, light: mid, angle, leads: legs(13) }
    case 'transistor': {
      // Between C and E, moved away from the pad of B so that lines can still reach it.
      const [ux, uy] = [Math.sign(e.x - p.x), Math.sign(e.y - p.y)]
      const body = { x: (p.x + e.x) / 2 + 5 * uy, y: (p.y + e.y) / 2 - 5 * ux }
      const leg = (pad: Point, along: number, across: number) => straight(pad, { x: body.x + ux * along - uy * across, y: body.y + uy * along + ux * across })
      return { body, half: upright ? { x: 15, y: 19 } : { x: 19, y: 15 }, light: body, angle: angle - 90, leads: [leg(p, -14, 4), leg(q, 0, 10), leg(e, 14, 4)] }
    }
    case 'potentiometer': {
      // Behind the ends of the resistor, with the pad of the contact in front of it.
      const [ux, uy] = [Math.sign(e.x - p.x), Math.sign(e.y - p.y)]
      const at = (along: number, across: number) => ({ x: (p.x + e.x) / 2 + ux * along - uy * across, y: (p.y + e.y) / 2 + uy * along + ux * across })
      const body = at(0, -19)
      return { body, half: KNOB_HALF, light: body, angle, label: { x: body.x + 34, y: body.y - (upright ? 18 : 4) }, leads: [straight(p, at(-26, 0)), straight(q, at(0, 8)), straight(e, at(26, 0))] }
    }
    case 'display':
    case 'timer': {
      const [ux, uy] = [Math.sign(q.x - p.x), Math.sign(q.y - p.y)]
      // Every leg goes straight from its pad to the edge of the case.
      const leads = pads.map((pad, i) => straight(pad, { x: pad.x + uy * (i < 4 ? 14 : -14), y: pad.y - ux * (i < 4 ? 14 : -14) }))
      return { body: mid, half: upright ? { x: part.type === 'timer' ? 28 : 50, y: 70 } : { x: 70, y: part.type === 'timer' ? 28 : 50 }, light: mid, angle, leads }
    }
    case 'relay':
      return { body: mid, half: { x: 34, y: 34 }, light: mid, angle, leads: legs(0) }
    default:
      return { body: mid, half: upright ? { x: 14, y: 24 } : { x: 24, y: 14 }, light: mid, angle, leads: legs(part.type === 'switch' || part.type === 'tilt' ? 24 : 20) }
  }
}

/** Copper along the grid with the slanted corners of a real board. */
export function copperPath(b: Pcb, points: number[]): string {
  const spots = points.map((p) => positionOf(b, p))
  let d = `M${spots[0].x} ${spots[0].y}`
  for (let i = 1; i < spots.length - 1; i++) {
    const [a, p, z] = [spots[i - 1], spots[i], spots[i + 1]]
    if ((a.x === p.x && p.x === z.x) || (a.y === p.y && p.y === z.y)) continue
    const near = (to: Point) => `L${p.x + Math.sign(to.x - p.x) * CORNER} ${p.y + Math.sign(to.y - p.y) * CORNER}`
    d += near(a) + near(z)
  }
  const end = spots[spots.length - 1]
  return `${d}L${end.x} ${end.y}`
}

export const netColor = (net: number | undefined) => (net === undefined || net < 0 ? 'var(--trace)' : CABLES[net % CABLES.length])

interface Props {
  circuit: Circuit
  sim: Sim
  side: Side
  /** The comparison with a plan. Without one all copper looks the same. */
  check: Check | null
  selected?: string | null
  badges?: Record<string, number>
  /** Lines or parts to point at. */
  marked?: string[]
  /** Make the missing connections stand out. */
  gaps?: boolean
  /** See the board through the parts, or without them. */
  parts?: 'solid' | 'faint' | 'hidden'
  meters?: MeterSide
  held?: HeldProbe | null
}

export function PcbLayers({ circuit, sim, side, check, selected, badges, marked = [], gaps, parts = 'solid', meters, held }: Props) {
  const b = circuit.pcb!
  const frame = frameOf(b)
  const placed = circuit.parts.map((part) => ({ part, own: partSim(sim, part.id), ...placementOn(b, part, meters, held) }))
  const solid = placed.filter(({ part }) => part.type !== 'meter')
  const runs = runsOf(circuit)
  const wrong = check?.bridges ?? []
  const paint = useVoltColor(sim)
  const ends = paint && new Map(circuit.wires.map((w) => [w.id, endNode(w.a)]))
  const [across, down] = [frame.width / 2 - 9, frame.height / 2 - 9]

  const copper = (on: Side) =>
    runs.filter((r) => r.side === on).map((r) => {
      const d = copperPath(b, r.points)
      const { current = 0, hot = false } = sim.wires[r.id] ?? {}
      const flags = [hot && 'hot', wrong.includes(r.id) && 'wrong', selected === r.id && 'selected', marked.includes(r.id) && 'marked'].filter(Boolean)
      return (
        <g key={r.id} style={paint ? metalIn(paint(ends!.get(r.id)!)) : ({ '--cable': netColor(check?.runs.get(r.id)) } as React.CSSProperties)} className={['wire', ...flags].join(' ')}>
          <path className="wire-edge" d={d} />
          <path className="wire-core" d={d} />
          <Flow d={d} length={r.pieces.length * PITCH} current={current} hot={hot} />
        </g>
      )
    })

  return (
    <g className={`circuit notranslate pcb${side === 1 ? ' bottom' : ''} ${parts}${paint ? ' by-volts' : ''}`}>
      <rect className="part-shadow" x={frame.x + 4} y={frame.y + 9} width={frame.width} height={frame.height} rx="12" />
      <rect className="mask" x={frame.x} y={frame.y} width={frame.width} height={frame.height} rx="12" />
      {[-1, 1].flatMap((x) => [-1, 1].map((y) => <circle key={`${x}${y}`} className="drill" cx={x * across} cy={y * down} r="4" />))}
      <path className="grid" d={Array.from({ length: b.cols * b.rows }, (_, i) => positionOf(b, i)).map((p) => `M${p.x} ${p.y}h0`).join('')} />

      {b.sides === 2 && <g className="other-side">{copper(side === 0 ? 1 : 0)}</g>}
      {copper(side)}

      <Silk circuit={circuit} placed={placed} />

      {check?.rats.map(({ net, from, to }) => {
        const [p, q] = [positionOf(b, from), positionOf(b, to)]
        return (
          <g key={`${from}-${to}`} className={`rat${gaps ? ' missing' : ''}`} style={{ '--cable': netColor(net) } as React.CSSProperties}>
            <path d={`M${p.x} ${p.y}L${q.x} ${q.y}`} />
          </g>
        )
      })}

      {circuit.parts.flatMap((part) => (part.pads ?? []).map((point, pin) => {
        const { x, y } = positionOf(b, point)
        return (
          <g key={`${part.id}.${pin}`} className="solder" style={{ '--cable': paint?.(`${part.id}.${pin}`) ?? netColor(check?.pads.get(point)) } as React.CSSProperties}>
            <circle cx={x} cy={y} r="8.5" />
            <circle className="bore" cx={x} cy={y} r="3.6" />
          </g>
        )
      }))}

      <g className="bodies">
        <Halos parts={circuit.parts} sim={sim} strength={0.9} size={0.62} at={(p) => placed.find((q) => q.part === p)!.light} />
        {solid.map(({ part, own, leads }) => (part.type === 'relay' ? <Legs key={part.id} part={part} b={b} /> : <Leads key={part.id} part={part} own={own} leads={leads} />))}
        {placed.map(({ part, own, body, half, light, angle }) => {
          const ring = selected === part.id || marked.includes(part.id)
          return (
            <g key={part.id} className={`part ${part.type}${marked.includes(part.id) ? ' marked' : ''}`}>
              {ring && <rect className="part-ring" x={body.x - half.x - 5} y={body.y - half.y - 5} width={2 * half.x + 10} height={2 * half.y + 10} rx="12" />}
              {part.type === 'relay' ? (
                <g transform={`translate(${body.x} ${body.y}) scale(${RELAY_SIZE})`}><PartArt part={{ ...part, rot: turnOf(b, part.pads!) }} sim={own} view="picture" flow={relayFlow(own, true)} /></g>
              ) : (
                <Body part={part} own={own} at={part.type === 'lamp' || part.type === 'led' ? light : body} angle={angle} meters={meters} />
              )}
              {badges?.[part.id] !== undefined && (
                <g className="badge" transform={`translate(${body.x + half.x} ${body.y - half.y + 2})`}>
                  <circle r="9" />
                  <text y="4" style={{ fontSize: 12 }}>{badges[part.id]}</text>
                </g>
              )}
            </g>
          )
        })}
        {placed.map(({ part, body, half, label: beside }) => {
          const label = formatValue(part)
          const tall = half.x < half.y || !!beside
          const spot = beside ?? (tall ? { x: body.x + half.x + 5, y: body.y + 4 } : { x: body.x, y: body.y + half.y + 11 })
          return label && <text key={part.id} className={`value on-board ${part.type}`} {...spot} style={tall ? { textAnchor: 'start' } : undefined}>{label}</text>
        })}
        {/* The cables pass over the parts, so both probes stay in reach. */}
        {placed.filter(({ part }) => part.type === 'meter').map(({ part, own, leads }) => (
          <g key={part.id} className="meter">
            <Leads part={part} own={own} leads={leads} />
            {tipsOf(leads).map((p, pin) => <circle key={pin} className="tip" cx={p.x} cy={p.y} r="4.5" fill={pin === 0 ? 'var(--meter-plus)' : 'var(--meter-minus)'} />)}
          </g>
        ))}
      </g>
    </g>
  )
}

/** What is printed on the side with the parts: where they stand, and which way around. */
export function Silk({ circuit, placed }: { circuit: Circuit; placed: (Pick<Placement, 'body' | 'half'> & { part: Part })[] }) {
  const b = circuit.pcb!
  return (
    <g className="silk">
      {placed.map(({ part, body, half }) =>
        part.type === 'battery' || part.type === 'relay' || part.type === 'meter' ? null
          : part.type === 'lamp' || part.type === 'led' || part.type === 'buzzer' || part.type === 'speaker' || part.type === 'motor' || part.type === 'sensor' || part.type === 'thermistor' ? <circle key={part.id} cx={body.x} cy={body.y} r={{ lamp: 21, led: 18, buzzer: 20, speaker: 22, motor: 24, sensor: 19, thermistor: 19 }[part.type]} />
            : <rect key={part.id} x={body.x - half.x - 2} y={body.y - half.y - 2} width={2 * half.x + 4} height={2 * half.y + 4} rx="4" />,
      )}
      {circuit.parts.map((p) => isPolar(p.type) && p.type !== 'meter' && p.type !== 'diode' && <Polarity key={p.id} part={p} b={b} />)}
      {circuit.parts.map((p) => p.type === 'transistor' && <LegNames key={p.id} part={p} b={b} />)}
    </g>
  )
}

/** Printed next to the first pad of parts that have a + side. */
function Polarity({ part, b }: { part: Part; b: Pcb }) {
  const [p, q] = part.pads!.map((point) => positionOf(b, point))
  const mark = (at: Point, away: Point, plus: boolean) => {
    const flat = at.y === away.y
    const x = flat ? at.x + Math.sign(at.x - away.x) * 15 : at.x - 15
    const y = flat ? at.y : at.y
    return `M${x - 3.5} ${y}h7${plus ? `M${x} ${y - 3.5}v7` : ''}`
  }
  return <path d={mark(p, q, true) + (part.type === 'battery' ? mark(q, p, false) : '')} />
}

/** Printed next to the pads of a transistor, at a corner where a line rarely passes. */
function LegNames({ part, b }: { part: Part; b: Pcb }) {
  const pads = part.pads!.map((point) => positionOf(b, point))
  const [ux, uy] = [Math.sign(pads[2].x - pads[0].x), Math.sign(pads[2].y - pads[0].y)]
  // Along the row from C to E, and across it towards B.
  const spots = [[-10, -13], [-14, 5], [10, -13]]
  return pads.map((p, pin) => {
    const [along, across] = spots[pin]
    return <text key={pin} className="leg-name" x={p.x + ux * along - uy * across} y={p.y + uy * along + ux * across + 4}>{'CBE'[pin]}</text>
  })
}

/** The legs of a relay reach from the pads to its narrower case. */
function Legs({ part, b }: { part: Part; b: Pcb }) {
  const mid = middleOf(b, part.pads!)
  const rot = turnOf(b, part.pads!)
  return (
    <g className="leads">
      {part.pads!.map((point, pin) => {
        const [p, stub] = [positionOf(b, point), pinPosition({ ...part, x: 0, y: 0, rot }, pin)]
        return <path key={pin} className="lead-core" stroke="var(--trace)" d={`M${p.x} ${p.y}L${mid.x + stub.x * RELAY_SIZE} ${mid.y + stub.y * RELAY_SIZE}`} />
      })}
    </g>
  )
}
