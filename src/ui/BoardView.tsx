import type { ReactNode } from 'react'
import { middle, stripCurrents } from '../circuit/board'
import { COLS, endNode, HOLE, HOLES, holePosition, isStiff, PITCH, STRIPS, stripOf } from '../circuit/holes'
import { intake, partSim, type PartSim, type Sim } from '../circuit/simulate'
import { isPolar, type Circuit, type Part, type PartType, type Point, type Wire } from '../circuit/types'
import { BatteryBody, Bulb, ButtonBody, BuzzerBody, CapacitorBody, DiodeBody, formatValue, glow, KnobBody, Leaning, LedBody, MeterBeside, MotorBody, ResistorBody, SensorBody, Smoke, SolarBody, SpeakerBody, SwitchBody, ThermistorBody, TiltBody, TransistorBody } from '../parts/art'
import { ChipBody } from '../parts/chip'
import { DisplayBody } from '../parts/display'
import { CABLES, Halos, knobFlow } from './CircuitView'
import { Flow } from './Flow'
import { metalIn, useVoltColor } from './volts'

/** Half size of the plastic. */
export const BOARD = { x: 152, y: 152 }
const SIZE = 0.62
/** Half size of a potentiometer. */
export const KNOB_HALF: Point = { x: 28, y: 28 }

const round = (n: number) => Math.round(n * 10) / 10
const at = (p: Point) => `${round(p.x)} ${round(p.y)}`

interface Curve {
  d: string
  points: Point[]
  length: number
}

function curve(points: Point[], d: string): Curve {
  const length = points.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y)), 0)
  return { d, points, length }
}

export const straight = (...points: Point[]) => curve(points, `M${points.map(at).join('L')}`)

export function bezier(a: Point, c1: Point, c2: Point, b: Point): Curve {
  const points = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12
    const [p, q, r, s] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
    return { x: p * a.x + q * c1.x + r * c2.x + s * b.x, y: p * a.y + q * c1.y + r * c2.y + s * b.y }
  })
  return curve(points, `M${at(a)}C${at(c1)} ${at(c2)} ${at(b)}`)
}

/** A jumper stands up from the board in an arc, so it never hides under the strip it connects. */
export function jumperCurve(a: Point, b: Point): Curve {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const length = Math.hypot(dx, dy) || 1
  let [nx, ny] = [-dy / length, dx / length]
  if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx < 0)) [nx, ny] = [-nx, -ny]
  const lift = Math.min(34, 7 + length * 0.2)
  const bow = (p: Point, along: number): Point => ({ x: p.x + dx * along + nx * lift, y: p.y + dy * along + ny * lift })
  return bezier(a, bow(a, 0.2), bow(a, 0.8), b)
}

export interface Placement {
  /** Middle of the body, for touch and for toolbars. */
  body: Point
  half: Point
  light: Point
  angle: number
  /** With two legs, along the current: from the first hole into the body and on to the second hole. With more, each from its hole to the body. */
  leads: Curve[]
  /** Where the value starts, if not below or next to the body. */
  label?: Point
  /** Transistors only: C is on the right. */
  flip?: boolean
}

export const BATTERY_X = -184
const besideY = (index: number) => (index === 0 ? -66 : 62)

/** Multimeters stand where the screen has more room: to the right of the board or below it. */
export type MeterSide = 'right' | 'below'
export const METER_ROOM = 106
const METER_SIZE = 0.7
export const METER_HALF = 64 * METER_SIZE
/** On the picture of the multimeter: the sockets for + and −. */
const SOCKETS: Record<MeterSide, [Point, Point]> = {
  right: [{ x: -64, y: -20 }, { x: -64, y: 20 }],
  below: [{ x: -20, y: -64 }, { x: 20, y: -64 }],
}

