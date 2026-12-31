import { canPlug, isBeside, middle, plug, schematicOf, turnOnBoard } from '../circuit/board'
import { canConnect, flipPart, valueOf } from '../circuit/edit'
import { shapeOf, terminalPosition } from '../circuit/geometry'
import { groups } from '../circuit/groups'
import { covered, end, endNode, HOLE, holePosition, isStiff, pinNode, plugged, STRIPS, type Lead } from '../circuit/holes'
import { addToPcb, canStand, canTouch, checkPcb, cut, draw, etch, extend, hasMetal, middleOf, moveOnPcb, netsOf, positionOf, runsOf, turnOf, turnOnPcb, type Check, type Rat, type Side } from '../circuit/pcb'
import { facingOf } from '../circuit/tilt'
import { isPolar, key, type Circuit, type Part, type PartType, type Point, type Terminal, type Wire } from '../circuit/types'
import { boardFor, type Clear } from './boarding'
import { stockLeft, type Level } from './levels'
import { sameCircuit } from './match'
import { designsOf } from './solutions'

/** One thing to do with the hands that brings the circuit closer to a solution. */
export type Step =
  /** With `holes`, the part goes right to its place on a board. */
  | { kind: 'take'; type: PartType; holes?: number[] }
  | { kind: 'remove' | 'flip' | 'turn'; part: string }
  | { kind: 'cut'; wire: string }
  | { kind: 'connect'; from: Terminal; to: Terminal }
  /** On a breadboard: a leg goes to another hole, or a new wire from hole to hole. */
  | { kind: 'plug'; lead: Lead | null; from: number; to: number }
  /** On a circuit board. With `again`, there is a line already, but it is broken. */
  | { kind: 'draw'; side: Side; path: number[]; again?: boolean }
  | { kind: 'touch'; part: string; pin: number; to: number }
  | { kind: 'move'; part: string; by: Point }
  | { kind: 'mode'; part: string; mode: NonNullable<Part['mode']> }
  | { kind: 'value'; part: string; by: 1 | -1 }
  | { kind: 'knob'; part: string; from: number; to: number }

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function lowest<T>(items: Iterable<T>, cost: (item: T) => number): T | null {
  let best: T | null = null
  let least = Infinity
  for (const item of items) {
    const value = cost(item)
    if (value >= least) continue
    best = item
    least = value
  }
  return best
}

const stepsBetween = (part: Part, wanted: Part): number => {
  const [now, then] = [valueOf(part), valueOf(wanted)]
  return now && then ? then.values.indexOf(then.value) - now.values.indexOf(now.value) : 0
}

/** What is left to do on a part itself, once everything is connected. */
function adjust(level: Level, pairs: [now: Part, wanted: Part][], c: Circuit, design: Circuit): Step | null {
  for (const [now, wanted] of pairs) {
    const turn = now.type === 'tilt' ? (facingOf(design, wanted) - facingOf(c, now) + 360) % 360 : 0
    // Turned around, a tilt switch keeps its connections. On a board, its legs would need other holes for a quarter turn.
    if (turn === 180 && !c.pcb) return { kind: 'flip', part: now.id }
    if (turn !== 0) return { kind: c.board || c.pcb ? 'remove' : 'turn', part: now.id }
    if (now.type === 'meter' && now.mode !== wanted.mode) return { kind: 'mode', part: now.id, mode: wanted.mode! }
    const steps = stepsBetween(now, wanted)
    if (steps !== 0) return { kind: 'value', part: now.id, by: steps > 0 ? 1 : -1 }
  }
  // Only a goal without knobs leaves them to the learner.
  if (level.rows.some((r) => r.knobs)) return null
  const [turned] = pairs.filter(([now, wanted]) => now.type === 'potentiometer' && now.knob !== wanted.knob)
  return turned ? { kind: 'knob', part: turned[0].id, from: turned[0].knob!, to: turned[1].knob! } : null
}

// The table and the breadboard: any part may do the job of another one of its kind.

/** Which pin of the wanted part each pin stands for, and whether the part has to be turned around for that. */
interface Turn {
  pins: number[]
  by?: 'flip' | 'turn'
}

function turnsOf(c: Circuit, part: Part): Turn[] {
  if (part.type === 'relay') return [{ pins: [0, 1, 2, 3, 4] }, { pins: [1, 0, 2, 3, 4] }]
  if (isStiff(part.type)) return [{ pins: shapeOf(part.type).pins.map((_, i) => i) }]
  if (part.type === 'transistor' || part.type === 'potentiometer') {
    const turned = c.board && turnOnBoard(c, part.id).parts.find((p) => p.id === part.id)!.holes!
    const reversed = turned && turned.join() === part.holes!.toReversed().join()
    return [{ pins: [0, 1, 2] }, ...(reversed ? [{ pins: [2, 1, 0], by: 'turn' as const }] : [])]
  }
  return [{ pins: [0, 1] }, { pins: [1, 0], ...(isPolar(part.type) && { by: 'flip' as const }) }]
}

