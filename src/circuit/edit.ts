import { nearestFree, shapeOf, type Box } from './geometry'
import { fitsStiff, HOLE, isHole, isStiff, plugged } from './holes'
import { etch, isPcb, validPads, validTips } from './pcb'
import { leanOf, nextLean, setLean } from './tilt'
import { valueOf } from './value'
import {
  BOARD_PARTS, CAPACITOR_VALUES, DEFAULT_OHMS, DEFAULT_POTENTIOMETER_OHMS, DEFAULT_UF, EMPTY, PART_TYPES, POTENTIOMETER_VALUES, RESISTOR_VALUES, sameTerminal, TINTS,
  type Circuit, type Part, type PartType, type Rotation, type Terminal,
} from './types'

export { valueOf }

export const WIRE_COLORS = 5

const PREFIX: Record<PartType, string> = { battery: 'b', solar: 'y', lamp: 'l', switch: 's', button: 'p', tilt: 'f', resistor: 'r', potentiometer: 'v', sensor: 'o', thermistor: 'h', diode: 'g', led: 'd', display: 'n', buzzer: 'z', speaker: 'a', motor: 'e', capacitor: 'c', relay: 'k', transistor: 't', timer: 'u', meter: 'm' }

function freshId(prefix: string, taken: { id: string }[]): string {
  const ids = new Set(taken.map((t) => t.id))
  for (let i = 1; ; i++) if (!ids.has(`${prefix}${i}`)) return `${prefix}${i}`
}

export const updatePart = (c: Circuit, id: string, change: (p: Part) => Part): Circuit => ({
  ...c,
  parts: c.parts.map((p) => (p.id === id ? change(p) : p)),
})

export function newPart(c: Circuit, type: PartType, x = 0, y = 0): Part {
  const part: Part = { id: freshId(PREFIX[type], c.parts), type, x, y, rot: type === 'battery' ? 90 : 0 }
  if (type === 'switch') part.closed = false
  if (type === 'resistor') part.ohms = DEFAULT_OHMS
  if (type === 'potentiometer') Object.assign(part, { ohms: DEFAULT_POTENTIOMETER_OHMS, knob: 0.5 })
  if (type === 'sensor') part.shine = 1
  if (type === 'solar') part.shine = sunOf(c) ?? 1
  if (type === 'thermistor') part.heat = 0.2
  if (type === 'tilt') part.lean = leanOf(c) ?? 0
  if (type === 'capacitor') part.uf = DEFAULT_UF
  if (type === 'meter') part.mode = 'V'
  return part
}

/** A part of `kept` that is no longer on the bench. A resistor of unknown value must come back as the same one. */
export const spare = (c: Circuit, type: PartType, kept?: Part[]): Part | undefined =>
  kept?.find((p) => p.type === type && !c.parts.some((q) => q.id === p.id))

export const addPart = (c: Circuit, type: PartType, x: number, y: number, bounds?: Box, kept?: Part[]): Circuit => {
  const back = spare(c, type, kept)
  return { ...c, parts: [...c.parts, nearestFree(back ? { ...back, x, y } : newPart(c, type, x, y), c.parts, bounds)] }
}

const others = (c: Circuit, id: string) => c.parts.filter((p) => p.id !== id)

export const movePart = (c: Circuit, id: string, x: number, y: number, bounds?: Box): Circuit =>
  updatePart(c, id, (p) => nearestFree({ ...p, x, y }, others(c, id), bounds))

export const rotatePart = (c: Circuit, id: string, bounds?: Box): Circuit =>
  updatePart(c, id, (p) => nearestFree({ ...p, rot: ((p.rot + 90) % 360) as Rotation }, others(c, id), bounds))

/**
 * Pulls the part out and puts it back the other way around: the wires stay where they are and meet the
 * opposite pins. Rotating is different, because there the wires follow their pins and nothing changes.
 * Parts with many pins cannot do that.
 */
export function flipPart(c: Circuit, id: string): Circuit {
  if (c.parts.some((p) => p.id === id && isStiff(p.type))) return c
  // On a circuit board the copper stays, and the drawing only changes its lines.
  if (c.pcb) return updatePart(c, id, (p) => (p.tips ? { ...p, tips: p.tips.toReversed() } : { ...p, pads: p.pads?.toReversed() }))
  const swap = (t: Terminal): Terminal => (t.part === id ? { part: id, pin: t.pin === 0 ? 1 : 0 } : t)
  const turned = updatePart(c, id, (p) => ({ ...p, rot: ((p.rot + 180) % 360) as Rotation, ...(p.holes && { holes: p.holes.toReversed() }) }))
  return { ...turned, wires: c.wires.map((w) => ({ ...w, a: swap(w.a), b: swap(w.b) })) }
}

export const removePart = (c: Circuit, id: string): Circuit => ({
  ...c,
  parts: others(c, id),
  wires: c.wires.filter((w) => w.a.part !== id && w.b.part !== id),
})

export const removeWire = (c: Circuit, id: string): Circuit => ({ ...c, wires: c.wires.filter((w) => w.id !== id) })

