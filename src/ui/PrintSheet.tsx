import { useState, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { COLS, holeName, holePosition, isStiff, ROWS } from '../circuit/holes'
import { PITCH, positionOf, runsOf, type Side } from '../circuit/pcb'
import type { Sim } from '../circuit/simulate'
import { isPolar, PART_TYPES, type Circuit, type Part } from '../circuit/types'
import { formatValue } from '../parts/art'
import { partText, pinNames, printText, tintText } from '../texts'
import { BoardLayers } from './BoardView'
import { CABLES } from './CircuitView'
import { Printer } from './Icons'
import { RealParts } from './RealParts'
import { copperPath, frameOf, PcbLayers, placementOn, regionOf, Silk } from './PcbView'

/** Boards with holes have one every tenth of an inch, and so has the grid. */
const MM = 2.54 / PITCH
const mm = (units: number) => `${(units * MM).toFixed(2)}mm`

const STILL: Sim = { status: 'open', parts: {}, wires: {} }

/** One side of the board in black and white, as large as the real one. The other side is seen from below, so it is mirrored. */
function TrueSize({ circuit, below, dark, pale }: { circuit: Circuit; below?: boolean; dark: Side[]; pale: Side[] }) {
  const b = circuit.pcb!
  const { x, y, width, height } = frameOf(b)
  const lines = (sides: Side[]) => runsOf(circuit).filter((r) => sides.includes(r.side)).map((r) => <path key={r.id} d={copperPath(b, r.points)} />)
  const placed = circuit.parts.filter((p) => p.pads).map((part) => ({ part, ...placementOn(b, part) }))
  return (
    <svg className="true-size" viewBox={`${x - 1} ${y - 1} ${width + 2} ${height + 2}`} style={{ width: mm(width + 2), height: mm(height + 2) }} aria-hidden="true">
      <g transform={below ? 'scale(-1 1)' : undefined}>
        <rect className="edge" x={x} y={y} width={width} height={height} rx="12" />
        <g className="line pale">{lines(pale)}</g>
        <g className="line">{lines(dark)}</g>
        {!below && (
          <>
            <Silk circuit={circuit} placed={placed} />
            {placed.map(({ part, body, half }) => part.type === 'relay' && <rect key={part.id} className="edge" x={body.x - half.x} y={body.y - half.y} width={2 * half.x} height={2 * half.y} rx="4" />)}
          </>
        )}
        {placed.flatMap(({ part }) => part.pads!.map((point, pin) => {
          const at = positionOf(b, point)
          return <g key={`${part.id}.${pin}`}><circle className="pad" cx={at.x} cy={at.y} r="8.5" /><circle className="hole" cx={at.x} cy={at.y} r="3.2" /></g>
        }))}
      </g>
    </svg>
  )
}

/** What light and heat do to a sensor is not a number to look for in a shop. */
const valueText = (part: Part) => (part.type === 'battery' ? '4.5 V' : part.type === 'sensor' || part.type === 'thermistor' ? '' : formatValue(part))

/** Equal parts together, in the order of the tray. */
function listOf(parts: Part[]) {
  const items = new Map<string, { part: Part; value: string; count: number }>()
  for (const part of parts) {
    const value = valueText(part)
    const name = `${part.type} ${value} ${part.tint ?? ''}`
    items.set(name, { part, value, count: (items.get(name)?.count ?? 0) + 1 })
  }
  return [...items].sort(([, p], [, q]) => PART_TYPES.indexOf(p.part.type) - PART_TYPES.indexOf(q.part.type))
}

/** The names of the legs that matter: most parts work either way round. */
function legNames({ type }: Part): string[] {
  if (type === 'battery' || (isPolar(type) && !pinNames[type])) return ['+', '−']
  return pinNames[type] ?? []
}

/** Which way round a transistor or a chip stands. Only there, the holes do not make it clear. */
function stands({ type, holes }: Part): string | null {
  const right = holes!.length > 1 && holes![1] % COLS > holes![0] % COLS
  if (type === 'transistor') return right ? printText.flatHere : printText.flatThere
  return type === 'timer' ? (right ? printText.notchLeft : printText.notchRight) : null
}

/** Every part and wire of a breadboard with the names of its holes, to tick off while building. */
function PlugSheet({ circuit }: { circuit: Circuit }) {
  const board: Circuit = { ...circuit, parts: circuit.parts.filter((p) => p.type !== 'meter') }
  const inOrder = board.parts.toSorted((p, q) => PART_TYPES.indexOf(p.type) - PART_TYPES.indexOf(q.type))
  // Two legs of a chip tell which way round it goes.
  const legs = (part: Part) => (isStiff(part.type) ? [0, 7] : part.holes!.map((_, pin) => pin))
  const [columns, rows] = [Array.from({ length: COLS }, (_, i) => i), Array.from({ length: ROWS }, (_, i) => i)]
  return (
    <>
      <h1>{printText.plugTitle}</h1>
      <div className="sheet-top plug">
        <svg className="picture paper" viewBox="-222 -176 396 348" aria-hidden="true">
          <BoardLayers circuit={board} sim={STILL} xray />
          {columns.map((col) => <text key={col} className="row-name" x={holePosition(col).x} y="166">{col + 1}</text>)}
          {rows.map((row) => <text key={row} className="row-name" x="162" y={holePosition(row * COLS).y + 4}>{holeName(row * COLS)[0]}</text>)}
        </svg>
      </div>
      <h2>{printText.plan}</h2>
      <ul className="steps">
        {inOrder.map((part) => {
          const [names, value] = [legNames(part), valueText(part)]
          return (
            <li key={part.id}>
              <i className="box" />
              <span>{partText[part.type].name}</span>
              {part.type === 'led' && <span>{tintText[part.tint ?? 'red']}</span>}
              {value && <span className="notranslate">{value}</span>}
              {stands(part) && <span>{stands(part)}</span>}
              <span className="where notranslate">{legs(part).map((pin) => `${names[pin] ? `${names[pin]} ` : ''}${holeName(part.holes![pin])}`).join(', ')}</span>
            </li>
          )
        })}
        {board.wires.map((w) => (
          <li key={w.id}>
            <i className="box" />
            <svg viewBox="0 0 30 10" aria-hidden="true"><path d="M4 5H26" stroke="#444" strokeWidth="8" strokeLinecap="round" /><path d="M4 5H26" stroke={CABLES[w.color]} strokeWidth="6.4" strokeLinecap="round" /></svg>
            <span>{printText.wire}</span>
            <span className="where notranslate">{`${holeName(w.a.pin)}, ${holeName(w.b.pin)}`}</span>
          </li>
        ))}
      </ul>
      <p>{printText.any}</p>
      <p>{printText.legs}</p>
    </>
  )
}

export const PrintSheet = ({ circuit }: { circuit: Circuit }) => (
  <article className="sheet">
    {circuit.pcb ? <PcbSheet circuit={circuit} /> : <PlugSheet circuit={circuit} />}
    <RealParts circuit={circuit} />
  </article>
)

/** The plan of a circuit board on paper: what goes where, what to buy, and both sides in their true size. */
function PcbSheet({ circuit }: { circuit: Circuit }) {
  const b = circuit.pcb!
  const board: Circuit = { ...circuit, parts: circuit.parts.filter((p) => p.type !== 'meter') }
  const region = regionOf(b)
  // Lines on a single side go below the board, wherever they were drawn. The parts are then out of their way.
  const used = ([0, 1] as const).filter((side) => runsOf(board).some((r) => r.side === side))
  const both = used.length === 2
  const figure = (name: string, drawing: ReactNode) => <figure><figcaption>{name}</figcaption>{drawing}</figure>
  return (
    <>
      <h1>{printText.title}</h1>
      <div className="sheet-top">
        <svg className="picture paper" viewBox={`${region.x} ${region.y} ${region.width} ${region.height}`} aria-hidden="true">
          <PcbLayers circuit={board} sim={STILL} side={0} check={null} />
        </svg>
        <section>
          <h2>{printText.parts}</h2>
          <ul>
            {listOf(board.parts).map(([name, { part, value, count }]) => (
              <li key={name}>
                <b className="notranslate">{`${count} ×`}</b>
                <span>{partText[part.type].name}</span>
                {part.type === 'led' && <span>{tintText[part.tint ?? 'red']}</span>}
                {value && <span className="notranslate">{value}</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="sheet-sides">
        {figure(printText.above, <TrueSize circuit={board} dark={both ? [0] : []} pale={both ? [] : used} />)}
        {figure(printText.below, <TrueSize circuit={board} below dark={both ? [1] : used} pale={[]} />)}
      </div>
      <svg className="ruler" viewBox="0 0 50 5" style={{ width: '50mm', height: '5mm' }} aria-hidden="true">
        <path d={`M0 .5V4.5M50 .5V4.5M0 2.5H50${Array.from({ length: 9 }, (_, i) => `M${5 * (i + 1)} 1.5V3.5`).join('')}`} />
      </svg>
      <p>{printText.ruler}</p>
      <p>{printText.holes}</p>
      <p>{printText.legs}</p>
    </>
  )
}

/** Opens the print dialog of the browser. The sheet only exists on paper, never on the screen. */
export function PrintButton({ circuit, className, children }: { circuit: Circuit; className?: string; children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const press = () => {
    flushSync(() => setReady(true))
    window.print()
  }
  return (
    <>
      <button type="button" className={className} onClick={press}><Printer />{children}</button>
      {ready && createPortal(<PrintSheet circuit={circuit} />, document.body)}
    </>
  )
}