/** Whether a part can become the wanted one. Colors, broken bulbs and unknown values stay as they are. */
const suits = (p: Part, q: Part) =>
  p.type === q.type && !p.fault === !q.fault && p.tint === q.tint && !p.unmarked === !q.unmarked && (!p.unmarked || p.ohms === q.ohms)

/** Every way to give the wanted parts to those on the bench. */
function* assign(wanted: Part[], here: Part[]): Generator<Map<string, Part>> {
  const [first, ...rest] = wanted
  if (!first) {
    yield new Map()
    return
  }
  const able = here.filter((p) => suits(p, first))
  for (const p of able) for (const map of assign(rest, here.filter((q) => q !== p))) yield new Map([...map, [p.id, first]])
  if (able.length < wanted.filter((q) => suits(q, first)).length) yield* assign(rest, here)
}

/** A circuit as metal nodes with pins in them, joined by wires. */
interface Metal {
  pins: { key: string; part: Part; pin: number; node: string }[]
  wires: { id: string; a: string; b: string }[]
}

const metalOf = (c: Circuit, without?: string): Metal => ({
  pins: c.parts.filter((p) => p.id !== without).flatMap((part) =>
    Array.from({ length: turnsOf({ parts: [], wires: [] }, part)[0].pins.length }, (_, pin) => ({ key: `${part.id}.${pin}`, part, pin, node: pinNode(part, pin) }))),
  wires: c.wires.filter((w) => !w.fault && w.a.part !== without && w.b.part !== without).map((w) => ({ id: w.id, a: endNode(w.a), b: endNode(w.b) })).filter((w) => w.a !== w.b),
})

interface State {
  /** Edits that are still needed for the connections. */
  cost: number
  /** Legs that share a strip with the wrong neighbours. */
  misfits: string[]
  /** Wires that join what has to stay apart. */
  wrong: string[]
  /** Parts that the solution does not have, but that are in the way. */
  extra: string[]
  /** For each connection, the groups of nodes that are not joined yet. */
  islands: Map<number, string[][]>
  /** All nodes that wires already join to a node. */
  joined: (node: string) => string[]
}

/** Compares the connections with the wanted ones: `labels` has the wanted connection of each pin. */
function weigh({ pins, wires }: Metal, labels: Map<string, number>, absent: number[]): State {
  const nets = new Map<string, Map<number, string[]>>()
  for (const p of pins) {
    const label = labels.get(p.key)
    if (label === undefined) continue
    const here = nets.get(p.node) ?? new Map<number, string[]>()
    nets.set(p.node, here.set(label, [...(here.get(label) ?? []), p.key]))
  }
  // A strip belongs to the connection that most legs and wires in it want. Stiff legs cannot move away from the others.
  const stiff = new Map(pins.filter((p) => isStiff(p.part.type)).map((p) => [p.node, labels.get(p.key)]))
  const owner = new Map<string, number>()
  const misfits: string[] = []
  const wants = (node: string, net: number) => wires.filter((w) => (w.a === node && nets.get(w.b)?.has(net)) || (w.b === node && nets.get(w.a)?.has(net))).length
  for (const [node, here] of nets) {
    const net = here.size === 1 ? [...here.keys()][0] : stiff.get(node) ?? lowest(here.keys(), (n) => -here.get(n)!.length - wants(node, n))!
    owner.set(node, net)
    for (const [other, legs] of here) if (other !== net) misfits.push(...legs)
  }
  const wanted = new Set(owner.keys())
  // What belongs to nothing yet goes along with its neighbours.
  for (let changed = true; changed; ) {
    changed = false
    for (const { a, b } of wires) {
      const [p, q] = [owner.get(a), owner.get(b)]
      if ((p === undefined) === (q === undefined)) continue
      owner.set(p === undefined ? a : b, (p ?? q)!)
      changed = true
    }
  }
  const { find, join } = groups<string>()
  const wrong: string[] = []
  for (const w of wires) {
    if (owner.get(w.a) === owner.get(w.b)) join(w.a, w.b)
    else wrong.push(w.id)
  }
  const extra = [...new Set(pins.filter((p) => !labels.has(p.key) && !(p.part.type === 'meter' && p.part.mode === 'V')).map((p) => p.part.id))].filter((id) =>
    new Set(pins.filter((p) => p.part.id === id).map((p) => owner.get(p.node)).filter((net) => net !== undefined)).size > 1)

  const islands = new Map<number, string[][]>()
  const pieces = new Map<number, number>()
  const count = (net: number) => pieces.set(net, (pieces.get(net) ?? 0) + 1)
  for (const node of wanted) {
    const groups = islands.get(owner.get(node)!) ?? []
    const known = groups.find(([other]) => find(other) === find(node))
    if (known) known.push(node)
    else {
      groups.push([node])
      count(owner.get(node)!)
    }
    islands.set(owner.get(node)!, groups)
  }
  for (const leg of misfits) count(labels.get(leg)!)
  absent.forEach(count)
  const missing = [...pieces.values()].reduce((sum, n) => sum + n - 1, 0)
  return { cost: misfits.length + wrong.length + extra.length + missing, misfits, wrong, extra, islands, joined: (node) => [...owner.keys()].filter((other) => find(other) === find(node)) }
}

