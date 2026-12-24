import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flipPart, removeWire, stepOhms, toggleBulb, toggleSwitch } from '../circuit/edit'
import { RESISTOR_VALUES, type Circuit, type Part, type PartType, type Rotation } from '../circuit/types'
import { partText, ui, useText, type InfoTopic } from '../i18n'
import { wires } from '../levels/levels'
import { formatOhms, type View } from '../parts/art'
import { CircuitLayers, useRoutes, useSim } from './CircuitView'
import { Close, Flip, Minus, Plus, Scissors, Unscrew } from './Icons'
import { Mini, MiniWire } from './Mini'

const part = (id: string, type: PartType, x: number, y: number, rot: Rotation = 0, more: Partial<Part> = {}): Part => ({ id, type, x, y, rot, ...more })
const battery = part('b1', 'battery', -120, 0, 90)
const lamp = part('l1', 'lamp', 120, 0, 90)

/** Each part gets one tiny working circuit and one thing to try. */
const DEMO: Record<InfoTopic, Circuit> = {
  battery: { parts: [battery, lamp], wires: wires('b1.0 l1.0', 'l1.1 b1.1') },
  lamp: { parts: [battery, lamp], wires: wires('b1.0 l1.0', 'l1.1 b1.1') },
  wire: { parts: [battery, lamp], wires: wires('b1.0 l1.0', 'l1.1 b1.1') },
  switch: {
    parts: [battery, part('s1', 'switch', 0, -120, 0, { closed: false }), lamp],
    wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
  },
  resistor: {
    parts: [battery, part('r1', 'resistor', 0, -120, 0, { ohms: 22 }), lamp],
    wires: wires('b1.0 r1.0', 'r1.1 l1.0', 'l1.1 b1.1'),
  },
  led: {
    parts: [battery, part('r1', 'resistor', 0, -120, 0, { ohms: 100 }), part('d1', 'led', 120, 0, 90)],
    wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
  },
}

const TWO_BATTERIES: Circuit = {
  parts: [part('b1', 'battery', -120, -80, 90), part('b2', 'battery', -120, 60, 90), part('l1', 'lamp', 120, 0, 90)],
  wires: wires('b1.0 l1.0', 'l1.1 b2.1', 'b1.1 b2.0'),
}

export function InfoCard({ topic, view, onClose }: { topic: InfoTopic; view: View; onClose: () => void }) {
  const text = useText()
  const dialog = useRef<HTMLDialogElement>(null)
  const [circuit, setCircuit] = useState(DEMO[topic])
  const [look, setLook] = useState(view)
  const sim = useSim(circuit)
  const routes = useRoutes(circuit)
  const copy = partText[topic]

  useEffect(() => {
    const el = dialog.current!
    if (!el.open) el.showModal()
  }, [])

  const cut = topic === 'wire' && circuit.wires.length < DEMO.wire.wires.length
  const ohms = circuit.parts.find((p) => p.type === 'resistor')?.ohms ?? RESISTOR_VALUES[0]
  const operate = (id: string) => {
    if (topic === 'switch' && id === 's1') setCircuit(toggleSwitch(circuit, id))
    if (topic === 'lamp' && id === 'l1') setCircuit(toggleBulb(circuit, id))
  }

  const controls: Record<InfoTopic, ReactNode> = {
    battery: (
      <>
        {[DEMO.battery, TWO_BATTERIES].map((c, i) => (
          <button key={i} type="button" className="chunky" aria-pressed={circuit === c} aria-label={`${i + 1} × ${text(copy.name)}`} onClick={() => setCircuit(c)}>
            {Array.from({ length: i + 1 }, (_, k) => <Mini key={k} type="battery" view={look} />)}
          </button>
        ))}
      </>
    ),
    lamp: (
      <button type="button" className="chunky" aria-label={text(circuit.parts[1].out ? ui.screwIn : ui.unscrew)} aria-pressed={!!circuit.parts[1].out} onClick={() => operate('l1')}><Unscrew /></button>
    ),
    wire: (
      <button type="button" className="chunky" aria-label={text(ui.cut)} aria-pressed={cut} onClick={() => setCircuit(cut ? DEMO.wire : removeWire(circuit, 'w2'))}><Scissors /></button>
    ),
    switch: (
      <button type="button" className="chunky" aria-label={text(copy.name)} aria-pressed={!!circuit.parts[1].closed} onClick={() => operate('s1')}>
        <Mini type="switch" view={look} closed={!circuit.parts[1].closed} />
      </button>
    ),
    resistor: (
      <>
        <button type="button" className="chunky" aria-label={text(ui.less)} disabled={ohms === RESISTOR_VALUES[0]} onClick={() => setCircuit(stepOhms(circuit, 'r1', -1))}><Minus /></button>
        <output>{formatOhms(ohms)}</output>
        <button type="button" className="chunky" aria-label={text(ui.more)} disabled={ohms === RESISTOR_VALUES.at(-1)} onClick={() => setCircuit(stepOhms(circuit, 'r1', 1))}><Plus /></button>
      </>
    ),
    led: (
      <button type="button" className="chunky" aria-label={text(ui.flip)} onClick={() => setCircuit(flipPart(circuit, 'd1'))}><Flip /></button>
    ),
  }

  return (
    <dialog ref={dialog} className="info" aria-labelledby="info-title" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="info-body">
        <header>
          <h2 id="info-title">{text(copy.name)}</h2>
          <button type="button" className="round" aria-label={text(ui.close)} onClick={onClose}><Close /></button>
        </header>

        <div className={`demo ${look}`}>
          <svg viewBox="-220 -178 440 320" role="img" aria-label={text(copy.line)}>
            <CircuitLayers circuit={circuit} sim={sim} routes={routes} view={look} marked={topic === 'wire' && !cut ? ['w2'] : undefined} />
            {circuit.parts.map((p) => (
              <rect key={p.id} x={p.x - 60} y={p.y - 60} width="120" height="120" fill="transparent" onClick={() => operate(p.id)} style={{ cursor: topic === p.type && (topic === 'switch' || topic === 'lamp') ? 'pointer' : undefined }} />
            ))}
          </svg>
          <div className="controls">{controls[topic]}</div>
        </div>

        <div className="looks" role="group">
          {(['picture', 'schematic'] as const).map((v) => (
            <button key={v} type="button" className={v} aria-pressed={look === v} onClick={() => setLook(v)}>
              {topic === 'wire' ? <MiniWire view={v} /> : <Mini type={topic} view={v} light="bright" />}
              <span>{text(ui[v])}</span>
            </button>
          ))}
        </div>

        <p className="line">{text(copy.line)}</p>
        <details>
          <summary>{text(ui.deeper)}</summary>
          <p>{text(copy.more)}</p>
        </details>
      </div>
    </dialog>
  )
}
