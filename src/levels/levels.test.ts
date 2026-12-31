import { describe, expect, it } from 'vitest'
import { addPart, flipPart, removePart, removeWire, rotatePart, setMode, setShine, stepValue, toggleSwitch, turnKnob, updatePart } from '../circuit/edit'
import { addToBoard, plug, schematicOf, turnOnBoard } from '../circuit/board'
import { tooClose } from '../circuit/geometry'
import { hole } from '../circuit/holes'
import { readingOf } from '../circuit/meter'
import { addToPcb, checkPcb, cut, etch, padsAt, runThrough, takeOff, turnOnPcb } from '../circuit/pcb'
import { simulate } from '../circuit/simulate'
import { CAPACITOR_VALUES, EMPTY, RESISTOR_VALUES, type Circuit, type Part, type Terminal } from '../circuit/types'
import { evaluate, openParts } from './evaluate'
import { board, chapters, levels, lines, spot, stockLeft, wires, type Level } from './levels'
import { extra, lineAt, make, more, probes, solutions } from './solutions'

const build = (id: string) => {
  const level = levels.find((l) => l.id === id)
  if (!level) throw new Error(`no level ${id}`)
  return level
}
const run = (level: Level, c: Circuit) => evaluate(c, level.rows, level.plan)
const s1 = extra('s1', 'switch', { closed: false })
const s2 = extra('s2', 'switch', { closed: true })
const p1 = extra('p1', 'button')
const p2 = extra('p2', 'button')

/** Trades C and E of the transistor. */
const swapLegs = (t: Terminal): Terminal => (t.part === 't1' && t.pin !== 1 ? { ...t, pin: 2 - t.pin } : t)

describe('levels', () => {
  it('are unique, tidy and within their stock', () => {
    expect(new Set(levels.map((l) => l.id)).size).toBe(levels.length)
    expect(chapters.every((c) => c.levels.length === 4)).toBe(true)
    for (const l of levels) {
      for (const p of l.start.parts) for (const q of l.start.parts) if (p !== q) expect(tooClose(p, q), l.id).toBe(false)
      expect(l.task.length, l.id).toBeLessThanOrEqual(56)
      expect(l.title.length, l.id).toBeLessThanOrEqual(20)
      for (const p of l.start.parts) expect(stockLeft(l, l.start, p.type), l.id).toBeGreaterThanOrEqual(0)
    }
  })

  for (const level of levels) {
    it(`${level.id}: starts unsolved and accepts every working design`, () => {
      expect(run(level, level.start).passed).toBe(false)
      const designs = solutions[level.id](level)
      expect(designs.length).toBeGreaterThan(0)
      for (const design of designs) {
        expect(run(level, design)).toMatchObject({ passed: true, failure: null, safe: 'pass' })
        for (const p of design.parts) expect(stockLeft(level, design, p.type)).toBeGreaterThanOrEqual(0)
        // The result does not depend on how the learner left the switches, the knobs and the light. Only a goal without knobs leaves them to the learner.
        for (const s of design.parts.filter((p) => p.type === 'switch')) expect(run(level, toggleSwitch(design, s.id)).passed).toBe(true)
        if (level.rows.some((r) => r.knobs)) for (const v of design.parts.filter((p) => p.type === 'potentiometer')) expect(run(level, turnKnob(design, v.id, 0.8)).passed).toBe(true)
        for (const o of design.parts.filter((p) => p.type === 'sensor')) expect(run(level, setShine(design, o.id, 0.3)).passed).toBe(true)
      }
    })
  }

  it('from a drawing: the drawing works too, and the schematic of a board behaves like the board', () => {
    for (const level of levels) {
      if (!level.start.board && !level.start.pcb) continue
      if (level.plan) expect(run(level, level.plan).passed, level.id).toBe(true)
      for (const design of solutions[level.id](level)) expect(run(level, schematicOf(design)).passed, level.id).toBe(true)
    }
  })

  it('rotating the LED moves its wires along and changes nothing, turning it around does', () => {
    const level = build('one-way')
    const rotated = rotatePart(rotatePart(level.start, 'd1'), 'd1')
    expect(run(level, rotated).failure).toEqual({ row: 0, reason: 'reversed' })
    expect(run(level, flipPart(rotated, 'd1')).passed).toBe(true)
  })
})

