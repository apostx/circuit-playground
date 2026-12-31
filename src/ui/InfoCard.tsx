import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { schematicOf, schematicSim } from '../circuit/board'
import { flipPart, nextTint, removeWire, setHeat, setShine, setSun, stepValue, tap, toggleBulb, turnKnob, valueOf } from '../circuit/edit'
import { toPart } from '../circuit/geometry'
import { setLean } from '../circuit/tilt'
import { DISPLAY, SIGNS, type Circuit, type Part, type PartType, type Rotation } from '../circuit/types'
import { type InfoTopic, meterText, partText, ui } from '../texts'
import { board, pcb, wires } from '../levels/levels'
import { formatValue, type View } from '../parts/art'
import { turnTowards } from '../parts/turn'
import { BoardLayers } from './BoardView'
import { CircuitLayers, pathData, useRoutes } from './CircuitView'
import { useDeviceLean } from './deviceLean'
import { SoundButton } from './Extras'
import { Close, Flip, Minus, Plus, Scissors, Unscrew, Xray } from './Icons'
import { Mini, MiniTopic } from './Mini'
import { PcbLayers, regionOf } from './PcbView'
import { useSound } from './sound'
import { FollowButton, HeatSlider, KnobSlider, LeanSlider, ShineSlider, Swatch } from './stage'
import { usePress } from './usePress'
import { useSim } from './useSim'
import { VoltView } from './volts'

const part = (id: string, type: PartType, x: number, y: number, rot: Rotation = 0, more: Partial<Part> = {}): Part => ({ id, type, x, y, rot, ...more })
const battery = part('b1', 'battery', -120, 0, 90)
const lamp = part('l1', 'lamp', 120, 0, 90)
const lampLeft = part('l1', 'lamp', -140, 0, 90)

/** A number display that shows each digit from 0 to 9. */
const DIGITS = Array.from({ length: 10 }, (_, n): Circuit => ({
  parts: [part('b1', 'battery', -170, 0, 90), part('n1', 'display', 80, 0)],
  wires: wires('n1.2 b1.1', ...[...SIGNS[n]].map((bar) => `b1.0 n1.${DISPLAY[bar]}`)),
}))