/** The cables of a multimeter are long enough for every hole. They leave in an arc and reach the hole from the side of the multimeter. */
function meterPlace(index: number, side: MeterSide, [a, b]: Point[]): Placement {
  const body = side === 'right' ? { x: BOARD.x + 12 + METER_HALF, y: besideY(index) } : { x: index === 0 ? 62 : -62, y: BOARD.y + 12 + METER_HALF }
  return meterAt(body, side, [a, b])
}

/** A multimeter with its cables. A probe that touches nothing lies next to it. */
export function meterAt(body: Point, side: MeterSide, tips: (Point | null)[]): Placement {
  const half = METER_HALF
  const [plus, minus] = SOCKETS[side].map((s) => ({ x: body.x + s.x * METER_SIZE, y: body.y + s.y * METER_SIZE }))
  const bend = (socket: Point, hole: Point): [Point, Point] => {
    const far = 0.4 * Math.hypot(socket.x - hole.x, socket.y - hole.y)
    return side === 'right'
      ? [{ x: socket.x - far, y: socket.y }, { x: hole.x + 0.5 * far + 8, y: hole.y - 0.3 * far - 14 }]
      : [{ x: socket.x, y: socket.y - far }, { x: hole.x + 0.3 * far + 8, y: hole.y + 0.5 * far + 14 }]
  }
  const aside = (pin: 0 | 1): [Point, Point, Point] => {
    const socket = [plus, minus][pin]
    const s = pin === 0 ? -1 : 1
    return side === 'right'
      ? [{ x: socket.x - 26, y: socket.y }, { x: socket.x - 16, y: body.y + s * (half + 16) }, { x: body.x, y: body.y + s * (half + 16) }]
      : [{ x: socket.x, y: socket.y - 26 }, { x: body.x + s * (half + 16), y: socket.y - 16 }, { x: body.x + s * (half + 16), y: body.y }]
  }
  const cable = (pin: 0 | 1): [Point, Point, Point] => (tips[pin] ? [...bend([plus, minus][pin], tips[pin]), tips[pin]] : aside(pin))
  const [out, down, a] = cable(0)
  const [away, back, b] = cable(1)
  return { body, half: { x: half, y: half }, light: body, angle: 0, leads: [bezier(a, down, out, plus), bezier(minus, away, back, b)] }
}

