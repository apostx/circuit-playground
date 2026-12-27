import { describe, expect, it } from 'vitest'
import { board, wires } from '../levels/levels'
import {
  addToBoard, jump, looseHoles, moveOnBoard, plug, schematicOf, schematicSim, stripCurrents, turnOnBoard,
} from './board'
import { addPart, canConnect, connect, flipPart, historyReducer, movePart, parseCircuit, press, release, removePart, removeWire, rotatePart, setMode, startHistory, stepValue, toggleSwitch } from './edit'
import { Engine } from './engine'
import { tooClose, pinPosition, pinsOf } from './geometry'
import { hole, holeName, holePosition, HOLES, isStiff, plugged, stripOf } from './holes'
import { readingOf } from './meter'
import { route } from './router'
import { IDLE, simulate } from './simulate'
import { BATTERY_OHMS, BATTERY_VOLTS, LAMP_OHMS, MOTOR_OHMS, solve } from './solver'
import { DISPLAY, TIMER, BOARD_PARTS, EMPTY, PART_TYPES, RESISTOR_VALUES, type Circuit, type Part, type PartType, type Rotation } from './types'

const part = (id: string, type: PartType, extra: Partial<Part> = {}): Part => ({ id, type, x: 0, y: 0, rot: 0, ...extra })
const circuit = (parts: Part[], ...list: string[]): Circuit => ({ parts, wires: wires(...list) })

const b = part('b1', 'battery')
const l1 = part('l1', 'lamp')
const l2 = part('l2', 'lamp')