interface Fit {
  cost: number
  /** The wanted part that each part on the bench stands for. */
  roles: Map<string, Part>
  turns: Map<string, Turn>
  labels: Map<string, number>
  absent: number[]
  missing: Part[]
}

/** With more ways than this to give out equal parts, trying all of them takes too long. */
const MANY = 40

/** How many ways there are to give the wanted parts to those on the bench. */
function waysFor(wanted: Part[], here: Part[]): number {
  let ways = 1
  for (const first of wanted.filter((p, i) => wanted.findIndex((q) => suits(q, p)) === i)) {
    const [some, many] = [wanted, here].map((list) => list.filter((p) => suits(p, first)).length).sort((a, b) => a - b)
    for (let i = 0; i < some; i++) ways *= many - i
  }
  return ways
}

/** Starts from the names of the parts, and changes places or turns parts around as long as that helps. */
function climb(wanted: Part[], here: Part[], options: Map<string, Turn[]>, readerFor: (roles: Map<string, Part>) => (turns: Map<string, Turn>) => Fit): Fit {
  const roles = new Map<string, Part>()
  const open = new Set(wanted)
  const give = (p: Part, role?: Part) => role && (roles.set(p.id, role), open.delete(role))
  for (const p of here) give(p, wanted.find((q) => q.id === p.id && suits(p, q)))
  for (const p of here) if (!roles.has(p.id)) give(p, [...open].find((q) => suits(p, q)))
  let now = readerFor(roles)(new Map([...roles.keys()].map((id) => [id, options.get(id)![0]])))
  for (let better = true; better; ) {
    better = false
    const consider = (next: Fit) => {
      if (next.cost >= now.cost - 1e-9) return
      now = next
      better = true
    }
    const ids = [...now.roles.keys()]
    for (const id of ids) {
      const other = options.get(id)!.find((t) => t !== now.turns.get(id))
      if (other) consider(readerFor(now.roles)(new Map([...now.turns, [id, other]])))
      const part = here.find((p) => p.id === id)!
      for (const role of wanted.filter((q) => suits(part, q) && q !== now.roles.get(id))) {
        const [before, holder] = [now.roles.get(id)!, [...now.roles].find(([, r]) => r === role)?.[0]]
        const next = new Map([...now.roles, [id, role]])
        if (holder) next.set(holder, before)
        consider(readerFor(next)(now.turns))
      }
    }
  }
  return now
}

/** The cheapest way to read the circuit as an unfinished version of a solution. */
function fitTo(c: Circuit, metal: Metal, wanted: Circuit): Fit {
  const nets = netsOf(wanted)
  // A pin without a wire has to stay free.
  wanted.parts.forEach((p, i) => turnsOf(wanted, p)[0].pins.forEach((pin) => nets.has(`${p.id}.${pin}`) || nets.set(`${p.id}.${pin}`, -1 - 10 * i - pin)))
  const options = new Map(c.parts.map((p) => [p.id, turnsOf(c, p)]))
  const readerFor = (roles: Map<string, Part>) => {
    const missing = wanted.parts.filter((p) => ![...roles.values()].includes(p))
    const absent = missing.flatMap((p) => turnsOf(wanted, p)[0].pins.map((pin) => nets.get(`${p.id}.${pin}`)!))
    const fixed = missing.length + [...roles].reduce((sum, [id, role]) => {
      const now = c.parts.find((p) => p.id === id)!
        return sum + Math.abs(stepsBetween(now, role)) + Number(now.mode !== role.mode) + (now.type === 'tilt' && facingOf(c, now) !== facingOf(wanted, role) ? 0.6 : 0) + (id === role.id ? 0 : 0.01)
    }, 0)
    return (turns: Map<string, Turn>): Fit => {
      const labels = new Map([...roles].flatMap(([id, role]) => turns.get(id)!.pins.map((pin, i): [string, number] => [`${id}.${i}`, nets.get(`${role.id}.${pin}`)!])))
      const turned = [...turns.values()].reduce((sum, t) => sum + (t.by ? 1 : 0), 0)
      return { cost: fixed + turned + weigh(metal, labels, absent).cost, roles, turns, labels, absent, missing }
    }
  }
  if (waysFor(wanted.parts, c.parts) > MANY) return climb(wanted.parts, c.parts, options, readerFor)
  let best: Fit | null = null
  for (const roles of assign(wanted.parts, c.parts)) {
    const read = readerFor(roles)
    let now = read(new Map([...roles.keys()].map((id) => [id, options.get(id)![0]])))
    const other = (turns: Map<string, Turn>, id: string) => new Map([...turns, [id, options.get(id)!.find((t) => t !== turns.get(id)) ?? turns.get(id)!]])
    const ids = [...roles.keys()].filter((id) => options.get(id)!.length > 1)
    for (let better = true; better; ) {
      better = false
      const tries = [...ids.map((id) => [id]), ...ids.flatMap((id, i) => ids.slice(i + 1).map((next) => [id, next]))]
      for (const some of tries) {
        const next = read(some.reduce(other, now.turns))
        if (next.cost >= now.cost) continue
        now = next
        better = true
      }
    }
    if (!best || now.cost < best.cost) best = now
  }
  return best!
}