/** Each part gets one tiny working circuit and one thing to try. */
const DEMO: Record<InfoTopic, Circuit> = {
  battery: { parts: [battery, lamp], wires: wires('b1.0 l1.0', 'l1.1 b1.1') },
  lamp: { parts: [battery, lamp], wires: wires('b1.0 l1.0', 'l1.1 b1.1') },
  wire: { parts: [battery, lamp], wires: wires('b1.0 l1.0', 'l1.1 b1.1') },
  volts: {
    parts: [battery, part('v1', 'potentiometer', 0, 0, 90, { ohms: 50, knob: 0.4 }), part('l1', 'lamp', 140, 0, 90)],
    wires: wires('b1.0 v1.0', 'v1.2 b1.1', 'v1.1 l1.0', 'l1.1 b1.1'),
  },
  switch: {
    parts: [battery, part('s1', 'switch', 0, -120, 0, { closed: false }), lamp],
    wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
  },
  button: {
    parts: [battery, part('p1', 'button', 0, -120), lamp],
    wires: wires('b1.0 p1.0', 'p1.1 l1.0', 'l1.1 b1.1'),
  },
  tilt: {
    parts: [battery, part('f1', 'tilt', 0, -120, 0, { lean: 0 }), lamp],
    wires: wires('b1.0 f1.0', 'f1.1 l1.0', 'l1.1 b1.1'),
  },
  buzzer: {
    parts: [battery, part('s1', 'switch', 0, -120, 0, { closed: false }), part('z1', 'buzzer', 120, 0, 90)],
    wires: wires('b1.0 s1.0', 's1.1 z1.0', 'z1.1 b1.1'),
  },
  speaker: {
    parts: [
      part('b1', 'battery', -180, -50, 90), part('u1', 'timer', -30, -50), part('r1', 'resistor', 110, -50, 90, { ohms: 2200 }),
      part('c1', 'capacitor', 180, -50, 90, { uf: 1 }), part('a1', 'speaker', -30, 100, 180),
    ],
    wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.2 r1.1', 'u1.5 r1.0', 'u1.1 u1.5', 'r1.0 c1.0', 'a1.1 b1.1', 'u1.2 a1.0', 'c1.1 b1.1'),
  },
  motor: { parts: [battery, part('e1', 'motor', 120, 0, 90)], wires: wires('b1.0 e1.0', 'e1.1 b1.1') },
  resistor: {
    parts: [battery, part('r1', 'resistor', 0, -120, 0, { ohms: 22 }), lamp],
    wires: wires('b1.0 r1.0', 'r1.1 l1.0', 'l1.1 b1.1'),
  },
  potentiometer: {
    parts: [lampLeft, part('v1', 'potentiometer', 0, -60, 0, { ohms: 50, knob: 0.3 }), part('b1', 'battery', 140, 0, 90)],
    wires: wires('b1.0 v1.2', 'v1.1 l1.0', 'l1.1 b1.1'),
  },
  solar: { parts: [part('y1', 'solar', -120, 0, 90, { shine: 1 }), part('e1', 'motor', 120, 0, 90)], wires: wires('y1.0 e1.0', 'e1.1 y1.1') },
  sensor: {
    parts: [battery, part('o1', 'sensor', 0, -120, 0, { shine: 1 }), part('d1', 'led', 120, 0, 90)],
    wires: wires('b1.0 o1.0', 'o1.1 d1.0', 'd1.1 b1.1'),
  },
  thermistor: {
    parts: [battery, part('h1', 'thermistor', 0, -120, 0, { heat: 0 }), part('d1', 'led', 120, 0, 90)],
    wires: wires('b1.0 h1.0', 'h1.1 d1.0', 'd1.1 b1.1'),
  },
  diode: {
    parts: [battery, part('g1', 'diode', 0, -120), lamp],
    wires: wires('b1.0 g1.0', 'g1.1 l1.0', 'l1.1 b1.1'),
  },
  led: {
    parts: [battery, part('r1', 'resistor', 0, -120, 0, { ohms: 100 }), part('d1', 'led', 120, 0, 90)],
    wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
  },
  display: DIGITS[3],
  capacitor: {
    parts: [
      part('b1', 'battery', -180, 10, 90), part('s1', 'switch', -90, -120, 0, { closed: true }), part('c1', 'capacitor', 0, 10, 90),
      part('r1', 'resistor', 90, -120, 0, { ohms: 220 }), part('d1', 'led', 180, 10, 90),
    ],
    wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 's1.1 c1.0', 'c1.1 b1.1'),
  },
  relay: {
    parts: [
      part('b1', 'battery', -180, -20, 90), part('k1', 'relay', 0, -80),
      part('s1', 'switch', 0, 60, 180, { closed: false }), part('l1', 'lamp', 180, 20, 90),
    ],
    wires: wires('b1.0 k1.2', 'k1.4 l1.0', 'l1.1 b1.1', 'b1.0 k1.0', 'k1.1 s1.0', 's1.1 b1.1'),
  },
  transistor: {
    parts: [
      part('b1', 'battery', -180, 40, 90), part('s1', 'switch', -60, -80, 0, { closed: false }), part('r1', 'resistor', -40, 60, 0, { ohms: 1000 }),
      part('t1', 'transistor', 120, 60), part('l1', 'lamp', 140, -80, 90),
    ],
    wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
  },
  timer: {
    parts: [
      part('b1', 'battery', -180, -40, 90), part('u1', 'timer', -30, -40), part('r1', 'resistor', 110, -40, 90, { ohms: 220 }),
      part('c1', 'capacitor', 180, -40, 90, { uf: 2200 }), part('r2', 'resistor', 40, 120, 0, { ohms: 220 }), part('d1', 'led', -100, 120, 180),
    ],
    wires: wires('b1.0 u1.7', 'b1.1 u1.0', 'u1.2 r1.1', 'u1.5 r1.0', 'u1.1 u1.5', 'r1.0 c1.0', 'd1.1 b1.1', 'u1.2 r2.1', 'r2.0 d1.0', 'c1.1 d1.1'),
  },
  meter: {
    parts: [part('b1', 'battery', -160, 0, 90), part('l1', 'lamp', 0, 0, 90), part('m1', 'meter', 160, 0, 90, { mode: 'V' })],
    wires: wires('b1.0 l1.0', 'l1.1 b1.1', 'l1.0 m1.0', 'l1.1 m1.1'),
  },
  board: board([battery, lamp], ['+1 -1', 'c5 c9'], '+5 a5', '-9 a9'),
  pcb: pcb([13, 6], [battery, lamp], ['4 0', '4 4'], '4,0 4,1 1,1 1,4 4,4', '8,0 8,1 11,1 11,4 8,4'),
}