describe('solver', () => {
  it('lights one lamp with the current Ohm predicts', () => {
    const s = solve(circuit([b, l1], 'b1.0 l1.0', 'l1.1 b1.1'))
    expect(s.ok).toBe(true)
    expect(s.parts.l1.current).toBeCloseTo(BATTERY_VOLTS / (LAMP_OHMS + BATTERY_OHMS), 3)
    // Out of the + pin, through the lamp, back into the - pin.
    expect(s.parts.b1.current).toBeCloseTo(-s.parts.l1.current, 6)
    expect(s.wires.w1).toBeCloseTo(s.parts.l1.current, 6)
    expect(s.wires.w2).toBeCloseTo(s.parts.l1.current, 6)
  })

  it('carries no current through a broken loop', () => {
    const sim = simulate(circuit([b, l1], 'b1.0 l1.0'))
    expect(sim.status).toBe('open')
    expect(sim.parts.l1.light).toBe(0)
    expect(sim.wires.w1.current).toBeCloseTo(0, 9)
  })

  it('turns a motor with the current, faster with more voltage, and stops it when it is too much', () => {
    const e1 = part('e1', 'motor')
    const forward = simulate(circuit([b, e1], 'b1.0 e1.0', 'e1.1 b1.1')).parts.e1
    expect(forward.current).toBeCloseTo(BATTERY_VOLTS / (MOTOR_OHMS + BATTERY_OHMS), 3)
    expect(forward.speed).toBeCloseTo(1, 1)
    expect(simulate(circuit([b, e1], 'b1.0 e1.1', 'e1.0 b1.1')).parts.e1.speed).toBeCloseTo(-1, 1)
    const row = (n: number) => {
      const batteries = Array.from({ length: n }, (_, i) => part(`b${i + 1}`, 'battery'))
      const links = batteries.slice(1).map((_, i) => `b${i + 1}.1 b${i + 2}.0`)
      return simulate(circuit([...batteries, e1], 'b1.0 e1.0', `e1.1 b${n}.1`, ...links)).parts.e1
    }
    expect(row(2)).toMatchObject({ over: false })
    expect(row(2).speed).toBeCloseTo(2, 1)
    expect(row(3)).toMatchObject({ over: true, speed: 0 })
  })

  it('dims lamps in series and keeps lamps in parallel bright', () => {
    const series = simulate(circuit([b, l1, l2], 'b1.0 l1.0', 'l1.1 l2.0', 'l2.1 b1.1'))
    expect(series.parts.l1.light).toBeCloseTo(0.25, 1)
    const parallel = simulate(circuit([b, l1, l2], 'b1.0 l1.0', 'l1.1 b1.1', 'l1.0 l2.0', 'l2.1 l1.1'))
    expect(parallel.parts.l1.light).toBeGreaterThan(0.95)
    expect(parallel.parts.l2.light).toBeGreaterThan(0.95)
    expect(parallel.wires.w1.current).toBeCloseTo(2 * parallel.parts.l2.current, 2)
  })

  it('tells a short circuit from an open one and marks only the hot path', () => {
    const sim = simulate(circuit([b, l1], 'b1.0 l1.0', 'l1.1 b1.1', 'l1.0 l1.1'))
    expect(sim.status).toBe('short')
    expect(sim.parts.b1.over).toBe(true)
    expect(sim.parts.l1.light).toBeLessThan(0.02)
    expect(sim.wires.w3.hot).toBe(true)
  })

  it('stays closed and safe when a lamp is bypassed by an open switch', () => {
    const s1 = part('s1', 'switch', { closed: false })
    const c = circuit([b, l1, s1], 'b1.0 l1.0', 'l1.1 b1.1', 's1.0 l1.0', 's1.1 l1.1')
    expect(simulate(c).status).toBe('closed')
    expect(simulate(toggleSwitch(c, 's1')).status).toBe('short')
  })

  it('makes the LED one-way, and overloads it without a resistor', () => {
    const d = part('d1', 'led')
    const r = part('r1', 'resistor', { ohms: 220 })
    const good = simulate(circuit([b, r, d], 'b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'))
    expect(good.status).toBe('closed')
    expect(good.parts.d1.current).toBeGreaterThan(0.009)
    expect(good.parts.d1.current).toBeLessThan(0.013)
    const reversed = simulate(circuit([b, r, d], 'b1.0 r1.0', 'r1.1 d1.1', 'd1.0 b1.1'))
    expect(reversed.status).toBe('blocked')
    expect(reversed.parts.d1).toMatchObject({ reversed: true, light: 0 })
    const naked = simulate(circuit([b, d], 'b1.0 d1.0', 'd1.1 b1.1'))
    expect(naked.status).toBe('overload')
    expect(naked.parts.d1.over).toBe(true)
  })

  it('handles two batteries: helping, opposing and side by side', () => {
    const b2 = part('b2', 'battery')
    const helping = simulate(circuit([b, b2, l1], 'b1.0 l1.0', 'l1.1 b2.1', 'b2.0 b1.1'))
    expect(helping.parts.l1.light).toBeGreaterThan(3.5)
    const opposing = simulate(circuit([b, b2, l1], 'b1.0 l1.0', 'l1.1 b2.0', 'b2.1 b1.1'))
    expect(opposing.parts.l1.light).toBeCloseTo(0, 6)
    const sideBySide = simulate(circuit([b, b2, l1], 'b1.0 l1.0', 'l1.1 b1.1', 'b1.0 b2.0', 'b1.1 b2.1'))
    expect(sideBySide.status).toBe('closed')
    expect(sideBySide.parts.l1.light).toBeCloseTo(1, 1)
  })

  it('converges and conserves current on random circuits', () => {
    let seed = 7
    const random = (n: number) => ((seed = (seed * 48271) % 2147483647), seed % n)
    const types: PartType[] = ['battery', 'lamp', 'switch', 'resistor', 'led', 'meter']
    for (let run = 0; run < 400; run++) {
      const count = 3 + random(8)
      let c: Circuit = { parts: [], wires: [] }
      for (let i = 0; i < count; i++) {
        c.parts.push(part(`p${i}`, i === 0 ? 'battery' : types[random(6)], { closed: random(2) === 0, ohms: [10, 100, 1000][random(3)], mode: random(2) ? 'V' : 'A', fault: random(6) === 0 }))
      }
      for (let i = 0; i < count * 2; i++) {
        c = connect(c, { part: `p${random(count)}`, pin: random(2) as 0 | 1 }, { part: `p${random(count)}`, pin: random(2) as 0 | 1 })
      }
      const s = solve(c)
      expect(s.ok, `run ${run}`).toBe(true)
      for (const p of c.parts) {
        for (const pin of [0, 1] as const) {
          let sum = pin === 0 ? s.parts[p.id].current : -s.parts[p.id].current
          for (const w of c.wires) {
            if (w.a.part === p.id && w.a.pin === pin) sum += s.wires[w.id]
            if (w.b.part === p.id && w.b.pin === pin) sum -= s.wires[w.id]
          }
          expect(Math.abs(sum), `run ${run} ${p.id}.${pin}`).toBeLessThan(1e-4)
        }
      }
    }
  })
})