/** Solutions after the first one are only for circuits that are already close to them. */
const DETOUR = 2.5

/** Connecting two holes with a wire is as good as moving a leg this much farther. */
const NEW_WIRE = 60
const CROWDED = 100
const HIDDEN = 200

function stepByHand(level: Level, c: Circuit, isClear: (hole: number) => boolean): Step | null {
  const metal = metalOf(c)
  const designs = designsOf(level).map((s): Circuit => {
    const { wires } = s.board ? schematicOf(s) : s
    // Parts that only lie around are not worth a hint.
    return { wires, parts: s.parts.filter((p) => wires.some((w) => w.a.part === p.id || w.b.part === p.id)) }
  })
  const fits = designs.map((wanted, i) => ({ wanted, fit: fitTo(c, metal, wanted), late: i > 0 ? DETOUR : 0 }))
  const { wanted, fit } = lowest(fits, (f) => f.fit.cost + f.late)!
  const { labels, absent } = fit
  const state = weigh(metal, labels, absent)
  const after = (next: Metal) => weigh(next, labels, absent).cost
  const strangers = c.parts.filter((p) => !fit.roles.has(p.id))
  const outOfStock = fit.missing.find((p) => stockLeft(level, c, p.type) <= 0)

  const inTheWay = state.extra.find((id) => after(metalOf(c, id)) < state.cost) ?? strangers.find((p) => p.type === outOfStock?.type)?.id
  if (inTheWay) return { kind: 'remove', part: inTheWay }

  const used = plugged(c)
  const under = covered(c)
  const freeIn = (strip: string) => STRIPS.get(strip)!.filter((h) => !used.has(h) && !under.has(h))
  /** A hole under a part can still take a wire, but nobody sees where it goes. */
  const reach = (from: number, to: number) => distance(holePosition(from), holePosition(to)) + (isClear(to) ? 0 : HIDDEN)
  /** Parts on a breadboard should not stand on top of each other. */
  const crowded = (next: Circuit, id: string) => {
    const at = middle(next.parts.find((p) => p.id === id)!.holes!)
    return CROWDED * next.parts.filter((p) => p.id !== id && !isBeside(p.type) && distance(middle(p.holes!), at) < 50).length
  }
  const moves = (leg: string, strips: Iterable<string>): { step: Step; cost: number; far: number }[] => {
    const [part, pin] = [leg.slice(0, leg.lastIndexOf('.')), Number(leg.slice(leg.lastIndexOf('.') + 1))]
    const lead: Lead = { part, pin }
    const from = c.parts.find((p) => p.id === part)!.holes![pin]
    const stands = !isBeside(c.parts.find((p) => p.id === part)!.type)
    // A tilt switch has to stay flat, or upright, as it is in the solution.
    const role = fit.roles.get(part)
    const lies = (to: number) => role?.type !== 'tilt' || facingOf(c, plug(c, lead, to).parts.find((p) => p.id === part)!) % 180 === role.rot % 180
    const effort = (to: number) => reach(from, to) + (stands ? crowded(plug(c, lead, to), part) : -NEW_WIRE)
    return [...strips].flatMap((strip) => {
      const to = lowest(freeIn(strip).filter((h) => canPlug(c, lead, h) && lies(h)), effort)
      return to === null ? [] : [{ step: { kind: 'plug' as const, lead, from, to }, cost: after(metalOf(plug(c, lead, to))), far: effort(to) }]
    })
  }

  const repairs = [
    ...state.misfits.flatMap((leg) => moves(leg, STRIPS.keys())),
    ...state.wrong.map((wire) => ({ step: { kind: 'cut' as const, wire }, cost: after({ ...metal, wires: metal.wires.filter((w) => w.id !== wire) }), far: 0 })),
  ]
  const repair = lowest(repairs.filter((r) => r.cost < state.cost), (r) => r.cost + r.far / 1e4)
  // Whatever is connected wrongly goes first. Until then, turning a part around looks like the wrong advice.
  const [turned] = [...fit.turns].filter(([, turn]) => turn.by)
  if (turned && repair?.step.kind !== 'cut') return { kind: turned[1].by!, part: turned[0] }
  if (repair) return repair.step

  if (fit.missing.length > 0) return { kind: 'take', type: fit.missing[0].type }

  for (const net of new Set(netsOf(wanted).values())) {
    const groups = state.islands.get(net) ?? []
    if (groups.length < 2) continue
    const pairs = groups.flatMap((a, i) => groups.slice(i + 1).flatMap((b) => a.flatMap((p) => b.map((q) => [p, q]))))
    if (!c.board) {
      const [p, q] = lowest(pairs.map((pair) => pair.map((node) => metal.pins.find((pin) => pin.node === node)!)), ([p, q]) =>
        distance(terminalPosition(c, { part: p.part.id, pin: p.pin })!, terminalPosition(c, { part: q.part.id, pin: q.pin })!))!
      const [from, to] = [p, q].map((end): Terminal => ({ part: end.part.id, pin: end.pin }))
      // A wire that is broken inside has to go before a new one can take its place.
      const dud = c.wires.find((w) => w.fault && !canConnect({ ...c, wires: [w] }, from, to))
      return dud ? { kind: 'cut', wire: dud.id } : { kind: 'connect', from, to }
    }
    // Where a strip is full, another one that is connected to it does the same job.
    const open = (node: string) => {
      const strip = node.slice(HOLE.length)
      return freeIn(strip).length > 0 ? [strip] : [strip, ...state.joined(node).map((other) => other.slice(HOLE.length)).filter((other) => freeIn(other).length > 0)]
    }
    const strips = pairs.flatMap(([a, b]) => open(a).flatMap((p) => open(b).map((q) => [p, q])))
    const ways = strips.flatMap(([p, q]) => {
      const holes = [[p, q], [q, p]].flatMap(([a, z]) => freeIn(a).filter(isClear).flatMap((from) => freeIn(z).map((to) => [from, to])))
      const jumper = lowest(holes, ([from, to]) => reach(from, to))
      // A leg that touches nothing yet can simply move over.
      const alone = [[p, q], [q, p]].flatMap(([strip, other]) => {
        const leads = STRIPS.get(strip)!.filter((h) => used.has(h)).map((h) => used.get(h)!)
        const [lead] = leads
        if (leads.length !== 1 || !('part' in lead) || c.parts.find((x) => x.id === lead.part)!.type === 'battery') return []
        return moves(key(lead), [other])
      })
      return [
        ...alone,
        ...(jumper ? [{
          step: { kind: 'plug' as const, lead: null, from: jumper[0], to: jumper[1] }, far: reach(jumper[0], jumper[1]) + NEW_WIRE,
          cost: after({ ...metal, wires: [...metal.wires, { id: '', a: endNode(end(jumper[0])), b: endNode(end(jumper[1])) }] }),
        }] : []),
      ]
    })
    const way = lowest(ways.filter((w) => w.cost < state.cost), (w) => w.far)
    if (way) return way.step
  }
  const left = adjust(level, [...fit.roles].map(([id, role]) => [c.parts.find((p) => p.id === id)!, role]), c, wanted)
  if (left) return left
  // Everything is in place, so whatever goes wrong comes from something that does not belong here.
  const wired = new Set([...metal.wires.flatMap((w) => [w.a, w.b])])
  const stranger = strangers.find((p) => metal.pins.some((pin) => pin.part === p && (c.board || wired.has(pin.node))))
  return stranger ? { kind: 'remove', part: stranger.id } : null
}