/** Where the body of a part sits between its two holes, and how the legs reach them. */
export function placementOf(part: Part, circuit: Circuit, side: MeterSide = 'right'): Placement {
  const [a, b] = part.holes!.map(holePosition)
  const index = circuit.parts.filter((p) => p.type === part.type).indexOf(part)
  if (part.type === 'meter') return meterPlace(index, side, [a, b])
  if (part.type === 'battery') {
    const y = besideY(index)
    const [top, bottom] = [{ x: BATTERY_X, y: y - 46 }, { x: BATTERY_X, y: y + 42 }]
    // The narrow gap between battery and board is where a cable climbs back up.
    const climb = (p: Point) => bezier(bottom, { x: BATTERY_X + 6, y: bottom.y + 56 }, { x: -138, y: bottom.y - 10 }, p)
    return {
      body: { x: BATTERY_X, y }, half: { x: 24, y: 46 }, light: { x: BATTERY_X, y }, angle: 90,
      leads: [
        bezier(a, { x: a.x - 14, y: a.y - 26 }, { x: BATTERY_X, y: top.y - 34 }, top),
        b.x < -80 && b.y < bottom.y - 30 ? climb(b) : bezier(bottom, { x: BATTERY_X, y: bottom.y + 30 }, { x: b.x - 24, y: b.y + 24 }, b),
      ],
    }
  }
  const mid = middle(part.holes!)
  if (part.type === 'potentiometer') {
    // Its legs are on one side, so the other side stays free for wires. After half a turn it stands on the other side of them.
    const e = holePosition(part.holes![2])
    const s = a.x > e.x ? -1 : 1
    const body = { x: mid.x, y: mid.y - s * 40 }
    const foot = (x: number) => ({ x: body.x + s * x, y: body.y + s * 27 })
    return {
      body, half: KNOB_HALF, light: body, angle: s === 1 ? 0 : 180, label: { x: body.x + 34, y: body.y + 4 },
      leads: [straight(a, foot(-20)), straight(b, foot(0)), straight(e, foot(20))],
    }
  }
  if (part.type === 'transistor') {
    const e = holePosition(part.holes![2])
    const body = { x: mid.x, y: mid.y - 27 }
    const flip = a.x > e.x
    const side = flip ? 14 : -14
    return {
      body, half: { x: 19, y: 15 }, light: body, angle: -90, flip,
      leads: [straight(a, { x: body.x + side, y: body.y + 6 }), straight(b, { x: body.x, y: body.y + 10 }), straight(e, { x: body.x - side, y: body.y + 6 })],
    }
  }
  if (isStiff(part.type)) {
    const legs = part.holes!.map(holePosition)
    const half = part.type === 'timer' ? { x: 40, y: 34 } : { x: 39, y: 50 }
    return { body: mid, half, light: mid, angle: a.x < b.x ? 0 : 180, leads: legs.map((p) => straight(p, { x: p.x, y: mid.y + Math.sign(p.y - mid.y) * (part.type === 'timer' ? 10 : half.y - 4) })) }
  }
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  if (part.type === 'lamp' || part.type === 'led') {
    // These stand upright, with the light above their legs.
    const lamp = part.type === 'lamp'
    const foot = { x: mid.x, y: mid.y - 5 }
    const side = a.x <= b.x ? 5 : -5
    const light = { x: mid.x, y: foot.y - (lamp ? 32 : 17) }
    return {
      body: { x: mid.x, y: foot.y - (lamp ? 24 : 12) }, half: lamp ? { x: 19, y: 27 } : { x: 15, y: 16 }, light, angle: 0,
      leads: [straight(a, { x: foot.x - side, y: foot.y }), straight({ x: foot.x + side, y: foot.y }, b)],
    }
  }
  if (part.type === 'motor' || part.type === 'solar') {
    // It also stands upright, held by its legs.
    const body = { x: mid.x, y: mid.y - 22 }
    return { body, half: part.type === 'solar' ? { x: 23, y: 17 } : { x: 21, y: 21 }, light: body, angle: 0, leads: [straight(a, { x: body.x + (a.x <= b.x ? -9 : 9), y: body.y + 16 }), straight({ x: body.x + (a.x <= b.x ? 9 : -9), y: body.y + 16 }, b)] }
  }
  const [ux, uy] = [(b.x - a.x) / length, (b.y - a.y) / length]
  const [button, sensor] = [part.type === 'button' || part.type === 'buzzer' || part.type === 'speaker', part.type === 'sensor' || part.type === 'thermistor']
  const reach = part.type === 'switch' || part.type === 'tilt' ? 24 : button ? 16 : sensor ? 13 : 20
  // With its legs close together a body bends to the side to leave the holes visible.
  const squeeze = length < 2 * reach + 8 ? 17 : 0
  const body = { x: mid.x - (uy === 0 ? 0 : squeeze * -Math.sign(uy)), y: mid.y - (uy === 0 ? squeeze : 0) }
  return {
    body, half: button ? { x: 18, y: 18 } : Math.abs(ux) > Math.abs(uy) ? (sensor ? { x: 18, y: 17 } : { x: 23, y: 14 }) : sensor ? { x: 17, y: 18 } : { x: 14, y: 23 }, light: body, angle: (Math.atan2(uy, ux) * 180) / Math.PI,
    leads: [
      straight(a, { x: body.x - ux * reach, y: body.y - uy * reach }),
      straight({ x: body.x + ux * reach, y: body.y + uy * reach }, b),
    ],
  }
}

const HOLE_PATH = Array.from({ length: HOLES }, (_, h) => {
  const { x, y } = holePosition(h)
  return `M${x - 3} ${y - 3}h6v6h-6z`
}).join('')