describe('multimeter', () => {
  const m = (mode: Part['mode']) => part('m1', 'meter', { mode })
  const shows = (c: Circuit) => readingOf(c.parts.find((p) => p.id === 'm1')!, simulate(c).parts.m1)
  const loop = ['b1.0 l1.0', 'l1.1 b1.1']

  it('measures voltage across a part without disturbing it', () => {
    const c = circuit([b, l1, m('V')], ...loop, 'l1.0 m1.0', 'l1.1 m1.1')
    expect(shows(c)).toBe('4.5 V')
    expect(simulate(c).parts.l1.light).toBeCloseTo(simulate(circuit([b, l1], ...loop)).parts.l1.light, 5)
    expect(shows(flipPart(c, 'm1'))).toBe('-4.5 V')
    expect(shows(circuit([b, l1, m('V')], ...loop, 'l1.0 m1.0'))).toBe('0 V')
    expect(shows(circuit([b, l1, m('V')], ...loop, 'l1.0 m1.0', 'b1.0 m1.1'))).toBe('0 V')
  })

  it('measures current in the path, and is a short circuit across the battery', () => {
    const c = circuit([b, l1, m('A')], 'b1.0 m1.0', 'm1.1 l1.0', 'l1.1 b1.1')
    expect(shows(c)).toBe('300 mA')
    expect(shows(flipPart(c, 'm1'))).toBe('-300 mA')
    expect(simulate(c).parts.l1.light).toBeGreaterThan(0.95)
    const across = circuit([b, m('A')], 'b1.0 m1.0', 'm1.1 b1.1')
    expect(shows(across)).toBe('MAX mA')
    expect(simulate(across).status).toBe('short')
  })

  it('stops the current in the path when it is set to volts', () => {
    const sim = simulate(circuit([b, l1, m('V')], 'b1.0 m1.0', 'm1.1 l1.0', 'l1.1 b1.1'))
    expect(sim.parts.l1.light).toBeLessThan(1e-9)
    expect(sim.status).toBe('measuring')
  })

  it('shows as many digits as are worth comparing', () => {
    const text = (mode: 'V' | 'A', value: number) => readingOf(m(mode), { ...IDLE, volts: value, current: value })
    expect([4.4995, 9, 13.46, 0.04, -0.04, -2.25].map((v) => text('V', v))).toEqual(['4.5 V', '9 V', '13.5 V', '0 V', '0 V', '-2.2 V'])
    expect([0.298, 0.0449, 0.00963, 0.0995, 1.234, 0.0000004, -0.0204].map((v) => text('A', v)))
      .toEqual(['300 mA', '45 mA', '9.6 mA', '100 mA', '1230 mA', '0 mA', '-20 mA'])
  })

  it('finds an empty battery and a broken bulb', () => {
    const empty = part('b1', 'battery', { fault: true })
    expect(shows(circuit([empty, m('V')], 'b1.0 m1.0', 'm1.1 b1.1'))).toBe('0.5 V')
    expect(simulate(circuit([empty, l1], ...loop)).parts.l1.light).toBeLessThan(0.01)
    const broken = part('l2', 'lamp', { fault: true })
    const chain = ['b1.0 l1.0', 'l1.1 l2.0', 'l2.1 b1.1']
    expect(shows(circuit([b, l1, broken, m('V')], ...chain, 'l2.0 m1.0', 'l2.1 m1.1'))).toBe('4.5 V')
    expect(shows(circuit([b, l1, broken, m('V')], ...chain, 'l1.0 m1.0', 'l1.1 m1.1'))).toBe('0 V')
  })

  it('follows a capacitor while it fills', () => {
    const c = part('c1', 'capacitor', { uf: 10000 })
    const engine = new Engine(circuit([b, part('r1', 'resistor', { ohms: 100 }), c, m('V')], 'b1.0 r1.0', 'r1.1 c1.0', 'c1.1 b1.1', 'c1.0 m1.0', 'c1.1 m1.1'))
    const volts = () => parseFloat(readingOf(m('V'), engine.sim.parts.m1))
    engine.run(0.5)
    const early = volts()
    expect(early).toBeGreaterThan(1)
    engine.run(8)
    expect(early).toBeLessThan(3)
    expect(volts()).toBe(4.5)
  })

  describe('on ohms', () => {
    const r = (id: string, ohms: number) => part(id, 'resistor', { ohms })
    const [r1, r2] = [r('r1', 100), r('r2', 220)]

    it('measures parts without a battery, alone, in a row and side by side', () => {
      expect(shows(circuit([m('Ω')]))).toBe('OL Ω')
      expect(shows(circuit([m('Ω')], 'm1.0 m1.1'))).toBe('0 Ω')
      for (const ohms of RESISTOR_VALUES) {
        const c = circuit([r('r1', ohms), m('Ω')], 'm1.0 r1.0', 'm1.1 r1.1')
        expect(shows(c)).toBe(ohms >= 1000 ? `${ohms / 1000} kΩ` : `${ohms} Ω`)
        expect(shows(flipPart(c, 'm1'))).toBe(shows(c))
        expect(simulate(c).status).toBe('measuring')
      }
      expect(shows(circuit([l1, m('Ω')], 'm1.0 l1.0', 'm1.1 l1.1'))).toBe('15 Ω')
      expect(shows(circuit([r1, r2, m('Ω')], 'm1.0 r1.0', 'r1.1 r2.0', 'r2.1 m1.1'))).toBe('320 Ω')
      expect(shows(circuit([r2, r('r3', 1000), m('Ω')], 'm1.0 r2.0', 'r2.1 r3.0', 'r3.1 m1.1'))).toBe('1.22 kΩ')
      expect(shows(circuit([r1, r2, m('Ω')], 'm1.0 r1.0', 'm1.1 r1.1', 'r1.0 r2.0', 'r2.1 r1.1'))).toBe('69 Ω')
    })

    it('finds gaps: a broken bulb, an open switch and an LED, which it is too weak for', () => {
      const across = (p: Part) => simulate(circuit([p, m('Ω')], `m1.0 ${p.id}.0`, `m1.1 ${p.id}.1`))
      for (const p of [part('l1', 'lamp', { fault: true }), part('s1', 'switch', { closed: false }), part('d1', 'led')]) {
        expect(across(p).parts.m1.ohms).toBe(Infinity)
        expect(across(p).status).toBe('open')
      }
      expect(across(part('s1', 'switch', { closed: true })).parts.m1.ohms).toBeCloseTo(0, 1)
      // It never lights a lamp either.
      expect(across(l1).parts.l1.light).toBeLessThan(0.004)
    })

    it('needs a circuit without a battery, and does not disturb one that has it', () => {
      const lit = circuit([b, l1, m('Ω')], ...loop, 'l1.0 m1.0', 'l1.1 m1.1')
      expect(shows(lit)).toBe('Err Ω')
      expect(simulate(lit)).toMatchObject({ status: 'live' })
      expect(simulate(lit).parts.l1.light).toBeCloseTo(simulate(circuit([b, l1], ...loop)).parts.l1.light, 5)
      expect(shows(circuit([b, m('Ω')], 'b1.0 m1.0', 'b1.1 m1.1'))).toBe('Err Ω')
      // One cut is enough, because the battery then has no way back.
      expect(shows(removeWire(lit, 'w2'))).toBe('15 Ω')
      // A battery that reaches the part with one end only is no problem.
      expect(shows(circuit([b, l1, r1, m('Ω')], ...loop, 'r1.0 l1.0', 'r1.0 m1.0', 'r1.1 m1.1'))).toBe('100 Ω')
    })

    it('sees a capacitor fill up until nothing flows', () => {
      const c = part('c1', 'capacitor', { uf: 1000 })
      const engine = new Engine(circuit([c, m('Ω')], 'm1.0 c1.0', 'm1.1 c1.1'))
      engine.run(0.02)
      expect(engine.sim.parts.m1.ohms).toBeLessThan(100)
      engine.run(0.1)
      expect(engine.sim.parts.m1.ohms).toBeGreaterThan(100)
      engine.run(2)
      expect(readingOf(m('Ω'), engine.sim.parts.m1)).toBe('OL Ω')
      // Charged by a battery, it pushes back at first.
      const charged = new Engine(circuit([b, c, m('V')], 'b1.0 c1.0', 'b1.1 c1.1'))
      charged.run(1)
      charged.load(circuit([b, c, m('Ω')], 'm1.0 c1.0', 'm1.1 c1.1'))
      charged.run(0.02)
      expect(charged.sim).toMatchObject({ status: 'stored', parts: { m1: { ohms: NaN } } })
      charged.run(3)
      expect(readingOf(m('Ω'), charged.sim.parts.m1)).toBe('OL Ω')
    })

    it('works on a breadboard too', () => {
      const c = board([{ ...l1 }, m('Ω')], ['c3 c6', 'e3 e6'])
      expect(shows(c)).toBe('15 Ω')
    })
  })

  it('has probes instead of pads on a circuit board, and keeps its setting when saved', () => {
    const c = circuit([b, m('A')], 'b1.0 m1.0')
    expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
    expect(parseCircuit({ ...c, parts: [b, part('m1', 'meter')] })).toBeNull()
    expect(parseCircuit({ parts: [{ ...m('V'), pads: [0, 4] }], wires: [], pcb: { cols: 9, rows: 7, sides: 1, copper: [] } })).toBeNull()
    expect(setMode(c, 'm1', 'A')).toBe(c)
    expect(setMode(c, 'm1', 'V').parts[1].mode).toBe('V')
  })
})