/** What the hints of each own breadboard lead to. */
const goals = new WeakMap<Level, Circuit>()

const endsOf = (w: Wire) => [w.a.pin, w.b.pin].sort((p, q) => p - q).join()
const sameWire = (a: Wire, b: Wire) => endsOf(a) === endsOf(b)

/** On somebody's own breadboard, only the schematic counts. So hints lead to a finished layout that keeps what is right already. */
function stepOnOwnBoard(level: Level, c: Circuit, isClear: (hole: number) => boolean, clear: Clear): Step | null {
  const plan = level.plan!
  if (sameCircuit(c, plan)) return null
  const lying = c.parts.find((p) => p.type === 'tilt' && !plan.parts.some((q) => q.type === 'tilt' && facingOf(plan, q) === facingOf(c, p)))
  if (lying) return { kind: plan.parts.some((q) => q.type === 'tilt' && Math.abs(facingOf(plan, q) - facingOf(c, lying)) === 180) ? 'flip' : 'remove', part: lying.id }
  const metal = metalOf(c)
  const { labels, absent, roles, turns } = fitTo(c, metal, plan)
  const { misfits, wrong, extra } = weigh(metal, labels, absent)
  const right = misfits.length + wrong.length + extra.length === 0 && roles.size === c.parts.length && ![...turns.values()].some((t) => t.by) && [...roles].every(([id, role]) => stepsBetween(c.parts.find((p) => p.id === id)!, role) === 0)
  if (!right) {
    const step = stepByHand(level, c, isClear)
    // What cannot be moved to its place has to come off first.
    const stuck = misfits[0]?.slice(0, misfits[0].lastIndexOf('.')) ?? extra[0]
    return step ?? (stuck ? { kind: 'remove', part: stuck } : wrong.length > 0 ? { kind: 'cut', wire: wrong[0] } : null)
  }
  // The same board with the names of the plan.
  const named = (some: Circuit): Circuit => ({
    ...some,
    parts: some.parts.map((p) => ({ ...roles.get(p.id)!, holes: turns.get(p.id)!.pins.map((_, pin) => p.holes![turns.get(p.id)!.pins.indexOf(pin)]) })),
  })
  const now = named(c)
  const holds = (goal: Circuit) => now.parts.every((p) => goal.parts.find((q) => q.id === p.id)!.holes!.join() === p.holes!.join()) && now.wires.every((w) => goal.wires.some((v) => sameWire(v, w)))
  const last = goals.get(level)
  const goal = last && holds(last) ? last : boardFor(plan, now, clear)
  if (!goal) {
    // There is no room for the rest, so something has to make some.
    const movable = c.parts.filter((p) => p.type !== 'battery')
    const without = (id: string): Circuit => ({ ...c, parts: c.parts.filter((p) => p.id !== id) })
    const best = movable.find((p) => boardFor(plan, named(without(p.id)), clear)) ?? movable.at(-1)
    return best ? { kind: 'remove', part: best.id } : c.wires.length > 0 ? { kind: 'cut', wire: c.wires[0].id } : null
  }
  goals.set(level, goal)
  const next = plan.parts.find((p) => !c.parts.some((q) => q.id === p.id))
  if (next) {
    const place = goal.parts.find((p) => !now.parts.some((q) => q.id === p.id) && suits(p, next) && valueOf(p)?.value === valueOf(next)?.value)!
    return { kind: 'take', type: next.type, holes: place.holes }
  }
  const lacks = (some: Circuit | null) => some?.wires.filter((w) => !now.wires.some((v) => sameWire(v, w))) ?? []
  const open = (w: Wire) => isClear(w.a.pin) || isClear(w.b.pin)
  // All parts are there now, so it is certain what can be seen. Turned parts may hide other holes than expected.
  const wires = lacks(goal).every(open) ? lacks(goal) : lacks(boardFor(plan, now, () => isClear))
  const [wire] = wires
  if (!wire) return lacks(goal).length > 0 ? { kind: 'remove', part: c.parts.findLast((p) => p.type !== 'battery')!.id } : null
  const [from, to] = isClear(wire.a.pin) ? [wire.a.pin, wire.b.pin] : [wire.b.pin, wire.a.pin]
  return { kind: 'plug', lead: null, from, to }
}