function stripBox(strip: string) {
  const holes = STRIPS.get(strip)!
  const [first, last] = [holePosition(holes[0]), holePosition(holes[holes.length - 1])]
  return { x: first.x - 7.5, y: first.y - 7.5, width: last.x - first.x + 15, height: last.y - first.y + 15, rx: 7.5 }
}

interface Props {
  circuit: Circuit
  sim: Sim
  /** Look through the plastic at the metal strips. */
  xray: boolean
  selected?: string | null
  /** Strips to light up, for example under the pointer. */
  lit?: string[]
  badges?: Record<string, number>
  marked?: string[]
  meters?: MeterSide
}

/** From places on the board to those on the picture of a part. */
export const toPicture = (p: Point, { body, angle }: Placement): Point => {
  const [x, y] = [(p.x - body.x) / SIZE, (p.y - body.y) / SIZE]
  const turn = (-angle * Math.PI) / 180
  return { x: x * Math.cos(turn) - y * Math.sin(turn), y: x * Math.sin(turn) + y * Math.cos(turn) }
}

/** What stands beside the board is connected by coloured cables instead of legs. */
const CABLE_COLORS: Partial<Record<PartType, [string, string]>> = {
  battery: ['#ff6b4a', 'var(--cable-minus)'],
  meter: ['var(--meter-plus)', 'var(--meter-minus)'],
}