describe('engine', () => {
  const s1 = part('s1', 'switch', { closed: true })
  const c1 = part('c1', 'capacitor', { uf: 1000 })
  const k1 = part('k1', 'relay')
  const r1 = part('r1', 'resistor', { ohms: 1000 })

  it('charges a capacitor along the textbook curve', () => {
    const engine = new Engine(circuit([b, r1, c1], 'b1.0 r1.0', 'r1.1 c1.0', 'c1.1 b1.1'))
    engine.run(1)
    expect(engine.sim.parts.c1.volts).toBeCloseTo(BATTERY_VOLTS * (1 - Math.exp(-1)), 1)
    engine.run(1)
    expect(engine.sim.parts.c1.volts).toBeCloseTo(BATTERY_VOLTS * (1 - Math.exp(-2)), 1)
  })

  it('keeps the charge when a switch opens, and does not call the first surge a short circuit', () => {
    const c = circuit([b, s1, c1], 'b1.0 s1.0', 's1.1 c1.0', 'c1.1 b1.1')
    const engine = new Engine(c)
    for (let i = 0; i < 20; i++) {
      engine.run(0.02)
      expect(engine.sim.status).not.toBe('short')
    }
    engine.load(toggleSwitch(c, 's1'))
    engine.run(3)
    expect(engine.sim.parts.c1.volts).toBeCloseTo(BATTERY_VOLTS, 1)
  })

  it('still reports a lasting short circuit and a capacitor that is the wrong way round', () => {
    const short = new Engine(circuit([b, c1], 'b1.0 c1.0', 'c1.1 b1.1', 'b1.0 b1.1'))
    short.run(0.5)
    expect(short.sim.status).toBe('short')
    const reversed = new Engine(circuit([b, c1], 'b1.0 c1.1', 'c1.0 b1.1'))
    reversed.run(0.5)
    expect(reversed.sim.status).toBe('polarity')
    expect(reversed.sim.parts.c1.over).toBe(true)
  })

  it('lets a motor run up and down slowly', () => {
    // The relay is there only because circuits without one need no engine.
    const c = circuit([b, s1, part('e1', 'motor'), k1], 'b1.0 s1.0', 's1.1 e1.0', 'e1.1 b1.1')
    const engine = new Engine(toggleSwitch(c, 's1'))
    engine.run(0.1)
    expect(engine.sim.parts.e1.speed).toBeCloseTo(0, 2)
    engine.load(c)
    engine.run(0.04)
    expect(engine.sim.parts.e1.speed).toBeGreaterThan(0.1)
    expect(engine.sim.parts.e1.speed).toBeLessThan(0.6)
    engine.run(1)
    expect(engine.sim.parts.e1.speed).toBeCloseTo(1, 1)
    engine.load(toggleSwitch(c, 's1'))
    engine.run(0.04)
    expect(engine.sim.parts.e1.speed).toBeGreaterThan(0.4)
    engine.run(1)
    expect(engine.sim.parts.e1.speed).toBeCloseTo(0, 1)
  })

  it('calls even a brief short circuit one when no capacitor explains it', () => {
    const engine = new Engine(circuit([b, k1], 'b1.0 b1.1', 'b1.0 k1.0', 'k1.1 b1.1'))
    engine.run(0.02)
    expect(engine.sim.status).toBe('short')
  })

  it('moves the relay lever only with enough voltage, and holds it with less', () => {
    const at = (ohms: number) => circuit([b, part('r1', 'resistor', { ohms }), k1], 'b1.0 r1.0', 'r1.1 k1.0', 'k1.1 b1.1')
    const engine = new Engine(at(47))
    engine.run(0.2)
    expect(engine.sim.parts.k1.pulled).toBe(false)
    engine.load(at(10))
    engine.run(0.2)
    expect(engine.sim.parts.k1.pulled).toBe(true)
    engine.load(at(100))
    engine.run(0.2)
    expect(engine.sim.parts.k1.pulled).toBe(true)
    engine.load(at(1000))
    engine.run(0.2)
    expect(engine.sim.parts.k1.pulled).toBe(false)
  })

  it('blinks at the rate the parts produce, the same whatever the frame length', () => {
    const blinker = (uf: number) => circuit(
      [b, k1, part('r1', 'resistor', { ohms: 22 }), part('c1', 'capacitor', { uf }), l1],
      'b1.0 k1.2', 'k1.3 r1.0', 'r1.1 k1.0', 'k1.1 b1.1', 'k1.0 c1.0', 'c1.1 b1.1', 'k1.4 l1.0', 'l1.1 b1.1',
    )
    const rate = (uf: number, frame: number) => {
      const engine = new Engine(blinker(uf))
      while (engine.time < 6) engine.run(frame)
      expect(engine.sim.status).toBe('blinking')
      return engine.rate!
    }
    expect(rate(4700, 0.033)).toBeCloseTo(rate(4700, 0.007), 1)
    expect(rate(4700, 0.033)).toBeGreaterThan(1.7 * rate(10000, 0.033))
    // A filament cannot follow faster changes: they blur into a steady glow.
    const fast = new Engine(blinker(470))
    fast.run(3)
    expect(fast.sim.status).toBe('rattling')
    expect(fast.rate).toBeNull()
  })

  it('stays stable on random circuits with every kind of part', () => {
    let seed = 11
    const random = (n: number) => ((seed = (seed * 48271) % 2147483647), seed % n)
    for (let run = 0; run < 60; run++) {
      const count = 3 + random(7)
      let c: Circuit = { parts: [], wires: [] }
      for (let i = 0; i < count; i++) {
        c.parts.push(part(`p${i}`, i === 0 ? 'battery' : PART_TYPES[random(PART_TYPES.length)], { closed: random(2) === 0, ohms: [10, 100, 1000][random(3)], uf: [470, 10000][random(2)] }))
      }
      const pin = () => {
        const all = pinsOf(c.parts[random(count)])
        return all[random(all.length)]
      }
      for (let i = 0; i < count * 2; i++) c = connect(c, pin(), pin())
      const engine = new Engine(c)
      for (let i = 0; i < 20; i++) engine.run(0.05)
      expect(engine.sim.status, `run ${run}`).not.toBe('unknown')
      for (const p of Object.values(engine.sim.parts)) expect(Number.isFinite(p.current) && Number.isFinite(p.light)).toBe(true)
    }
  })
})