describe('evaluator feedback', () => {
  it('names the reason a design fails', () => {
    const sw = build('switch')
    expect(run(sw, sw.start).failure).toEqual({ row: 0, reason: 'missing' })
    expect(run(sw, make(sw, [s1], 'b1.0 s1.0', 's1.1 l1.0')).failure).toEqual({ row: 1, reason: 'gap' })
    const bypass = build('bypass')
    expect(run(bypass, bypass.start).failure).toEqual({ row: 0, reason: 'bypass' })
    expect(run(build('short-circuit'), build('short-circuit').start).failure).toEqual({ row: 0, reason: 'short' })
    expect(run(build('one-way'), build('one-way').start).failure).toEqual({ row: 0, reason: 'reversed' })
    expect(run(build('save-led'), build('save-led').start).failure).toEqual({ row: 0, reason: 'overload' })
    const parallel = build('parallel')
    expect(run(parallel, make(parallel, [], 'b1.0 l1.0', 'l1.1 l2.0', 'l2.1 b1.1')).failure).toEqual({ row: 0, reason: 'tooDim' })
    const dimmer = build('dimmer')
    expect(run(dimmer, make(dimmer, [], 'b1.0 l1.0', 'l1.1 b1.1')).failure).toEqual({ row: 0, reason: 'tooBright' })
    expect(run(dimmer, make(dimmer, [extra('r1', 'resistor', { ohms: 220 })], 'b1.0 r1.0', 'r1.1 l1.0', 'l1.1 b1.1')).failure)
      .toEqual({ row: 0, reason: 'tooDim' })
  })

  it('explains lights that change with time', () => {
    const glow = build('afterglow')
    const wired = solutions.afterglow(glow)[0]
    expect(run(glow, glow.start).failure).toEqual({ row: 2, reason: 'tooShort' })
    expect(run(glow, flipPart(wired, 'c1')).failure).toEqual({ row: 1, reason: 'polarity' })
    expect(run(glow, more(wired, [], 's1.0 s1.1')).failure).toEqual({ row: 0, reason: 'bypass' })
    expect(run(build('longer'), build('longer').start).failure).toEqual({ row: 2, reason: 'tooShort' })
    const flash = build('one-flash')
    expect(run(flash, flash.start).failure).toEqual({ row: 1, reason: 'staysOn' })

    const blinker = build('blinker')
    expect(run(blinker, blinker.start).failure).toEqual({ row: 0, reason: 'tooFast' })
    const slow = solutions.blinker(blinker)[0]
    expect(run(blinker, updatePart(slow, 'c1', (p) => ({ ...p, uf: 470 }))).failure).toEqual({ row: 0, reason: 'tooFast' })
    expect(run(blinker, updatePart(slow, 'r1', (p) => ({ ...p, ohms: 220 }))).failure).toEqual({ row: 0, reason: 'noBlink' })
  })

  it('wants a glow from stored charge, not from the battery filling the capacitor', () => {
    const failure = { row: 0, reason: 'bypass' }
    const loop = build('afterglow').start
    for (const id of ['afterglow', 'longer']) {
      // Across the switch, and across the switch and the resistor.
      for (const end of ['s1.1', 'd1.0']) {
        expect(run(build(id), more(loop, [extra('c1', 'capacitor', { uf: 10000 })], 's1.0 c1.0', `c1.1 ${end}`)).failure, `${id} ${end}`).toEqual(failure)
      }
    }
    const last = build('board-afterglow')
    const across = updatePart(board(last.plan!.parts, ['+1 -1', 'c2 c5', 'd5 d9', 'c9 c11', 'e2 e5'], '+2 a2', '-11 a11'), 'c1', (p) => ({ ...p, uf: 10000 }))
    expect(run(last, across).failure).toEqual(failure)
  })

  it('tells missing parts, missing lines and wrong lines of a circuit board apart', () => {
    const level = build('pcb-switch')
    const good = solutions['pcb-switch'](level)[0]
    expect(run(level, level.start)).toMatchObject({ passed: false, failure: { row: 2, reason: 'unconnected' }, layout: { connected: 'fail', apart: 'pass' } })
    expect(run(level, takeOff(good, 'l1')).failure).toEqual({ row: 2, reason: 'missing' })
    // The switch still works, but the lamp has a line that is not in the schematic.
    const extraLine = lines(good, '5,4 9,4')
    expect(run(level, extraLine)).toMatchObject({ passed: false, failure: { row: 3, reason: 'touching' }, layout: { connected: 'pass', apart: 'fail' } })
    const bridge = build('copper-bridge')
    expect(run(bridge, bridge.start)).toMatchObject({ safe: 'fail', failure: { reason: 'touching' }, layout: { connected: 'pass' } })
  })

  it('explains repairs on a circuit board', () => {
    const at = (level: Level, c: Circuit) => run(level, c).failure?.reason
    const probe = build('pcb-probe')
    expect(run(probe, probe.start).layout).toBeUndefined()
    expect(at(probe, probe.start)).toBe('gap')
    expect(openParts(probe.start, probe.rows)).toEqual(['m1'])
    expect(at(probe, probes(probe.start, '3,0 1,7'))).toBe('readsLow')
    expect(at(probe, probes(probe.start, '7,0 3,0'))).toBe('swapped')

    const broken = build('pcb-crack')
    expect(at(broken, broken.start)).toBe('hidden')
    const reading = (tips: string) => { const c = probes(broken.start, tips); return readingOf(c.parts.at(-1)!, simulate(c).parts.m1) }
    expect(['3,0 1,2', '1,6 3,8', '7,8 9,6', '9,2 7,0'].map(reading)).toEqual(['0 V', '0 V', '4.5 V', '0 V'])
    // Drawing a good line again changes nothing.
    expect(at(broken, lines(cut(broken.start, lineAt(broken.start, '1,7')), '1,6 1,8 3,8'))).toBe('hidden')

    const current = build('pcb-current')
    const open = cut(current.start, lineAt(current.start, '4,7'))
    expect(at(current, current.start)).toBe('gap')
    expect(at(current, open)).toBe('gap')
    expect(at(current, probes(current.start, '1,6 9,6'))).toBe('readsLow')
    expect(at(current, probes(open, '9,6 1,6'))).toBe('swapped')
    // On A it is a wire, and it lies around the light.
    expect(at(current, probes(current.start, '3,0 7,0'))).toBe('around')

    const largest = build('pcb-largest')
    expect(at(largest, largest.start)).toBe('tooDim')
    expect(at(largest, lines(largest.start, '7,8 7,6 11,6'))).toBe('tooDim')
    expect(at(largest, lines(largest.start, '2,8 2,6 11,6'))).toBe('overload')
    // The resistor that was taken off comes back with the value that is not written on it.
    const kept = largest.start.parts.filter((p) => p.unmarked)
    expect(addToPcb(takeOff(largest.start, 'r2'), 'resistor', undefined, undefined, kept).parts.at(-1)).toMatchObject({ id: 'r2', ohms: 470, unmarked: true, x: 60, y: -140 })
  })

  it('explains what a multimeter on ohms shows', () => {
    const at = (level: Level, c: Circuit) => run(level, c).failure?.reason
    const free = build('free-end')
    expect(at(free, free.start)).toBe('live')
    expect(at(free, removePart(free.start, 'b1'))).toBe('readsLow')
    expect(at(free, setMode(free.start, 'm1', 'V'))).toBe('wrongMode')
    const unknown = build('measure-ohms')
    expect(at(unknown, unknown.start)).toBe('gap')
    expect(at(unknown, make(unknown, [], 'm1.0 r1.0', 'm1.1 r1.1'))).toBe('readsHigh')
    expect(at(unknown, make(unknown, [], 'm1.0 r2.0', 'm1.1 r2.1'))).toBe('readsLow')
  })

  it('reaches the resistances to build in one way only', () => {
    const found = (id: string) => {
      const level = build(id)
      const passing: string[] = []
      for (const a of RESISTOR_VALUES) for (const b of RESISTOR_VALUES.filter((v) => v >= a)) {
        const parts = [extra('r1', 'resistor', { ohms: a }), extra('r2', 'resistor', { ohms: b }), level.start.parts.find((p) => p.type === 'meter')!]
        for (const [way, ...list] of [['row', 'm1.0 r1.0', 'r1.1 r2.0', 'r2.1 m1.1'], ['side', 'm1.0 r1.0', 'm1.1 r1.1', 'r1.0 r2.0', 'r1.1 r2.1'], ['one', 'm1.0 r1.0', 'm1.1 r1.1']]) {
          if (run(level, { parts, wires: wires(...list) }).passed) passing.push(`${way} ${a} ${b}`)
        }
      }
      return passing
    }
    expect(found('add-ohms')).toEqual(['row 100 470'])
    expect(found('half-ohms')).toEqual(['side 100 100'])
  })

  it('gives a resistor of unknown value back as the same one', () => {
    const { start } = build('measure-ohms')
    const kept = start.parts.filter((p) => p.unmarked)
    const gone = removePart(start, 'r2')
    const back = addPart(gone, 'resistor', 0, 0, undefined, kept).parts.at(-1)!
    expect(back).toMatchObject({ id: 'r2', ohms: 47, unmarked: true })
    expect(stepValue(start, 'r2', 1).parts).toEqual(start.parts)
    expect(addPart(EMPTY, 'resistor', 0, 0).parts[0].unmarked).toBeUndefined()
  })

  it('explains what a multimeter shows', () => {
    const at = (level: Level, c: Circuit) => run(level, c).failure?.reason
    const battery = build('measure-battery')
    expect(at(battery, battery.start)).toBe('gap')
    const done = solutions['measure-battery'](battery)[0]
    expect(at(battery, flipPart(done, 'm1'))).toBe('swapped')
    expect(at(battery, more(battery.start, [], 'b1.0 m1.1'))).toBe('gap')
    expect(at(battery, more(done, [], 'b1.0 m1.1'))).toBe('short')
    // Set to A, it is a wire across the battery.
    expect(run(battery, setMode(done, 'm1', 'A'))).toMatchObject({ safe: 'fail', failure: { reason: 'short' } })
    expect(at(battery, setMode(battery.start, 'm1', 'A'))).toBe('wrongMode')
    expect(at(battery, removePart(done, 'm1'))).toBe('missing')

    const nine = build('nine-volts')
    expect(at(nine, make(nine, [], 'b1.1 b2.0', 'b1.0 m1.0', 'b2.1 m1.1'))).toBe('readsLow')
    expect(at(nine, make(nine, [], 'b1.1 b2.0', 'b2.1 b3.0', 'b1.0 m1.0', 'b3.1 m1.1'))).toBe('readsHigh')

    const wrong = build('wrong-setting')
    expect(at(wrong, wrong.start)).toBe('wrongMode')
    const current = build('measure-current')
    expect(at(current, more(current.start, [], 'l1.0 m1.0', 'l1.1 m1.1'))).toBe('around')
    expect(at(current, removeWire(make(current, [], 'b1.0 m1.0', 'm1.1 l1.0', 'l1.1 b1.1'), 'w3'))).toBe('gap')

    const set = build('set-current')
    const right = solutions['set-current'](set)[0]
    expect(at(set, stepValue(right, 'r1', 1))).toBe('readsLow')
    expect(at(set, stepValue(right, 'r1', -1))).toBe('readsHigh')
  })

  it('explains measuring on a breadboard', () => {
    const at = (level: Level, c: Circuit) => run(level, c).failure?.reason
    const strips = build('probe-strips')
    expect(at(strips, strips.start)).toBe('gap')
    expect(at(strips, flipPart(solutions['probe-strips'](strips)[0], 'm1'))).toBe('swapped')
    // On the same column, but on the other side of the trench.
    expect(at(strips, plug(strips.start, { part: 'm1', pin: 0 }, hole('c4')))).toBe('gap')

    const wire = build('broken-wire')
    expect(run(wire, wire.start).failure).toEqual({ row: 0, reason: 'hidden' })
    expect(openParts(wire.start, wire.rows)).toEqual([])
    expect(at(wire, removeWire(wire.start, 'w4'))).toBe('gap')
    // Moving an end does not repair it, and only the broken wire has a voltage between its ends.
    expect(at(wire, plug(wire.start, { wire: 'w3', end: 'a' }, hole('g10')))).toBe('hidden')
    const reads = (a: string, b: string) => {
      const c = plug(plug(wire.start, { part: 'm1', pin: 0 }, hole(a)), { part: 'm1', pin: 1 }, hole(b))
      return readingOf(c.parts.find((p) => p.id === 'm1')!, simulate(c).parts.m1)
    }
    expect([reads('+5', 'b3'), reads('b3', 'b6'), reads('b6', 'j6'), reads('j6', 'j10'), reads('j10', 'b10'), reads('b10', '-5')])
      .toEqual(['0 V', '0 V', '0 V', '0 V', '4.5 V', '0 V'])

    const path = build('open-path')
    expect(at(path, path.start)).toBe('gap')
    const across = plug(plug(path.start, { part: 'm1', pin: 0 }, hole('b7')), { part: 'm1', pin: 1 }, hole('b9'))
    expect(run(path, across)).toMatchObject({ safe: 'pass', failure: { reason: 'around' } })
    expect(at(path, setMode(across, 'm1', 'V'))).toBe('wrongMode')
    const divider = build('board-divider')
    // The tray hands out the parts of the schematic, one after the other.
    const placed = addToBoard(addToBoard(divider.start, 'resistor', undefined, divider.plan), 'resistor', undefined, divider.plan)
    expect(placed.parts.slice(1).map((p) => [p.id, p.ohms])).toEqual([['r1', 100], ['r2', 220]])
    const cutOff = plug(solutions['board-divider'](divider)[0], { part: 'r1', pin: 0 }, hole('c2'))
    expect(at(divider, cutOff)).toBe('gap')
    expect(openParts(cutOff, divider.rows)).toEqual(['r1'])
    expect(at(divider, stepValue(solutions['board-divider'](divider)[0], 'r1', 1))).toBe('readsLow')
  })

  it('finds hidden faults on the table too, and ignores a multimeter that lies around', () => {
    const bulb = build('broken-bulb')
    expect(run(bulb, bulb.start).failure).toEqual({ row: 0, reason: 'hidden' })
    expect(openParts(bulb.start, bulb.rows)).toEqual([])
    expect(run(bulb, removeWire(bulb.start, bulb.start.wires[0].id)).failure).toEqual({ row: 0, reason: 'gap' })
    const nine = build('nine-volts')
    expect(run(nine, nine.start).failure).toEqual({ row: 0, reason: 'gap' })
  })

  it('sees two legs in one strip, and a loop broken by the trench', () => {
    expect(run(build('same-column'), build('same-column').start).failure).toEqual({ row: 0, reason: 'sameStrip' })
    expect(run(build('trench'), build('trench').start).failure).toEqual({ row: 0, reason: 'gap' })
    const led = build('board-led')
    // The resistor bridges nothing, so the LED gets everything.
    const naked = board(led.plan!.parts, ['+1 -1', 'c7 d7', 'e7 e9'], '+7 a7', '-9 a9')
    expect(run(led, naked)).toMatchObject({ passed: false, safe: 'fail', failure: { reason: 'sameStrip' } })
  })

  it('wants the camera flash to work more than once', () => {
    // In one loop the capacitor fills through the lamp: it flashes, but never empties again.
    const flash = build('camera-flash')
    const parts = [...flash.start.parts, s1, s2]
    const report = run(flash, { parts, wires: wires('b1.0 s2.0', 's2.1 c1.0', 'c1.1 l1.0', 'l1.1 b1.1') })
    expect(report.failure).toEqual({ row: 3, reason: 'gap' })
  })

  it('wants the railway lights to take turns', () => {
    const crossing = build('crossing')
    const together = more(crossing.start, [], 'k1.4 l1.0', 'l1.1 b1.1', 'k1.4 l2.0', 'l2.1 b1.1')
    expect(run(crossing, together).failure).toEqual({ row: 0, reason: 'together' })
  })

  it('tells a lamp that stays on from one that a finger must keep on', () => {
    const latch = build('latch')
    expect(run(latch, latch.start).failure).toEqual({ row: 2, reason: 'tooShort' })
    // Without the button in between, it is on before anyone presses it.
    expect(run(latch, more(latch.start, [], 'b1.0 k1.0')).failure).toEqual({ row: 0, reason: 'bypass' })
  })

  it('wants the stop button to cut the relay off without shorting the battery', () => {
    const level = build('start-stop')
    const shorting = run(level, more(level.start, [p2], 'b1.0 p2.0', 'p2.1 b1.1'))
    expect(shorting.failure).toEqual({ row: 2, reason: 'short' })
    // Around the lamp it goes dark, but the resistor no longer protects anything.
    expect(run(level, more(level.start, [p2], 'l1.0 p2.0', 'p2.1 l1.1')).passed).toBe(false)
  })

  it('says what is wrong with a motor', () => {
    const turn = build('motor-turn')
    expect(run(turn, turn.start).failure).toEqual({ row: 0, reason: 'wrongWay' })
    expect(run(turn, removeWire(turn.start, 'w1')).failure).toEqual({ row: 0, reason: 'gap' })
    const two = build('two-ways')
    const always = make(two, [p2, extra('b2', 'battery')], 'b1.0 e1.0', 'e1.1 b1.1')
    expect(run(two, always).failure).toEqual({ row: 0, reason: 'turning' })
    const weak = make(turn, [extra('r1', 'resistor', { ohms: 470 })], 'b1.0 r1.0', 'r1.1 e1.1', 'e1.0 b1.1')
    expect(evaluate(weak, turn.rows).failure).toEqual({ row: 0, reason: 'tooSlow' })
    const light = build('direction-light')
    const other = more(light.start, [extra('r1', 'resistor', { ohms: 220 }), extra('d1', 'led')], 'e1.0 r1.0', 'r1.1 d1.1', 'd1.0 e1.1')
    expect(run(light, other).passed).toBe(false)
  })

  it('knows what goes wrong with a potentiometer', () => {
    const knob = build('brightness')
    expect(run(knob, knob.start).failure).toEqual({ row: 0, reason: 'gap' })
    // At the other end the knob works backwards, and without the contact it does nothing.
    expect(run(knob, make(knob, [], 'b1.0 v1.0', 'v1.1 l1.0', 'l1.1 b1.1')).failure).toEqual({ row: 0, reason: 'tooBright' })
    expect(run(knob, more(knob.start, [], 'v1.0 l1.0')).failure).toEqual({ row: 1, reason: 'tooDim' })
    // Straight across the battery, one end of the turn is a short circuit.
    const across = run(knob, more(knob.start, [], 'v1.1 l1.0', 'v1.1 b1.1'))
    expect(across).toMatchObject({ safe: 'fail', passed: false })
    const turn = build('full-turn')
    expect(run(turn, turn.start).failure).toEqual({ row: 1, reason: 'overload' })
    const weak = make(turn, [extra('r1', 'resistor', { ohms: 220 })], 'b1.0 v1.2', 'v1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1')
    expect(run(turn, weak).failure).toEqual({ row: 1, reason: 'tooDim' })
    // One lamp next to the other gets the same light in every position.
    const fade = build('crossfade')
    expect(run(fade, make(fade, [], 'b1.0 v1.2', 'v1.1 l1.0', 'v1.1 l2.0', 'l1.1 b1.1', 'l2.1 b1.1')).failure?.row).toBe(0)
    const speed = build('motor-speed')
    expect(run(speed, speed.start).failure).toEqual({ row: 0, reason: 'turning' })
    expect(run(speed, more(speed.start, [], 'v1.1 b1.1')).safe).toBe('fail')
  })

  it('points only at loose legs that are needed', () => {
    const speed = build('motor-speed')
    expect(openParts(speed.start, speed.rows)).toEqual([])
    expect(openParts(removeWire(speed.start, 'w1'), speed.rows)).toEqual(['v1', 'b1'])
  })

  it('knows what goes wrong with a transistor', () => {
    const small = build('small-current')
    const row = { row: 1 }
    // Straight from the button into the base, nothing limits the current.
    expect(run(small, more(small.start, [], 'p1.1 t1.1')).failure).toEqual({ ...row, reason: 'overload' })
    expect(run(small, small.start).failure).toEqual({ ...row, reason: 'gap' })
    const swapped = make(small, [], 'b1.0 p1.0', 'p1.1 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.2', 't1.0 b1.1')
    expect(run(small, swapped).failure).toEqual({ ...row, reason: 'crossed' })
    // With the lamp behind the emitter, the base gets too little of the voltage.
    const behind = make(small, [], 'b1.0 p1.0', 'p1.1 r1.0', 'r1.1 t1.1', 'b1.0 t1.0', 't1.2 l1.0', 'l1.1 b1.1')
    expect(run(small, behind).failure).toEqual({ ...row, reason: 'tooDim' })
  })

  it('knows what goes wrong with a light sensor', () => {
    const o1 = extra('o1', 'sensor', { shine: 1 })
    const sun = build('sunlight')
    expect(run(sun, sun.start).failure).toEqual({ row: 0, reason: 'gap' })
    expect(run(sun, more(sun.start, [], 'o1.0 d1.0')).safe).toBe('fail')
    const night = build('only-dark')
    // In the path of the LED, the sensor does the opposite.
    const inPath = make(night, [o1], 'b1.0 r1.0', 'r1.1 o1.0', 'o1.1 d1.0', 'd1.1 b1.1')
    expect(run(night, inPath).failure).toEqual({ row: 0, reason: 'bypass' })
    const street = build('street-light')
    expect(run(street, street.start).failure).toEqual({ row: 0, reason: 'bypass' })
    // Without the resistor, the sensor shorts nothing, but the base gets no current at all.
    const noWay = make(street, [], 't1.1 o1.0', 'o1.1 b1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1')
    expect(run(street, noWay).failure).toEqual({ row: 1, reason: 'gap' })
    const drawer = build('drawer-alarm')
    expect(run(drawer, drawer.start).failure).toEqual({ row: 2, reason: 'tooShort' })
    // The upper contact keeps the lamp on even before any light falls in.
    expect(run(drawer, more(drawer.start, [], 'k1.2 t1.0', 'k1.3 t1.2')).failure?.row).toBe(0)
  })

  it('knows what goes wrong with a light sensor on a breadboard', () => {
    const control = build('board-sensor')
    expect(run(control, control.start).failure).toEqual({ row: 0, reason: 'missing' })
    // Next to the wire, the sensor changes nothing.
    const beside = board([...control.start.parts, extra('o1', 'sensor', { shine: 1 })], ['+1 -1', 'c2 c6', 'c10 c12', 'd6 d10'], '+2 a2', 'b6 b10', '-12 a12')
    expect(run(control, beside).failure).toEqual({ row: 1, reason: 'bypass' })
    const volts = build('board-volts')
    expect(run(volts, volts.start).failure).toEqual({ row: 0, reason: 'readsHigh' })
    const day = build('board-daylight')
    expect(run(day, day.start).failure).toEqual({ row: 0, reason: 'bypass' })
    const dusk = build('board-dusk')
    const design = solutions['board-dusk'](dusk)[0]
    const at = (knob: number) => run(dusk, turnKnob(design, 'v1', knob))
    expect(at(0).safe).toBe('fail')
    expect(at(0.03).failure).toEqual({ row: 0, reason: 'bypass' })
    expect(at(0.5).failure).toEqual({ row: 1, reason: 'tooDim' })
    // Whichever half of the resistor the learner uses, there is room to find the right place by hand.
    const good = Array.from({ length: 101 }, (_, i) => at(i / 100).passed)
    expect(good.filter(Boolean).length).toBeGreaterThanOrEqual(12)
  })

  it('knows what goes wrong with a buzzer', () => {
    const doorbell = build('silent-doorbell')
    expect(run(doorbell, doorbell.start).failure).toEqual({ row: 1, reason: 'backwards' })
    // In one path with the buzzer, the lamp gets far too little.
    const both = build('bell-light')
    expect(run(both, both.start).failure).toEqual({ row: 1, reason: 'tooDim' })
    const doors = build('two-doors')
    expect(run(doors, doors.start).failure).toEqual({ row: 0, reason: 'missing' })
    const doorsWith = (parts: Part[], ...list: string[]) => run(doors, more(doors.start, parts, ...list)).failure
    expect(doorsWith([p2], 'b1.0 p2.0', 'p2.1 z1.0')).toEqual({ row: 2, reason: 'tooLoud' })
    const shared = make(doors, [p2, extra('r1', 'resistor', { ohms: 220 })], 'b1.0 p1.0', 'b1.0 p2.0', 'p1.1 r1.0', 'p2.1 r1.0', 'r1.1 z1.0', 'z1.1 b1.1')
    expect(run(doors, shared).failure).toEqual({ row: 1, reason: 'tooQuiet' })
    const fridge = build('fridge-alarm')
    expect(run(fridge, fridge.start).failure).toEqual({ row: 1, reason: 'tooSoon' })
    const waits = (uf: number, at: string) => run(fridge, more(fridge.start, [extra('c1', 'capacitor', { uf })], `${at} c1.0`, 'c1.1 b1.1')).failure
    expect(waits(4700, 't1.1')).toEqual({ row: 1, reason: 'tooSoon' })
    // Next to the sensor, the capacitor is full at once.
    expect(waits(10000, 'o1.1')).toEqual({ row: 1, reason: 'tooSoon' })
    expect(run(fridge, removeWire(fridge.start, 'w3')).failure).toEqual({ row: 2, reason: 'gap' })
    // A transistor the wrong way round lets a little current through, but not enough for a loud beep.
    const slow = solutions['fridge-alarm'](fridge)[0]
    const swapped = { ...slow, wires: slow.wires.map((w) => ({ ...w, a: swapLegs(w.a), b: swapLegs(w.b) })) }
    expect(run(fridge, swapped).failure).toEqual({ row: 2, reason: 'crossed' })
  })

  it('knows what goes wrong with a buzzer on a breadboard', () => {
    const bell = build('board-bell')
    expect(run(bell, bell.start).failure).toEqual({ row: 0, reason: 'noisy' })
    // With both legs in one strip, the button does nothing either.
    expect(run(bell, plug(bell.start, { part: 'p1', pin: 0 }, hole('b6'))).failure).toEqual({ row: 0, reason: 'sameStrip' })
    const volume = build('board-volume')
    expect(run(volume, volume.start).failure).toEqual({ row: 0, reason: 'tooLoud' })
    const belt = build('board-belt')
    expect(run(belt, belt.start).failure).toEqual({ row: 0, reason: 'missing' })
    const beltIn = (holes: string) => run(belt, board([...belt.start.parts, extra('s2', 'switch', { closed: false })], ['+1 -1', 'c2 c5', 'd5 d9', 'b9 b12', holes], '+2 a2', '-12 a12'))
    // Before the resistor, the closed belt connects + directly to −.
    expect(beltIn('e5 -5').failure).toEqual({ row: 2, reason: 'short' })
    expect(beltIn('e5 e9').failure).toEqual({ row: 2, reason: 'noisy' })
    const truck = build('board-truck')
    expect(run(truck, truck.start).failure).toEqual({ row: 0, reason: 'gap' })
    const design = solutions['board-truck'](truck)[0]
    // Whichever capacitor goes in first, it is not to blame while the other one is missing.
    for (const id of ['c1', 'c2']) expect(run(truck, removePart(design, id)).failure).toEqual({ row: 0, reason: 'noPulse' })
    expect(run(truck, removePart(removePart(design, 'c1'), 'c2')).failure).toEqual({ row: 0, reason: 'noPulse' })
    expect(run(truck, flipPart(design, 'c1')).failure).toEqual({ row: 0, reason: 'polarity' })
    expect(run(truck, turnOnBoard(design, 't2')).failure).toEqual({ row: 0, reason: 'crossed' })
    // Other capacitors change how fast it beeps, and the learner hears about it.
    const at = (uf: number) => run(truck, { ...design, parts: design.parts.map((p) => (p.type === 'capacitor' ? { ...p, uf } : p)) }).failure?.reason ?? null
    expect(CAPACITOR_VALUES.map(at)).toEqual(['noPulse', 'noPulse', 'pulseFast', null, null, 'pulseSlow', 'pulseSlow', 'overload'])
  })

  it('knows what goes wrong with a light sensor on a circuit board', () => {
    const at = (level: Level, c: Circuit) => run(level, c).failure?.reason ?? null
    const night = build('pcb-night')
    expect(at(night, night.start)).toBe('unconnected')
    // Between the resistor and the LED, the sensor does the opposite.
    expect(at(night, lines(night.start, '1,6 3,6 3,4 5,4', '9,4 9,6 11,6'))).toBe('touching')
    const day = build('pcb-daylight')
    expect(run(day, day.start).failure).toEqual({ row: 0, reason: 'bypass' })
    const fan = build('pcb-fan')
    const design = solutions['pcb-fan'](fan)[0]
    expect(at(fan, takeOff(design, 'r1'))).toBe('missing')
    expect(at(fan, cut(design, lineAt(design, '8,10')))).toBe('unconnected')
    const barrier = build('pcb-barrier')
    const latched = solutions['pcb-barrier'](barrier)[0]
    expect(at(barrier, cut(latched, runThrough(latched, 1, spot(latched.pcb!, '7,8'))!.id))).toBe('unconnected')
  })

  it('explains LEDs of different colors', () => {
    const at = (level: Level, c: Circuit) => run(level, c).failure?.reason ?? null
    const weak = build('weak-blue')
    expect(at(weak, weak.start)).toBe('tooDim')
    expect(at(weak, updatePart(weak.start, 'r2', (p) => ({ ...p, ohms: 10 })))).toBe('overload')
    const own = build('own-resistor')
    expect(at(own, own.start)).toBe('held')
    // Next to the first resistor, the second one changes nothing.
    expect(at(own, more(own.start, [extra('r2', 'resistor', { ohms: 220 })], 'b1.0 r2.0', 'r2.1 d2.0'))).toBe('held')
    expect(at(own, { ...own.start, wires: own.start.wires.filter((w) => w.id !== 'w4') })).toBe('gap')
    const stop = build('stop-and-go')
    // The button in the path of the green LED: both are lit, or only red.
    expect(at(stop, more(stop.start, [], 'd2.0 d1.0', 'd1.1 b1.1'))).toBe('missing')
    expect(at(stop, more({ ...stop.start, wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1') }, [p1], 'r1.1 p1.0', 'p1.1 d2.0', 'd2.1 b1.1'))).toBe('bypass')
    const rising = build('rising-lights')
    // Without resistors of their own, the red LED holds back the others.
    expect(run(rising, more(rising.start, [], 'd1.0 d2.0', 'd2.1 b1.1', 'd1.0 d3.0', 'd3.1 b1.1')).failure).toEqual({ row: 1, reason: 'held' })
  })

  it('explains circuits that decide and remember', () => {
    const at = (level: Level, c: Circuit) => run(level, c).failure
    const both = build('both-hands')
    expect(at(both, both.start)).toEqual({ row: 0, reason: 'bypass' })
    // Two transistors side by side: either button is enough.
    expect(at(both, more(both.start, [extra('t2', 'transistor')], 'l1.1 t2.0', 'r2.1 t2.1', 't2.2 b1.1'))).toEqual({ row: 0, reason: 'bypass' })
    const quiz = build('quiz-show')
    // Without the relays, both lamps light up.
    expect(at(quiz, more(quiz.start, [], 'p1.1 k1.0', 'p2.1 k2.0'))).toEqual({ row: 1, reason: 'bypass' })
    const floors = build('two-floors')
    expect(at(floors, more(floors.start, [], 'k1.3 k2.3', 'k1.4 k2.4'))).toEqual({ row: 0, reason: 'bypass' })
    const memory = build('memory')
    const r = (id: string) => extra(id, 'resistor', { ohms: 1000 })
    // Fed from + instead of from each other, both transistors are always on.
    expect(at(memory, more(memory.start, [r('r1'), r('r2')], 'b1.0 r1.0', 'r1.1 t2.1', 'b1.0 r2.0', 'r2.1 t1.1'))).toEqual({ row: 0, reason: 'bypass' })
    // One resistor alone remembers only one of the lamps.
    expect(at(memory, more(memory.start, [r('r1')], 't2.0 r1.0', 'r1.1 t1.1'))).toEqual({ row: 3, reason: 'bypass' })
  })

  it('knows what goes wrong with a buzzer on a circuit board', () => {
    const at = (level: Level, c: Circuit) => run(level, c).failure?.reason ?? null
    const horn = build('pcb-horn')
    expect(run(horn, horn.start).failure).toEqual({ row: 1, reason: 'backwards' })
    const loud = build('pcb-quiet')
    expect(run(loud, loud.start).failure).toEqual({ row: 1, reason: 'tooLoud' })
    // The line still runs from one pad of the resistor to the other.
    const bypassed = etch([...loud.start.parts, extra('r1', 'resistor', { ohms: 470, pads: padsAt(loud.start.pcb!, 'resistor', 3, 8, 0)! })], loud.start.pcb!)
    expect(at(loud, bypassed)).toBe('tooLoud')
    const fridge = build('pcb-fridge')
    const waits = solutions['pcb-fridge'](fridge)[0]
    expect(at(fridge, fridge.start)).toBe('missing')
    expect(at(fridge, takeOff(waits, 'c1'))).toBe('missing')
    expect(at(fridge, flipPart(waits, 'c1'))).toBe('touching')
    const burglar = build('pcb-burglar')
    const latched = solutions['pcb-burglar'](burglar)[0]
    expect(at(burglar, burglar.start)).toBe('missing')
    // Without the line to its own contact, the relay lets go.
    expect(at(burglar, cut(latched, lineAt(latched, '8,6')))).toBe('unconnected')
  })

  it('explains knobs and transistors on both kinds of boards', () => {
    const at = (level: Level, c: Circuit) => run(level, c).failure?.reason ?? null
    const three = build('board-knob')
    expect(run(three, three.start).failure).toEqual({ row: 1, reason: 'tooDim' })
    // Turned around, the knob works, but it dims the lamp on the wrong side.
    expect(at(three, plug(turnOnBoard(three.start, 'v1'), { wire: 'w2', end: 'a' }, hole('a6')))).toBe('tooBright')
    const swapped = build('board-reversed')
    expect(run(swapped, swapped.start).failure).toEqual({ row: 1, reason: 'crossed' })
    const weak = build('board-weak-knob')
    expect(run(weak, weak.start).failure).toEqual({ row: 1, reason: 'tooDim' })
    // As a switch between the lamp and −, the transistor opens all the way at once and burns at the end of the turn.
    const parts = solutions['board-weak-knob'](weak)[0].parts
    const asSwitch = board(parts, ['+1 -1', 'e4 e6 e8', 'c10 c13', 'd13 d12 d11'], '-4 a4', '+8 a8', '+10 a10', 'a6 a12', '-11 a11')
    expect(run(weak, asSwitch).rows[1].reason).toBe('tooBright')
    expect(run(weak, asSwitch).safe).toBe('fail')
    const stairway = build('board-stairway')
    const lasting = solutions['board-stairway'](stairway)[0]
    expect(at(stairway, removePart(lasting, 'c1'))).toBe('tooShort')
    expect(at(stairway, flipPart(lasting, 'c1'))).toBe('polarity')

    const turned = build('pcb-reversed')
    expect(at(turned, turned.start)).toBe('touching')
    expect(at(turned, turnOnPcb(turnOnPcb(turned.start, 't1'), 't1'))).toBe('unconnected')
    const fader = build('pcb-fader')
    expect(at(fader, fader.start)).toBe('unconnected')
    // One lamp at the wrong end of the resistor.
    expect(checkPcb(lines(fader.start, '4,5 4,6 9,6 9,3 11,3'), fader.plan!).bridges.length).toBeGreaterThan(0)
    const turns = build('pcb-turns')
    const flasher = solutions['pcb-turns'](turns)[0]
    expect(at(turns, turns.start)).toBe('missing')
    expect(at(turns, takeOff(flasher, 'c1'))).toBe('missing')
    expect(at(turns, cut(flasher, lineAt(flasher, '5,8')))).toBe('unconnected')
  })

  it('tells doors that open together from doors that open one at a time', () => {
    const alarm = build('door-alarm')
    const sideBySide = more(alarm.start, [s1, s2], 't1.1 s1.0', 't1.1 s2.0', 's1.1 b1.1', 's2.1 b1.1')
    expect(run(alarm, sideBySide).failure).toEqual({ row: 1, reason: 'gap' })
    const other = build('other-lamp')
    const always = more(other.start, [extra('r1', 'resistor', { ohms: 1000 })], 'b1.0 r1.0', 'r1.1 t1.1')
    expect(run(other, always).failure).toEqual({ row: 1, reason: 'bypass' })
  })

  it('waits for a slow light to fade, but not for one that stays on', () => {
    const stairway = build('stairway')
    const withCapacitor = (uf: number, ...list: string[]) => more(stairway.start, [extra('c1', 'capacitor', { uf })], ...list)
    expect(run(stairway, withCapacitor(470, 'r1.0 c1.0', 'c1.1 b1.1')).failure).toEqual({ row: 2, reason: 'tooShort' })
    // The lamp alone empties even the largest capacitor at once.
    expect(run(stairway, withCapacitor(10000, 't1.0 c1.1', 'c1.0 b1.0')).failure?.reason).toBe('tooShort')
    expect(run(stairway, withCapacitor(10000, 'r1.0 c1.0', 'c1.1 b1.1')).passed).toBe(true)
    // A relay that holds itself never lets the lamp fade.
    const latch: Circuit = {
      parts: [...stairway.start.parts, extra('k1', 'relay')],
      wires: wires('b1.0 p1.0', 'p1.1 k1.0', 'k1.1 b1.1', 'b1.0 k1.2', 'k1.4 k1.0', 'k1.0 r1.0', 'r1.1 t1.1', 'b1.0 l1.0', 'l1.1 t1.0', 't1.2 b1.1'),
    }
    expect(run(stairway, latch).failure).toEqual({ row: 2, reason: 'staysOn' })
  })

  it('takes the buttons in any order, and asks for all of them', () => {
    const two = build('two-ways')
    const good = solutions['two-ways'](two)[0]
    expect(run(two, { ...good, parts: [...good.parts].reverse() }).passed).toBe(true)
    expect(run(two, two.start).failure).toEqual({ row: 0, reason: 'missing' })
  })

  it('rejects a switch that turns the lamp off by shorting the battery', () => {
    const sw = build('switch')
    const report = run(sw, make(sw, [s1], 'b1.0 l1.0', 'l1.1 b1.1', 's1.0 l1.0', 's1.1 l1.1'))
    expect(report.passed).toBe(false)
    expect(report.safe).toBe('fail')
  })

  it('reports a short even when all the lights are right', () => {
    // Open: lit. Closed: dark, but only because the battery is shorted.
    const c = make(build('switch'), [s1], 'b1.0 l1.0', 'l1.1 b1.1', 's1.0 l1.0', 's1.1 l1.1')
    const report = evaluate(c, [{ switches: [false], lamps: ['lit'] }, { switches: [true], lamps: ['dark'] }])
    expect(report.rows.every((r) => r.verdict === 'pass')).toBe(true)
    expect(report).toMatchObject({ passed: false, safe: 'fail', failure: { row: 1, reason: 'short' } })
  })
})