const isPressed = (p: Part) => p.type === 'button' && p.closed

/** Lets go of every push button. Only a finger keeps one closed, so no other change of the circuit may leave it that way. */
export const release = (c: Circuit): Circuit =>
  c.parts.some(isPressed) ? { ...c, parts: c.parts.map((p) => (isPressed(p) ? { ...p, closed: undefined } : p)) } : c

export const press = (c: Circuit, id: string): Circuit => updatePart(release(c), id, (p) => ({ ...p, closed: true }))

export const toggleSwitch = (c: Circuit, id: string): Circuit => updatePart(release(c), id, (p) => ({ ...p, closed: !p.closed }))

export const toggleBulb = (c: Circuit, id: string): Circuit => updatePart(release(c), id, (p) => ({ ...p, out: !p.out }))

/** Sets something that goes from 0 to 1, in steps of one hundredth. */
function slide(c: Circuit, id: string, what: 'knob' | 'shine' | 'heat', to: number): Circuit {
  const value = Math.round(100 * Math.max(0, Math.min(1, to))) / 100
  return c.parts.find((p) => p.id === id)?.[what] === value ? c : updatePart(release(c), id, (p) => ({ ...p, [what]: value }))
}

/** Turns the knob of a potentiometer. */
export const turnKnob = (c: Circuit, id: string, to: number): Circuit => slide(c, id, 'knob', to)

/** Changes how much light falls on a light sensor. */
export const setShine = (c: Circuit, id: string, to: number): Circuit => slide(c, id, 'shine', to)

/** The sun shines on all solar cells. */
export const setSun = (c: Circuit, shine: number): Circuit =>
  sunOf(c) !== undefined && c.parts.some((p) => p.type === 'solar' && p.shine !== shine) ? { ...c, parts: c.parts.map((p) => (p.type === 'solar' ? { ...p, shine } : p)) } : c

/** How much sun there is, if there are solar cells. */
export const sunOf = (c: Circuit): number | undefined => c.parts.find((p) => p.type === 'solar')?.shine

/** Heats or cools a heat sensor. */
export const setHeat = (c: Circuit, id: string, to: number): Circuit => slide(c, id, 'heat', to)

/** What a tap on a part does, if it does anything: flips a switch, makes everything lean, or changes the light around a light sensor or the heat around a heat sensor. */
export function tap(c: Circuit, id: string): Circuit | null {
  const part = c.parts.find((p) => p.id === id)
  if (part?.type === 'switch') return toggleSwitch(c, id)
  if (part?.type === 'tilt') return setLean(c, nextLean(part.lean!))
  if (part?.type === 'thermistor') return setHeat(c, id, part.heat! < 0.5 ? 1 : 0)
  if (part?.type === 'solar') return setSun(c, part.shine! < 0.5 ? 1 : 0)
  return part?.type === 'sensor' ? setShine(c, id, part.shine! < 0.5 ? 1 : 0) : null
}

/** Turns the knob of a multimeter. */
export const setMode = (c: Circuit, id: string, mode: Part['mode']): Circuit =>
  c.parts.find((p) => p.id === id)?.mode === mode ? c : updatePart(c, id, (p) => ({ ...p, mode }))

const step = (values: number[], value: number, by: 1 | -1) =>
  values[Math.max(0, Math.min(values.length - 1, values.indexOf(value) + by))]

/** Gives an LED the next color. */
export const nextTint = (c: Circuit, id: string): Circuit =>
  updatePart(c, id, (p) => ({ ...p, tint: TINTS[(TINTS.indexOf(p.tint ?? 'red') + 1) % TINTS.length] }))

export const stepValue = (c: Circuit, id: string, by: 1 | -1): Circuit =>
  updatePart(c, id, (p) => {
    const v = valueOf(p)
    if (!v) return p
    const next = step(v.values, v.value, by)
    return p.type === 'capacitor' ? { ...p, uf: next } : { ...p, ohms: next }
  })

export function canConnect(c: Circuit, a: Terminal, b: Terminal): boolean {
  if (sameTerminal(a, b)) return false
  return !c.wires.some(
    (w) => (sameTerminal(w.a, a) && sameTerminal(w.b, b)) || (sameTerminal(w.a, b) && sameTerminal(w.b, a)),
  )
}

export function connect(c: Circuit, a: Terminal, b: Terminal): Circuit {
  if (!canConnect(c, a, b)) return c
  const id = freshId('w', c.wires)
  return { ...c, wires: [...c.wires, { id, a, b, color: (Number(id.slice(1)) - 1) % WIRE_COLORS }] }
}

const isShare = (value?: number) => Number.isFinite(value) && value! >= 0 && value! <= 1
const isLean = (value?: number) => Number.isFinite(value) && Math.abs(value!) <= 1