describe('router', () => {
  const at = (id: string, type: PartType, x: number, y: number, rot: Rotation = 0) => part(id, type, { x, y, rot })
  const loop = circuit([at('b1', 'battery', -200, 0, 90), at('l1', 'lamp', 200, 0, 90)], 'b1.0 l1.0', 'l1.1 b1.1')

  it('joins the right pins with right-angled steps', () => {
    const { paths, junctions } = route(loop)
    for (const w of loop.wires) {
      const path = paths[w.id]
      const pos = (end: typeof w.a) => pinPosition(loop.parts.find((p) => p.id === end.part)!, end.pin)
      expect(path[0]).toEqual(pos(w.a))
      expect(path.at(-1)).toEqual(pos(w.b))
      for (let i = 1; i < path.length; i++) expect(path[i].x === path[i - 1].x || path[i].y === path[i - 1].y).toBe(true)
    }
    expect(junctions).toEqual([])
  })

  it('finds a tidy route between any two pins on a crowded bench', () => {
    let c = EMPTY
    for (let i = 0; i < 24; i++) c = addPart(c, i % 3 ? 'lamp' : 'battery', 0, 0)
    const pins = c.parts.flatMap((p) => [{ part: p.id, pin: 0 as const }, { part: p.id, pin: 1 as const }])
    for (let i = 0; i < pins.length; i++) {
      const [from, to] = [pins[i], pins[(i * 7 + 5) % pins.length]]
      if (canConnect(c, from, to)) c = connect(c, from, to)
    }
    expect(c.wires.length).toBeGreaterThan(40)
    for (const path of Object.values(route(c).paths)) {
      for (let i = 1; i < path.length; i++) expect(path[i].x === path[i - 1].x || path[i].y === path[i - 1].y).toBe(true)
    }
  })

  it('marks a junction only where wires really join', () => {
    const joined = circuit(loop.parts, 'b1.0 l1.0', 'l1.1 b1.1', 'l1.0 l1.1')
    expect(route(joined).junctions.length).toBe(2)
    const crossing = circuit(
      [at('l1', 'lamp', -200, 0), at('l2', 'lamp', 200, 0), at('r1', 'resistor', 0, -200, 90), at('r2', 'resistor', 0, 200, 90)],
      'l1.1 l2.0', 'r1.1 r2.0',
    )
    expect(route(crossing).junctions).toEqual([])
  })
})