/** Compares a breadboard with its schematic: whether something is missing, and whether something is connected that must stay apart. */
export function compareWith(c: Circuit, plan: Circuit): { missing: boolean; loose: boolean; joined: boolean; facing: boolean } {
  const metal = metalOf(c)
  const { labels, absent, missing, turns, roles } = fitTo(c, metal, plan)
  const { misfits, wrong, extra, islands } = weigh(metal, labels, absent)
  return {
    missing: missing.length > 0, loose: [...islands.values()].some((pieces) => pieces.length > 1),
    joined: misfits.length + wrong.length + extra.length > 0 || [...turns.values()].some((t) => t.by),
    facing: c.parts.some((p) => p.type === 'tilt' && roles.has(p.id) && facingOf(c, p) !== facingOf(plan, roles.get(p.id)!)),
  }
}

// The circuit board: every part has its name, and lines must not cross.

/** A line goes around everything in its way if there is any way at all. */
const FAR = 60

/** The way of a line that touches nothing of another connection, or null. */
function wayFor(c: Circuit, check: Check, { net, from, to }: Rat): { side: Side; path: number[] } | null {
  for (const side of c.pcb!.sides === 2 ? ([0, 1] as const) : ([0] as const)) {
    if (!hasMetal(c, side, from) || !hasMetal(c, side, to)) continue
    const foreign = new Set<number>()
    for (const [pad, n] of check.pads) if (n !== net) foreign.add(pad)
    for (const run of runsOf(c)) if (run.side === side && check.runs.has(run.id) && check.runs.get(run.id) !== net) run.points.forEach((p) => foreign.add(p))
    const path = extend(c, side, [from], to, (p) => !foreign.has(p), FAR)
    if (path.length > 1 && !path.some((p) => foreign.has(p))) return { side, path }
  }
  return null
}