export function BoardLayers({ circuit, sim, xray, selected, lit = [], badges, marked = [], meters }: Props) {
  const placed = circuit.parts.map((part) => ({ part, own: partSim(sim, part.id), ...placementOf(part, circuit, meters) }))
  const paint = useVoltColor(sim)
  const colorOf = (w: Wire) => paint?.(endNode(w.a)) ?? CABLES[w.color]
  const used = new Set(circuit.parts.flatMap((p) => p.holes ?? []).concat(circuit.wires.flatMap((w) => [w.a.pin, w.b.pin])).map(stripOf))
  const tips = [
    ...circuit.parts.flatMap((p) => p.holes!.map((h, pin) => ({ h, color: CABLE_COLORS[p.type]?.[pin] ?? 'var(--metal)' }))),
    ...circuit.wires.flatMap((w) => [w.a.pin, w.b.pin].map((h) => ({ h, color: colorOf(w) }))),
  ]
  const leadsOf = (list: typeof placed) => list.map(({ part, own, leads }) => <Leads key={part.id} part={part} own={own} leads={leads} />)
  const rail = (y: number, color: string) => <path d={`M-140 ${y}H140`} stroke={color} strokeWidth="2.5" strokeLinecap="round" />

  return (
    <g className={`circuit notranslate breadboard${xray ? ' xray' : ''}${paint ? ' by-volts' : ''}`}>
      <rect className="part-shadow" x={-BOARD.x + 5} y={-BOARD.y + 9} width={2 * BOARD.x} height={2 * BOARD.y} rx="14" />
      <rect className="plastic" x={-BOARD.x} y={-BOARD.y} width={2 * BOARD.x} height={2 * BOARD.y} rx="14" />
      <rect className="trench" x={-BOARD.x + 1.5} y="22" width={2 * BOARD.x - 3} height="16" />
      {rail(-143, '#e8482c')}
      {rail(-97, '#2f5fa8')}
      <g strokeWidth="2.5" strokeLinecap="round">
        <path d="M-145.5-134v8M-149.5-130h8" stroke="#e8482c" />
        <path d="M-149.5-110h8" stroke="#2f5fa8" />
      </g>
      {[1, 5, 10, 14].map((n) => <text key={n} className="column" x={(n - 1 - (COLS - 1) / 2) * PITCH} y="-83">{n}</text>)}

      {xray && [...STRIPS.keys()].map((s) => <rect key={s} className={`strip${used.has(s) ? ' used' : ''}`} style={paint && used.has(s) ? { fill: paint(`${HOLE}${s}`) } : undefined} {...stripBox(s)} />)}
      {lit.map((s) => <rect key={s} className="strip lit-strip" {...stripBox(s)} />)}
      <path className="holes" d={HOLE_PATH} />
      {xray && stripCurrents(circuit, sim).map(({ from, to, current }) => {
        const line = straight(holePosition(from), holePosition(to))
        const flow = <Flow key={`${from}-${to}`} d={line.d} length={line.length} current={current} />
        return paint ? <g key={`${from}-${to}`} style={metalIn(paint(`${HOLE}${stripOf(from)}`))}>{flow}</g> : flow
      })}

      <Halos parts={circuit.parts} sim={sim} strength={0.9} size={0.62} at={(p) => placed.find((q) => q.part === p)!.light} />

      {leadsOf(placed.filter(({ part }) => part.type !== 'meter'))}
      {circuit.wires.map((w) => {
        const line = jumperCurve(holePosition(w.a.pin), holePosition(w.b.pin))
        const { current = 0, hot = false } = sim.wires[w.id] ?? {}
        return (
          <g key={w.id} style={paint ? metalIn(colorOf(w)) : ({ '--cable': colorOf(w) } as React.CSSProperties)} className={`wire${hot ? ' hot' : ''}${selected === w.id ? ' selected' : ''}${marked.includes(w.id) ? ' marked' : ''}`}>
            <path className="wire-edge" d={line.d} />
            <path className="wire-core" d={line.d} />
            <Flow d={line.d} length={line.length} current={current} hot={hot} />
          </g>
        )
      })}
      {leadsOf(placed.filter(({ part }) => part.type === 'meter'))}
      {tips.map(({ h, color }) => {
        const p = holePosition(h)
        return <circle key={h} className="tip" cx={p.x} cy={p.y} r="4.5" fill={color} />
      })}
      {placed.map(({ part, own, body, half, light, angle, leads, label: beside, flip }) => {
        const ring = selected === part.id || marked.includes(part.id)
        const label = formatValue(part)
        const tall = half.x < half.y || !!beside
        const spot = beside ?? (tall ? { x: body.x + half.x + 5, y: body.y + 4 } : { x: body.x, y: body.y + half.y + 11 })
        return (
          <g key={part.id} className={`part ${part.type}${marked.includes(part.id) ? ' marked' : ''}`}>
            {ring && <rect className="part-ring" x={body.x - half.x - 5} y={body.y - half.y - 5} width={2 * half.x + 10} height={2 * half.y + 10} rx="12" />}
            <Body part={part} own={own} at={part.type === 'lamp' || part.type === 'led' ? light : body} angle={angle} meters={meters} flip={flip} />
            {part.type === 'transistor' && part.holes!.map(holePosition).map((p, pin) => <text key={pin} className="leg-name" x={p.x + ((pin === 2) !== !!flip ? 10 : -10)} y={p.y + 4}>{'CBE'[pin]}</text>)}
            {isPolar(part.type) && !['battery', 'meter', 'diode'].includes(part.type) && <Plus lead={leads[0].points} />}
            {label && <text className="value on-board" {...spot} style={tall ? { textAnchor: 'start' } : undefined}>{label}</text>}
            {badges?.[part.id] !== undefined && (
              <g className="badge" transform={`translate(${body.x + half.x} ${body.y - half.y + 2})`}>
                <circle r="9" />
                <text y="4" style={{ fontSize: 12 }}>{badges[part.id]}</text>
              </g>
            )}
          </g>
        )
      })}
    </g>
  )
}

/** Marks the positive leg next to its hole. */
function Plus({ lead }: { lead: Point[] }) {
  const [hole, body] = lead
  const up = Math.abs(body.x - hole.x) >= Math.abs(body.y - hole.y)
  const p = up ? { x: hole.x, y: hole.y - 11 } : { x: hole.x - 11, y: hole.y }
  return <path className="plus" d={`M${p.x} ${p.y - 4}v8M${p.x - 4} ${p.y}h8`} />
}