describe('editing', () => {
  it('never drops parts on top of each other', () => {
    let c = EMPTY
    for (let i = 0; i < 8; i++) c = addPart(c, 'lamp', 0, 0)
    c = movePart(c, 'l1', c.parts[4].x + 5, c.parts[4].y - 3)
    c = rotatePart(c, 'l2')
    for (const p of c.parts) for (const q of c.parts) if (p !== q) expect(tooClose(p, q)).toBe(false)
  })

  it('takes the wires along when a part is removed', () => {
    const c = circuit([b, l1], 'b1.0 l1.0', 'l1.1 b1.1')
    expect(removePart(c, 'l1')).toEqual({ parts: [b], wires: [] })
  })

  it('ignores a duplicate or self connection', () => {
    const c = circuit([b, l1], 'b1.0 l1.0')
    expect(connect(c, { part: 'l1', pin: 0 }, { part: 'b1', pin: 0 })).toBe(c)
    expect(connect(c, { part: 'l1', pin: 0 }, { part: 'l1', pin: 0 })).toBe(c)
  })

  it('undoes edits but leaves switches as the learner set them', () => {
    let h = startHistory({ parts: [part('s1', 'switch', { closed: false })], wires: [] })
    h = historyReducer(h, { type: 'edit', circuit: addPart(h.present, 'lamp', 300, 0) })
    h = historyReducer(h, { type: 'operate', circuit: toggleSwitch(h.present, 's1') })
    h = historyReducer(h, { type: 'undo' })
    expect(h.present.parts).toHaveLength(1)
    expect(h.present.parts[0].closed).toBe(true)
    h = historyReducer(h, { type: 'redo' })
    expect(h.present.parts).toHaveLength(2)
  })

  it('closes a push button only while it is pressed', () => {
    const c = circuit([b, l1, part('p1', 'button')], 'b1.0 p1.0', 'p1.1 l1.0', 'l1.1 b1.1')
    expect(simulate(c).parts.l1.light).toBeCloseTo(0, 6)
    const held = press(c, 'p1')
    expect(simulate(held).parts.l1.light).toBeGreaterThan(0.95)
    expect(simulate(release(held)).parts.l1.light).toBeCloseTo(0, 6)
    expect(release(c)).toBe(c)
    // One finger: the next button takes over.
    const two = addPart(c, 'button', 200, 0)
    const id = two.parts.at(-1)!.id
    expect(press(press(two, 'p1'), id).parts.filter((p) => p.closed).map((p) => p.id)).toEqual([id])
  })

  it('never saves, edits or undoes a button into its pressed state', () => {
    const c = circuit([part('p1', 'button')])
    expect(parseCircuit(JSON.parse(JSON.stringify(press(c, 'p1'))))!.parts[0].closed).toBeUndefined()
    let h = startHistory(c)
    h = historyReducer(h, { type: 'operate', circuit: press(h.present, 'p1') })
    expect(h.present.parts[0].closed).toBe(true)
    h = historyReducer(h, { type: 'edit', circuit: addPart(h.present, 'lamp', 300, 0) })
    expect(h.present.parts[0].closed).toBeUndefined()
    h = historyReducer(h, { type: 'operate', circuit: press(h.present, 'p1') })
    h = historyReducer(h, { type: 'undo' })
    expect(h.present.parts[0].closed).toBeUndefined()
  })

  it('stops at the ends of the resistor range', () => {
    let c = circuit([part('r1', 'resistor', { ohms: 22 })])
    c = stepValue(stepValue(stepValue(c, 'r1', -1), 'r1', -1), 'r1', -1)
    expect(c.parts[0].ohms).toBe(10)
  })

  it('rejects damaged saved circuits', () => {
    const c = circuit([b, l1], 'b1.0 l1.0')
    expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
    for (const bad of [null, 3, {}, { parts: [b, b], wires: [] }, { parts: [{ ...b, rot: 45 }], wires: [] }, { parts: [part('c1', 'capacitor', { uf: 5 })], wires: [] }, { parts: [b], wires: c.wires }]) {
      expect(parseCircuit(bad)).toBeNull()
    }
    // Only a relay has a fourth pin.
    expect(parseCircuit(circuit([part('k1', 'relay'), l1], 'k1.3 l1.0'))).not.toBeNull()
    expect(parseCircuit(circuit([part('k1', 'relay'), l1], 'k1.3 l1.3'))).toBeNull()
  })
})