/** Tries to finish all lines, one after the other. Returns the first one, or null when the rest would get stuck. */
function finish(c: Circuit, plan: Circuit, tries = 12): { side: Side; path: number[] } | null {
  const check = checkPcb(c, plan)
  const long = (r: Rat) => distance(positionOf(c.pcb!, r.from), positionOf(c.pcb!, r.to))
  const byLength = check.rats.toSorted((p, q) => long(p) - long(q))
  const orders = [check.rats, byLength, ...byLength.map((r) => [r, ...byLength.filter((q) => q !== r)])].slice(0, tries)
  for (const order of orders) {
    let first: { side: Side; path: number[] } | null = null
    let now = c
    let known = check
    for (const { net } of order) {
      const rat = known.rats.find((r) => r.net === net)
      const way = rat && wayFor(now, known, rat)
      if (!way) {
        first = null
        break
      }
      first ??= way
      now = draw(now, way.side, way.path)
      known = checkPcb(now, plan)
    }
    if (first) return first
  }
  return null
}

/** Ways to put a part somewhere else, the short ones first. */
const ASIDE: Point[] = [-160, -100, -40, 0, 40, 100, 160].flatMap((x) => [-160, -100, -40, 0, 40, 100, 160].map((y) => ({ x, y }))).toSorted((p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y))