export function Leads({ part, own, leads }: { part: Part; own: PartSim; leads: Curve[] }) {
  const cable = CABLE_COLORS[part.type]
  const taken = intake(part, own)
  const colors = cable ?? ['var(--metal)', 'var(--metal)']
  return (
    <g className={`leads ${part.type}${cable ? ' cable' : ''}`}>
      {leads.map((lead, i) => (
        <g key={i}>
          <path className="lead-edge" d={lead.d} />
          <path className="lead-core" d={lead.d} stroke={colors[i] ?? colors[0]} />
          {/* The handle of the probe, just above the hole. */}
          {part.type === 'meter' && <path className="probe" d={lead.d} stroke={colors[i]} pathLength={lead.length} strokeDasharray={`20 ${lead.length}`} strokeDashoffset={i === 0 ? -10 : 30 - lead.length} />}
          {!(part.type === 'lamp' && part.out) && <Flow d={lead.d} length={lead.length} current={leads.length === 2 ? own.current : taken[i]} hot={own.over} />}
        </g>
      ))}
    </g>
  )
}

export function Body({ part, own, at: p, angle, meters = 'right', flip }: { part: Part; own: PartSim; at: Point; angle: number; meters?: MeterSide; flip?: boolean }) {
  const upright = `rotate(${-angle})`
  const light = glow(own.light)
  let body: ReactNode
  switch (part.type) {
    case 'battery':
      body = <g transform="scale(.9)"><BatteryBody over={own.over} upright={upright} /></g>
      break
    case 'lamp':
      body = (
        <g className="bulb" style={{ transform: part.out ? 'translate(16px,-14px) rotate(38deg) scale(.86)' : 'none' }}>
          <Bulb light={light} over={own.over} />
        </g>
      )
      break
    case 'led':
      body = <LedBody light={light} over={own.over} tint={part.tint} />
      break
    case 'display':
      body = <DisplayBody sim={own} wide={!!part.pads} upright={upright} />
      break
    case 'timer':
      body = <ChipBody sim={own} wide={!!part.pads} upright={upright} />
      break
    case 'resistor':
      body = <ResistorBody part={part} />
      break
    case 'sensor':
      body = <SensorBody part={part} upright={upright} />
      break
    case 'tilt':
      body = <><TiltBody sim={own} /><g className="around" transform={`translate(-31 -24) ${upright}`}><Leaning lean={part.lean!} /></g></>
      break
    case 'thermistor':
      body = <ThermistorBody part={part} upright={upright} />
      break
    case 'diode':
      body = <DiodeBody sim={own} />
      break
    case 'capacitor':
      body = <CapacitorBody sim={own} />
      break
    case 'meter':
      body = <MeterBeside part={part} sim={own} sockets={SOCKETS[meters]} />
      break
    case 'switch':
      body = (
        <>
          <rect x="-41" y="-17" width="82" height="34" rx="8" fill="var(--switch-base)" />
          <SwitchBody closed={part.closed} />
        </>
      )
      break
    case 'button':
      body = <g transform={upright}><ButtonBody pressed={part.closed} /></g>
      break
    case 'speaker':
      body = <SpeakerBody sim={own} upright={upright} />
      break
    case 'buzzer':
      body = <BuzzerBody sim={own} upright={upright} />
      break
    case 'solar':
      body = <SolarBody part={part} upright={upright} />
      break
    case 'motor':
      body = <MotorBody sim={own} upright={upright} />
      break
    case 'transistor':
      body = <TransistorBody sim={own} flip={flip} />
      break
    case 'potentiometer':
      body = <KnobBody part={part} sim={own} flow={knobFlow(part, own, true)} base />
  }
  const scale = part.type === 'battery' || part.type === 'display' || part.type === 'timer' ? 1 : part.type === 'led' || part.type === 'sensor' || part.type === 'thermistor' ? 0.8 : part.type === 'solar' && !part.pads ? 0.47 : part.type === 'meter' ? METER_SIZE : SIZE
  return (
    <g className="art picture" transform={`translate(${p.x} ${p.y}) rotate(${angle}) scale(${scale})`}>
      {body}
      {own.over && <Smoke upright={upright} />}
    </g>
  )
}