describe('breadboard', () => {
  const parts = [b, part('r1', 'resistor', { ohms: 220 }), part('d1', 'led')]
  const working = board(parts, ['+1 -1', 'c3 c7', 'd7 d9'], '+3 a3', '-9 a9')

  it('joins columns and rails, but neither neighbours nor the two halves', () => {
    expect(stripOf(hole('a3'))).toBe(stripOf(hole('e3')))
    expect(stripOf(hole('a3'))).not.toBe(stripOf(hole('a4')))
    expect(stripOf(hole('e3'))).not.toBe(stripOf(hole('f3')))
    expect(stripOf(hole('+1'))).toBe(stripOf(hole('+14')))
    expect(stripOf(hole('+1'))).not.toBe(stripOf(hole('-1')))
    expect(holeName(hole('j14'))).toBe('j14')
  })

  it('gives the same currents as the wired circuit', () => {
    const wired = simulate(circuit(parts, 'b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'))
    const sim = simulate(working)
    expect(sim.status).toBe('closed')
    expect(sim.parts.d1.current).toBeCloseTo(wired.parts.d1.current, 6)
    // The same current runs through every used piece of metal.
    for (const s of stripCurrents(working, sim)) expect(Math.abs(s.current)).toBeCloseTo(wired.parts.d1.current, 6)
    expect(stripCurrents(working, sim)).toHaveLength(5)
  })

  it('shorts the battery when both cables share a strip', () => {
    expect(simulate(board([b], ['a3 b3'])).status).toBe('short')
    expect(simulate(board([b, l1], ['+1 -1', 'a3 a6'], '+2 c3', '-2 d3')).status).toBe('short')
  })

  it('takes one lead per hole and bends legs only so far', () => {
    const leg = { part: 'r1', pin: 0 }
    expect(plug(working, leg, hole('d7'))).toBe(working)
    expect(plug(working, leg, hole('c14')).parts[1].holes).toEqual([hole('c14'), hole('c7')])
    expect(plug(working, { part: 'r1', pin: 1 }, hole('c12'))).toBe(working)
    expect(jump(working, hole('a3'), hole('a12'))).toBe(working)
    expect(plug(working, { wire: 'w1', end: 'b' }, hole('b3')).wires[0].b.pin).toBe(hole('b3'))
  })

  it('adds, moves, turns and flips without ever sharing a hole', () => {
    let seed = 5
    const random = (n: number) => ((seed = (seed * 48271) % 2147483647), seed % n)
    let c: Circuit = working
    for (let i = 0; i < 400; i++) {
      const id = c.parts[random(c.parts.length)].id
      const kind = random(7)
      if (kind === 0 && c.parts.length < 14) c = addToBoard(c, BOARD_PARTS[1 + random(BOARD_PARTS.length - 1)], random(2) ? undefined : { x: random(300) - 150, y: random(300) - 150 })
      else if (kind === 1) c = moveOnBoard(c, id, random(300) - 150, random(300) - 150)
      else if (kind === 2) c = turnOnBoard(c, id)
      else if (kind === 3) c = flipPart(c, id)
      else if (kind === 4) c = plug(c, { part: id, pin: random(2) }, random(HOLES))
      else if (kind === 5 && c.wires.length < 14) c = jump(c, random(HOLES), random(HOLES))
      else if (kind === 6 && c.parts.length > 4) c = removePart(c, id)
      expect(plugged(c).size, `step ${i}`).toBe(c.parts.flatMap(pinsOf).length + 2 * c.wires.length)
      expect(parseCircuit(JSON.parse(JSON.stringify(c)))).toEqual(c)
      // The schematic is the same circuit: same currents, whatever it looks like.
      const [onBoard, drawn] = [simulate(c), simulate(schematicOf(c))]
      if (onBoard.status !== 'short') for (const p of c.parts) expect(drawn.parts[p.id].current).toBeCloseTo(onBoard.parts[p.id].current, 2)
    }
  })

  it('shows in the schematic the same currents as a wired circuit', () => {
    const drawn = schematicOf(board([b, l1, { ...l1, id: 'l2', x: 200 }], ['+1 -1', 'c3 c6', 'c9 c12'], '+3 a3', '-6 a6', '+9 a9', '-12 a12'))
    const direct = simulate(drawn)
    const derived = schematicSim(drawn, direct)
    expect(drawn.wires).toHaveLength(4)
    for (const w of drawn.wires) expect(derived.wires[w.id].current).toBeCloseTo(direct.wires[w.id].current, 6)
  })

  it('puts new parts where they touch and cover nothing', () => {
    // All of them together would fill the board, so a few of them at a time. The wide ones need it for themselves.
    const small = BOARD_PARTS.slice(1).filter((type) => !isStiff(type))
    const groups = small.flatMap((_, i) => (i % 3 === 0 ? [small.slice(i, i + 3)] : []))
    for (const some of [...groups, ...BOARD_PARTS.filter(isStiff).map((type) => [type])]) {
      let c: Circuit = working
      for (const type of some) {
        const before = simulate(c)
        c = addToBoard(c, type)
        const { holes } = c.parts.at(-1)!
        // Number displays and timer chips have legs that nobody needs.
        const { display, timer }: Record<string, number[]> = { display: [DISPLAY.common], timer: [TIMER.plus, TIMER.minus, TIMER.start, TIMER.stop] }
        const legs = type === 'display' ? display : type === 'timer' ? timer : holes!.map((_, i) => i)
        expect(looseHoles(c), type).toEqual(expect.arrayContaining(legs.map((i) => holes![i])))
        expect(simulate(c).parts.d1.current).toBeCloseTo(before.parts.d1.current, 6)
      }
      expect(c.parts).toHaveLength(working.parts.length + some.length)
    }
  })

  it('has room for two multimeters beside it, with cables for every hole', () => {
    const one = addToBoard(working, 'meter')
    expect(simulate(one).parts.d1.current).toBeCloseTo(simulate(working).parts.d1.current, 6)
    expect(moveOnBoard(one, 'm1', 40, 40)).toBe(one)
    expect(turnOnBoard(one, 'm1')).toBe(one)
    // Its probes never start under a body, where they would be hard to grab.
    const holes = one.parts.at(-1)!.holes!.map(holePosition)
    const body = holePosition(hole('c5'))
    for (const h of holes) expect(Math.hypot(h.x - body.x, h.y - body.y)).toBeGreaterThan(40)
    const far = plug(plug(one, { part: 'm1', pin: 0 }, hole('+14')), { part: 'm1', pin: 1 }, hole('j1'))
    expect(far.parts.at(-1)!.holes).toEqual([hole('+14'), hole('j1')])
    const two = addToBoard(far, 'meter')
    expect(two.parts).toHaveLength(5)
    expect(addToBoard(two, 'meter')).toBe(two)
    // Across the LED, and into the path of the current.
    const v = plug(plug(one, { part: 'm1', pin: 0 }, hole('b7')), { part: 'm1', pin: 1 }, hole('b9'))
    expect(readingOf(v.parts.at(-1)!, simulate(v).parts.m1)).toBe('2 V')
    const cutOpen = { ...one, wires: one.wires.slice(1) }
    const a = setMode(plug(plug(cutOpen, { part: 'm1', pin: 0 }, hole('+3')), { part: 'm1', pin: 1 }, hole('a3')), 'm1', 'A')
    expect(readingOf(a.parts.at(-1)!, simulate(a).parts.m1)).toBe('11 mA')
    expect(simulate(a).parts.d1.current).toBeCloseTo(simulate(working).parts.d1.current, 4)
  })

  it('keeps a wire broken wherever it goes, until it is replaced', () => {
    const broken: Circuit = { ...working, wires: working.wires.map((w) => (w.id === 'w1' ? { ...w, fault: true } : w)) }
    expect(simulate(broken)).toMatchObject({ status: 'open', wires: { w1: { current: 0 } } })
    expect(parseCircuit(JSON.parse(JSON.stringify(broken)))).toEqual(broken)
    expect(simulate(plug(broken, { wire: 'w1', end: 'b' }, hole('b3'))).status).toBe('open')
    expect(simulate(jump(removeWire(broken, 'w1'), hole('+3'), hole('a3'))).status).toBe('closed')
    // The schematic draws it like a good wire.
    expect(schematicOf(broken).wires).toEqual(schematicOf(working).wires)
  })

  it('finds legs that touch nothing', () => {
    expect(looseHoles(working)).toEqual([])
    expect(looseHoles(plug(working, { part: 'd1', pin: 1 }, hole('d10')))).toEqual([hole('d10')])
  })

  it('rejects damaged boards', () => {
    const bad = [
      { ...working, parts: [b] }, { ...working, board: undefined }, { ...working, parts: [{ ...working.parts[0], holes: [1, 999] }] },
      { ...working, parts: working.parts.map((p) => ({ ...p, holes: [0, 1] })) }, { ...working, wires: wires('b1.0 r1.0') },
    ]
    for (const c of bad) expect(parseCircuit(c)).toBeNull()
  })
})