function stepOnPcb(level: Level, c: Circuit): Step | null {
  const b = c.pcb!
  const [design] = designsOf(level)
  const plan = level.plan ?? schematicOf(design)
  const place = (id: string) => design.parts.find((p) => p.id === id)?.pads

  /** Brings a part closer to where the solution has it, if there is room. */
  const settle = (now: Circuit, id: string): { step: Step; next: Circuit } | null => {
    const { pads } = now.parts.find((p) => p.id === id)!
    const there = place(id)!
    if (turnOf(b, there) !== turnOf(b, pads!)) {
      const next = turnOnPcb(now, id)
      const turned = [next, turnOnPcb(next, id), turnOnPcb(turnOnPcb(next, id), id)]
      return turned.some((x) => turnOf(b, x.parts.find((p) => p.id === id)!.pads!) === turnOf(b, there)) ? { step: { kind: 'turn', part: id }, next } : null
    }
    const [from, to] = [middleOf(b, pads!), middleOf(b, there)]
    const by = { x: to.x - from.x, y: to.y - from.y }
    const next = moveOnPcb(now, id, by.x, by.y)
    return next.parts.find((p) => p.id === id)!.pads!.join() === there.join() ? { step: { kind: 'move', part: id, by }, next } : null
  }
  const placed = c.parts.filter((p) => p.pads)
  const movable = placed.filter((p) => p.type !== 'battery' && place(p.id))
  /** One part makes room, so that something else becomes possible. */
  const makeRoom = (parts: Part[], helps: (next: Circuit, moved: Part) => boolean): Step | null => {
    for (const p of parts) {
      const by = ASIDE.find(({ x, y }) => {
        const next = moveOnPcb(c, p.id, x, y)
        return next !== c && helps(next, p)
      })
      if (by) return { kind: 'move', part: p.id, by }
    }
    return null
  }

  const absent = design.parts.find((p) => !c.parts.some((q) => q.id === p.id))
  if (absent) {
    // On somebody's own board, a part goes right to its place.
    const pads = level.designs && place(absent.id)
    if (pads && canStand(c, absent.type, pads)) return { kind: 'take', type: absent.type, holes: pads }
    const fits = (now: Circuit) => addToPcb(now, absent.type, undefined, level.plan) !== now
    if (fits(c)) return { kind: 'take', type: absent.type }
    const astray = pads && movable.find((p) => place(p.id)!.join() !== p.pads!.join())
    return makeRoom(movable, fits) ?? (astray ? settle(c, astray.id)?.step ?? { kind: 'remove', part: astray.id } : { kind: 'take', type: absent.type })
  }

  const lying = c.parts.find((p) => p.type === 'tilt' && facingOf(c, p) !== facingOf(design, design.parts.find((q) => q.id === p.id) ?? p))
  if (lying) {
    const wanted = facingOf(design, design.parts.find((q) => q.id === lying.id)!)
    const turns = [1, 2, 3].reduce<Circuit[]>((list) => [...list, turnOnPcb(list.at(-1) ?? c, lying.id)], [])
    return { kind: turns.some((next) => facingOf(next, next.parts.find((p) => p.id === lying.id)!) === wanted) ? 'turn' : 'remove', part: lying.id }
  }

  const crack = runsOf(c).find((r) => r.pieces.some((piece) => b.cracks?.includes(piece)))
  if (crack) return { kind: 'draw', side: crack.side, path: crack.points, again: true }

  const effort = (now: Circuit) => {
    const { bridges, rats } = checkPcb(now, plan)
    return bridges.length + rats.length
  }
  const check = checkPcb(c, plan)
  const isLoose = (part: Part) => !runsOf(c).some((r) => part.pads!.includes(r.points[0]) || part.pads!.includes(r.points.at(-1)!))
  if (check.bridges.length > 0) {
    const reversed = placed.toSorted((p, q) => Number(place(q.id)?.join() !== q.pads!.join()) - Number(place(p.id)?.join() !== p.pads!.join())).find((p) => {
      if (isPolar(p.type)) return effort(flipPart(c, p.id)) + 1 < effort(c)
      return p.type === 'transistor' && effort(etch(c.parts.map((q) => (q === p ? { ...q, pads: q.pads!.toReversed() } : q)), b)) + 1 < effort(c)
    })
    if (reversed) return { kind: isPolar(reversed.type) ? 'flip' : 'turn', part: reversed.id }
    return { kind: 'cut', wire: check.bridges[0] }
  }
  if (check.rats.length > 0) {
    // A part that the level has put there the wrong way round.
    const crooked = movable.find((p) => level.start.parts.some((q) => q.id === p.id) && isLoose(p) && settle(c, p.id)?.step.kind === 'turn')
    if (crooked) return { kind: 'turn', part: crooked.id }
    const way = finish(c, plan)
    if (way) return { kind: 'draw', ...way }
    const blocking = runsOf(c).find((r) => finish(cut(c, r.id), plan, 3))
    if (blocking) return { kind: 'cut', wire: blocking.id }
    const wrong = movable.filter((p) => place(p.id)!.join() !== p.pads!.join())
    const fixes = wrong.flatMap((p) => settle(c, p.id) ?? [])
    const fix = fixes.find(({ next }) => finish(next, plan, 3)) ?? fixes[0]
    if (fix) return fix.step
    // All places are taken by each other.
    const room = makeRoom(wrong, (next, moved) => wrong.some((q) => q !== moved && settle(next, q.id)))
    if (room) return room
    const odd = runsOf(c).find((r) => r.pieces.some((piece) => !design.pcb!.copper.includes(piece)))
    if (odd) return { kind: 'cut', wire: odd.id }
    const open = runsOf(design).find((r) => r.pieces.some((piece) => !b.copper.includes(piece)))
    return open && wrong.length === 0 ? { kind: 'draw', side: open.side, path: open.points } : null
  }

  const nets = netsOf(plan)
  for (const meter of c.parts.filter((p) => p.tips)) {
    const wanted = [0, 1].map((pin) => nets.get(`${meter.id}.${pin}`))
    const now = meter.tips!.map((tip) => check.pads.get(tip))
    if (now[0] !== now[1] && now[0] === wanted[1] && now[1] === wanted[0]) return { kind: 'flip', part: meter.id }
    for (const pin of [0, 1]) {
      if (wanted[pin] === undefined || now[pin] === wanted[pin]) continue
      const from = meter.tips![pin]
      const to = lowest([...check.pads].filter(([point, net]) => net === wanted[pin] && canTouch(c, meter.id, pin, point)).map(([point]) => point), (point) =>
        from < 0 ? -positionOf(b, point).y : distance(positionOf(b, from), positionOf(b, point)))
      if (to !== null) return { kind: 'touch', part: meter.id, pin, to }
    }
  }
  return adjust(level, c.parts.flatMap((p) => design.parts.filter((q) => q.id === p.id).map((q): [Part, Part] => [p, q])), c, design)
}

/**
 * The next step from any circuit to a solution of its level, or null when only a new start helps.
 * `clear` tells which holes of a breadboard are not hidden under a part.
 */
export function nextStep(level: Level, c: Circuit, clear: Clear = () => () => true): Step | null {
  if (c.pcb) return stepOnPcb(level, c)
  const isClear = c.board ? clear(c) : () => true
  return c.board && level.designs ? stepOnOwnBoard(level, c, isClear, clear) : stepByHand(level, c, isClear)
}