/** Rejects anything that is not a well-formed circuit, so damaged saved data can never break the page. */
export function parseCircuit(value: unknown): Circuit | null {
  if (typeof value !== 'object' || value === null) return null
  const { parts: saved, wires, board, pcb } = value as Partial<Circuit>
  if (!Array.isArray(saved) || !Array.isArray(wires) || (pcb && (board || !isPcb(pcb)))) return null
  // The page may have closed while a button was pressed.
  const parts = saved.map((p) => (p?.type === 'button' ? { ...p, closed: undefined } : p))
  const ids = new Map<string, PartType>()
  for (const p of parts) {
    if (!p || typeof p.id !== 'string' || ids.has(p.id) || !PART_TYPES.includes(p.type)) return null
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || ![0, 90, 180, 270].includes(p.rot)) return null
    if (p.type === 'resistor' && !RESISTOR_VALUES.includes(p.ohms as number)) return null
    if (p.type === 'potentiometer' && !(POTENTIOMETER_VALUES.includes(p.ohms as number) && isShare(p.knob))) return null
    if ((p.type === 'sensor' || p.type === 'solar') && !isShare(p.shine)) return null
    if (p.type === 'thermistor' && !isShare(p.heat)) return null
    if (p.type === 'tilt' && !isLean(p.lean)) return null
    if (p.type === 'capacitor' && !CAPACITOR_VALUES.includes(p.uf as number)) return null
    if (p.tint !== undefined && !(p.type === 'led' && TINTS.includes(p.tint))) return null
    if (p.type === 'meter' && p.mode !== 'V' && p.mode !== 'A' && p.mode !== 'Ω') return null
    if (board ? !BOARD_PARTS.includes(p.type) || !Array.isArray(p.holes) || p.holes.length !== shapeOf(p.type).pins.length || !p.holes.every(isHole) || (isStiff(p.type) && !fitsStiff(p.type, p.holes)) : p.holes) return null
    if (pcb ? !(p.type === 'meter' ? validTips(p, parts) : validPads(pcb, p)) : p.pads || p.tips) return null
    ids.set(p.id, p.type)
  }
  if (pcb) {
    const pads = parts.flatMap((p) => p.pads ?? [])
    return new Set(pads).size === pads.length ? etch(parts, pcb) : null
  }
  const pinOk = (t: Terminal | undefined) => {
    if (board) return t?.part === HOLE && isHole(t.pin)
    const type = t && ids.get(t.part)
    return !!type && Number.isInteger(t.pin) && t.pin >= 0 && t.pin < shapeOf(type).pins.length
  }
  const wireIds = new Set<string>()
  for (const w of wires) {
    if (!w || typeof w.id !== 'string' || wireIds.has(w.id) || !pinOk(w.a) || !pinOk(w.b)) return null
    if (!Number.isInteger(w.color) || w.color < 0 || w.color >= WIRE_COLORS) return null
    wireIds.add(w.id)
  }
  if (!board) return { parts, wires }
  const circuit: Circuit = { parts, wires, board: true }
  // One lead per hole.
  return plugged(circuit).size === parts.flatMap((p) => p.holes).length + 2 * wires.length ? circuit : null
}

export interface History {
  past: Circuit[]
  present: Circuit
  future: Circuit[]
}

export type HistoryAction =
  | { type: 'edit'; circuit: Circuit }
  /** Flipping a switch, turning a knob, leaning, changing the light, heating or unscrewing a bulb: operating the circuit is not an undo step. */
  | { type: 'operate'; circuit: Circuit }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'load'; circuit: Circuit }

const LIMIT = 60

const OPERATED = ['closed', 'out', 'knob', 'shine', 'heat', 'lean'] as const

/** Undo restores the build but leaves switches, knobs, bulbs, the light and the heat the way the learner last set them. */
function keepOperated(target: Circuit, current: Circuit): Circuit {
  const now = new Map(release(current).parts.map((p) => [p.id, p]))
  return {
    ...target,
    parts: target.parts.map((p) => {
      const n = now.get(p.id)
      const changed = n?.type === p.type ? OPERATED.filter((key) => n[key] !== p[key]) : []
      return changed.length > 0 ? { ...p, ...Object.fromEntries(changed.map((key) => [key, n![key]])) } : p
    }),
  }
}

export const startHistory = (circuit: Circuit = EMPTY): History => ({ past: [], present: circuit, future: [] })

export function historyReducer(h: History, action: HistoryAction): History {
  switch (action.type) {
    case 'edit':
      if (action.circuit === h.present) return h
      // A new tilt switch leans as much as those that are there.
      return { past: [...h.past, release(h.present)].slice(-LIMIT), present: setLean(release(action.circuit), leanOf(h.present) ?? leanOf(action.circuit) ?? 0), future: [] }
    case 'operate':
      return { ...h, present: action.circuit }
    case 'undo': {
      const last = h.past.at(-1)
      if (!last) return h
      return { past: h.past.slice(0, -1), present: keepOperated(last, h.present), future: [h.present, ...h.future] }
    }
    case 'redo': {
      const [next, ...future] = h.future
      if (!next) return h
      return { past: [...h.past, h.present], present: keepOperated(next, h.present), future }
    }
    case 'load':
      return startHistory(action.circuit)
  }
}