const TWO_BATTERIES: Circuit = {
  parts: [part('b1', 'battery', -120, -80, 90), part('b2', 'battery', -120, 60, 90), part('l1', 'lamp', 120, 0, 90)],
  wires: wires('b1.0 l1.0', 'l1.1 b2.1', 'b1.1 b2.0'),
}

/** To measure current, the multimeter has to sit in the path of the lamp. */
const IN_PATH: Circuit = {
  parts: [part('b1', 'battery', -160, 20, 90), part('m1', 'meter', 0, -80, 0, { mode: 'A' }), part('l1', 'lamp', 160, 20, 90)],
  wires: wires('b1.0 m1.0', 'm1.1 l1.0', 'l1.1 b1.1'),
}

/** To measure resistance, nothing but the multimeter may push a current. */
const ALONE: Circuit = {
  parts: [part('l1', 'lamp', -80, 0, 90), part('m1', 'meter', 100, 0, 90, { mode: 'Ω' })],
  wires: wires('l1.0 m1.0', 'l1.1 m1.1'),
}

const { x, y, width, height } = regionOf(DEMO.pcb.pcb!)
const demoBox = `${x - 30} ${y - 8} ${width + 60} ${height + 16}`

export function InfoCard({ topic, view, onClose }: { topic: InfoTopic; view: View; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [circuit, setCircuit] = useState(DEMO[topic])
  const [look, setLook] = useState(view)
  const [xray, setXray] = useState(true)
  const { sim } = useSim(circuit)
  useSound(circuit, sim)
  useDeviceLean(circuit, setCircuit)
  const mounted = !!circuit.board || !!circuit.pcb
  const drawn = mounted ? schematicOf(circuit) : circuit
  const routes = useRoutes(drawn)
  const copy = partText[topic]

  useEffect(() => {
    const el = dialog.current!
    if (!el.open) el.showModal()
  }, [])

  const cut = topic === 'wire' && circuit.wires.length < DEMO.wire.wires.length
  const finger = usePress(circuit, setCircuit)
  /** Handlers for whatever has to be held down. */
  const holding = {
    onPointerDown: () => finger.press('p1'), onPointerUp: finger.release, onPointerLeave: finger.release, onPointerCancel: finger.release,
  }
  /** Everything around the knob of the demo turns it, also while the pointer leaves the part. */
  const turning = {
    onPointerDown: (e: PointerEvent<SVGRectElement>) => (e.currentTarget.setPointerCapture(e.pointerId), turn(e)),
    onPointerMove: (e: PointerEvent<SVGRectElement>) => e.currentTarget.hasPointerCapture(e.pointerId) && turn(e),
  }
  function turn(e: PointerEvent<SVGRectElement>) {
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
    if (knob) setCircuit((c) => turnTowards(c, knob.id, toPart(knob, { x, y }), look))
  }
  const switched = circuit.parts.find((p) => p.type === 'switch')
  const knob = circuit.parts.find((p) => p.type === 'potentiometer')
  const sensor = circuit.parts.find((p) => p.type === 'sensor')
  const tilted = circuit.parts.find((p) => p.type === 'tilt')
  const cell = circuit.parts.find((p) => p.type === 'solar')
  const heater = circuit.parts.find((p) => p.type === 'thermistor')
  const operable = topic === 'lamp' ? 'l1' : topic === 'button' ? 'p1' : (switched ?? sensor ?? heater ?? tilted ?? cell)?.id
  const operate = (id: string) => {
    if (id === operable && topic !== 'button') setCircuit(topic === 'lamp' ? toggleBulb(circuit, id) : tap(circuit, id)!)
  }

  const flick = (
    <button type="button" className="chunky" aria-label={partText.switch.name} aria-pressed={!!switched?.closed} onClick={() => operate('s1')}>
      <Mini type="switch" view={look} closed={!switched?.closed} />
    </button>
  )
  const flip = (id: string) => (
    <button type="button" className="chunky" aria-label={ui.flip} onClick={() => setCircuit(flipPart(circuit, id))}><Flip /></button>
  )
  const stepper = (id: string) => {
    const p = circuit.parts.find((q) => q.id === id)
    const v = p && valueOf(p)
    return v && (
      <>
        <button type="button" className="chunky" aria-label={ui.less} disabled={v.value === v.values[0]} onClick={() => setCircuit(stepValue(circuit, id, -1))}><Minus /></button>
        <output translate="no">{formatValue(p)}</output>
        <button type="button" className="chunky" aria-label={ui.more} disabled={v.value === v.values.at(-1)} onClick={() => setCircuit(stepValue(circuit, id, 1))}><Plus /></button>
      </>
    )
  }

  const digit = DIGITS.indexOf(circuit)
  const count = (by: 1 | -1) => (
    <button type="button" className="chunky" aria-label={by > 0 ? ui.more : ui.less} disabled={!DIGITS[digit + by]} onClick={() => setCircuit(DIGITS[digit + by])}>{by > 0 ? <Plus /> : <Minus />}</button>
  )

  const controls: Record<InfoTopic, ReactNode> = {
    battery: (
      <>
        {[DEMO.battery, TWO_BATTERIES].map((c, i) => (
          <button key={i} type="button" className="chunky" aria-pressed={circuit === c} aria-label={`${i + 1} × ${copy.name}`} onClick={() => setCircuit(c)}>
            {Array.from({ length: i + 1 }, (_, k) => <Mini key={k} type="battery" view={look} />)}
          </button>
        ))}
      </>
    ),
    lamp: (
      <button type="button" className="chunky" aria-label={circuit.parts[1].out ? ui.screwIn : ui.unscrew} aria-pressed={!!circuit.parts[1].out} onClick={() => operate('l1')}><Unscrew /></button>
    ),
    wire: (
      <button type="button" className="chunky" aria-label={ui.cut} aria-pressed={cut} onClick={() => setCircuit(cut ? DEMO.wire : removeWire(circuit, 'w2'))}><Scissors /></button>
    ),
    switch: flick,
    button: (
      <button
        type="button" className="chunky hold" aria-label={partText.button.name} aria-pressed={!!circuit.parts[1].closed} {...holding}
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && finger.press('p1')} onKeyUp={finger.release} onBlur={finger.release}
      >
        <Mini type="button" view={look} closed />
      </button>
    ),
    buzzer: <>{flick}{flip('z1')}<SoundButton className="chunky" /></>,
    speaker: <>{stepper('r1')}<SoundButton className="chunky" /></>,
    motor: flip('e1'),
    diode: flip('g1'),
    resistor: stepper('r1'),
    volts: knob && <KnobSlider part={knob} onTurn={(to) => setCircuit(turnKnob(circuit, knob.id, to))} />,
    potentiometer: knob && <KnobSlider part={knob} onTurn={(to) => setCircuit(turnKnob(circuit, knob.id, to))} />,
    solar: cell && <ShineSlider part={cell} onShine={(to) => setCircuit(setSun(circuit, to))} />,
    sensor: sensor && <ShineSlider part={sensor} onShine={(to) => setCircuit(setShine(circuit, sensor.id, to))} />,
    tilt: tilted && <><LeanSlider lean={tilted.lean!} onLean={(to) => setCircuit(setLean(circuit, to))} />{flip('f1')}<FollowButton /></>,
    thermistor: heater && <HeatSlider part={heater} onHeat={(to) => setCircuit(setHeat(circuit, heater.id, to))} />,
    display: <>{count(-1)}<output translate="no">{digit}</output>{count(1)}</>,
    capacitor: <>{flick}{stepper('c1')}</>,
    relay: flick,
    transistor: flick,
    timer: stepper('r1'),
    meter: (
      <>
        {([['V', DEMO.meter], ['A', IN_PATH], ['Ω', ALONE]] as const).map(([mode, c]) => (
          <button key={mode} type="button" className="chunky" aria-pressed={circuit === c} aria-label={ui.measure[mode]} onClick={() => setCircuit(c)}>
            <b className="letter" translate="no">{mode}</b>
          </button>
        ))}
      </>
    ),
    board: (
      <button type="button" className="chunky" aria-label={ui.xray} aria-pressed={xray} disabled={look === 'schematic'} onClick={() => setXray(!xray)}><Xray /></button>
    ),
    pcb: (
      <button type="button" className="chunky" aria-label={ui.hideParts} aria-pressed={!xray} disabled={look === 'schematic'} onClick={() => setXray(!xray)}><Xray /></button>
    ),
    led: <>{flip('d1')}<button type="button" className="chunky" aria-label={ui.recolor} onClick={() => setCircuit(nextTint(circuit, 'd1'))}><Swatch tint={circuit.parts.find((p) => p.id === 'd1')?.tint} /></button></>,
  }

  return (
    <dialog ref={dialog} className="info" aria-labelledby="info-title" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="info-body">
        <header>
          <h2 id="info-title">{copy.name}</h2>
          <button type="button" className="round" aria-label={ui.close} onClick={onClose}><Close /></button>
        </header>

        <p className="what">{copy.what}</p>

        <VoltView value={topic === 'volts'}>
        <div className={`demo ${look}`}>
          {circuit.pcb && look === 'picture' ? (
            <svg viewBox={demoBox} role="img" aria-label={copy.name}><PcbLayers circuit={circuit} sim={sim} side={0} check={null} parts={xray ? 'solid' : 'hidden'} /></svg>
          ) : circuit.board && look === 'picture' ? (
            <svg viewBox="-240 -172 480 336" role="img" aria-label={copy.name}><BoardLayers circuit={circuit} sim={sim} xray={xray} /></svg>
          ) : (
            <svg viewBox="-240 -178 480 336" role="img" aria-label={copy.name}>
              <CircuitLayers circuit={drawn} sim={mounted ? schematicSim(drawn, sim) : sim} routes={routes} view={look} marked={topic === 'wire' && !cut ? ['w2'] : undefined} />
              {topic === 'wire' && !cut && <path d={pathData(routes.paths.w2, 0)} fill="none" stroke="transparent" strokeWidth="40" style={{ cursor: 'pointer' }} onClick={() => setCircuit(removeWire(circuit, 'w2'))} />}
              {circuit.parts.map((p) => (
                <rect key={p.id} x={p.x - 60} y={p.y - 60} width="120" height="120" fill="transparent" onClick={() => operate(p.id)} {...(p.type === 'button' ? holding : p.type === 'potentiometer' && turning)} style={{ cursor: p.id === operable ? 'pointer' : undefined, touchAction: p.type === 'button' || p.type === 'potentiometer' ? 'none' : undefined }} />
              ))}
            </svg>
          )}
        </div>
        </VoltView>
        <div className="try">
          <p>{topic === 'meter' ? meterText[circuit.parts.find((p) => p.type === 'meter')!.mode!] : copy.tryIt}</p>
          <div className="controls">{controls[topic]}</div>
        </div>

        <div className="looks" role="group">
          {(['picture', 'schematic'] as const).map((v) => (
            <button key={v} type="button" className={v} aria-pressed={look === v} onClick={() => setLook(v)}>
              <MiniTopic topic={topic} view={v} />
              <span>{ui[v]}</span>
            </button>
          ))}
        </div>

        <details>
          <summary>{ui.deeper}</summary>
          <p>{copy.more}</p>
        </details>
      </div>
    </dialog>
  )
}
