import { isTimed } from '../circuit/simulate'
import type { Lean } from '../circuit/tilt'
import { tidy } from '../circuit/tidy'
import type { Circuit, PartType } from '../circuit/types'
import { applyRow, describe, evaluate, naturalRoles, watch, type Row } from './evaluate'
import type { Level } from './levels'
import { nameOf, planFor } from './maker'

/** Somebody's own circuit as a problem for a friend: only what it does is told, not how. */

/** What keeps a circuit from becoming a task. */
export type TaskObstacle = 'loose' | 'noBattery' | 'dull' | 'tricky'

/** Goals have to fit on the card, and nobody reads more of them. */
const MOST_ROWS = 4
/** More switches and buttons than this give too many ways to press them. */
const MOST_HANDS = 4
const MOST_LAMPS = 4
/** Long enough to see that something blinks. */
const SECONDS = 4

const RESULTS: PartType[] = ['lamp', 'led', 'buzzer', 'speaker', 'motor', 'display']

const INPUTS = ['switches', 'buttons', 'sensors', 'heats', 'lean', 'sun'] as const
type State = Pick<Row, (typeof INPUTS)[number]>

/** Every way to set the switches, buttons, light, heat and lean of a circuit, with the calmest one first. */
function statesOf(c: Circuit): State[] {
  const roles = naturalRoles(c)
  const ways = (n: number): boolean[][] => (n === 0 ? [[]] : ways(n - 1).flatMap((rest) => [[...rest, false], [...rest, true]]))
  const hands = (list: string[], key: 'switches' | 'buttons'): State[] => (list.length === 0 ? [{}] : ways(list.length).map((w) => ({ [key]: w })))
  // All sensors are in the same place, so they notice the same.
  const same = (list: string[], key: 'sensors' | 'heats', values: number[]): State[] => (list.length === 0 ? [{}] : values.map((v) => ({ [key]: list.map(() => v) })))
  const cells = c.parts.some((p) => p.type === 'solar')
  // The sun is the light that the sensors notice, too.
  const lights = same(roles.sensors, 'sensors', [1, 0])
  const days: State[] = !cells ? lights : [1, 0].map((sun, i) => ({ ...(roles.sensors.length > 0 && lights[i]), sun }))
  const leans: State[] = c.parts.some((p) => p.type === 'tilt') ? (['level', 'left', 'right'] as Lean[]).map((lean) => ({ lean })) : [{}]
  const mix = (a: State[], b: State[]) => a.flatMap((x) => b.map((y) => ({ ...x, ...y })))
  const effort = (s: State) => [...(s.switches ?? []), ...(s.buttons ?? [])].filter(Boolean).length + Number(!!s.lean && s.lean !== 'level')
  return [hands(roles.switches, 'switches'), hands(roles.buttons, 'buttons'), days, same(roles.thermistors, 'heats', [0, 1]), leans].reduce(mix)
    .map((state, i) => ({ state, i })).sort((a, b) => effort(a.state) - effort(b.state) || a.i - b.i).map(({ state }) => state)
}

/** Holds one state after the other, and tells what happens in each. */
function told(c: Circuit, states: State[]): (Row | null)[] {
  const roles = naturalRoles(c)
  const seconds = isTimed(c) ? SECONDS : 1
  return watch(states.map((s) => ({ circuit: applyRow(c, s, roles), seconds }))).map((trace) => describe(trace, roles))
}

/** The states that say most about a circuit: each new result once, and then whatever else changes it. */
function telling(c: Circuit): State[] | null {
  const states = statesOf(c)
  if (states.length <= MOST_ROWS) return states
  const seen = states.map((s) => JSON.stringify(told(c, [s])[0]))
  if (seen.includes('null')) return null
  const picked = new Set<number>()
  for (const [i, result] of seen.entries()) if (picked.size < MOST_ROWS && seen.indexOf(result) === i) picked.add(i)
  // Everything pressed at once, and then one thing after the other.
  for (const i of [states.length - 1, ...states.keys()]) if (picked.size < MOST_ROWS) picked.add(i)
  return [...picked].sort((a, b) => a - b).map((i) => states[i])
}

const isCalm = (row: Row) => [...(row.lamps ?? []), ...(row.leds ?? [])].every((l) => l === 'dark') && (row.buzzers ?? []).every((b) => b === 'silent')
  && (row.tones ?? []).every((t) => t === 'silent') && (row.motors ?? []).every((m) => m === 'still') && (row.shows ?? []).every((s) => s === '')

/** As nobody has touched it yet: switches open, in daylight, cold and level. */
const untouched = (c: Circuit): Circuit => ({
  ...c, parts: c.parts.map((p) => ({ ...p, ...(p.type === 'switch' ? { closed: false } : p.type === 'sensor' || p.type === 'solar' ? { shine: 1 } : p.type === 'thermistor' ? { heat: 0 } : p.type === 'tilt' ? { lean: 0 } : {}) })),
})

export function taskOf(circuit: Circuit): { level: Level } | { obstacle: TaskObstacle } {
  const plan = tidy(untouched(planFor(circuit)))
  const count = (...types: PartType[]) => plan.parts.filter((p) => types.includes(p.type)).length
  if (plan.parts.length <= count('battery', 'solar')) return { obstacle: 'loose' }
  if (count('battery', 'solar') === 0) return { obstacle: 'noBattery' }
  if (count(...RESULTS) === 0) return { obstacle: 'dull' }
  if (count('switch', 'button') > MOST_HANDS || count('lamp') > MOST_LAMPS) return { obstacle: 'tricky' }
  const states = telling(plan)
  const results = states && told(plan, states)
  if (!states || !results || results.includes(null)) return { obstacle: 'tricky' }
  const rows = states.map((state, i): Row => ({ ...state, ...results[i]! }))
  if (rows.every(isCalm)) return { obstacle: 'dull' }
  // The goals come from the circuit itself, so it has to meet them.
  if (!evaluate(plan, rows).passed) return { obstacle: 'tricky' }
  const stock: Level['stock'] = {}
  for (const { type } of plan.parts) stock[type] = (stock[type] ?? 0) + 1
  return {
    level: {
      id: `task-${nameOf(plan)}`, title: 'A task from a friend', task: 'Build a circuit that does this.', learned: 'Now make a task for your friend in free play.',
      start: { parts: plan.parts.filter((p) => p.type === 'battery' || p.type === 'solar' || RESULTS.includes(p.type)), wires: [] }, stock, rows, designs: [plan], hint: { kind: 'tray' },
    },
  }
}
