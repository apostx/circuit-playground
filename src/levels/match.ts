import { schematicOf } from '../circuit/board'
import { shapeOf } from '../circuit/geometry'
import { netsOf } from '../circuit/pcb'
import { facingOf } from '../circuit/tilt'
import { isPolar, type Circuit, type Part } from '../circuit/types'

/** What makes one part as good as another one. How a switch or a knob stands does not matter, but a tilt switch has to lie the same way. */
const kindOf = (c: Circuit, part: Part) => [part.type, part.ohms, part.uf, part.tint, !!part.fault, part.type === 'tilt' && facingOf(c, part)].join()

/** The ways a part can be read without changing the circuit: most parts with two legs work either way round. */
function readings({ type }: Part): number[][] {
  const pins = shapeOf(type).pins.map((_, i) => i)
  return pins.length === 2 && !isPolar(type) ? [pins, [1, 0]] : type === 'relay' ? [pins, [1, 0, 2, 3, 4]] : [pins]
}

/** The connection of every leg. A leg that touches nothing has none. */
function legsOf(c: Circuit) {
  const nets = netsOf(c.board || c.pcb ? schematicOf(c) : c)
  return new Map(c.parts.map((p) => [p, shapeOf(p.type).pins.map((_, pin) => nets.get(`${p.id}.${pin}`) ?? null)]))
}

/**
 * Whether two circuits have the same parts with the same connections. Equal parts may change places, so this looks for
 * a partner for every part, and for every connection. What is connected to a part that has one comes next, because there is little choice.
 */
export function sameCircuit(a: Circuit, b: Circuit): boolean {
  const [here, there] = [legsOf(a), legsOf(b)]
  const kinds = (c: Circuit) => c.parts.map((p) => kindOf(c, p)).sort().join(' ')
  if (kinds(a) !== kinds(b)) return false
  const count = (legs: typeof here) => new Set([...legs.values()].flat().filter((net) => net !== null)).size
  if (count(here) !== count(there)) return false

  const to = new Map<number, number>()
  const back = new Map<number, number>()
  const free = new Set(b.parts)
  const match = (left: Part[]): boolean => {
    if (left.length === 0) return true
    const known = (p: Part) => here.get(p)!.filter((net) => net !== null && to.has(net)).length / here.get(p)!.length
    const part = left.reduce((best, p) => (known(p) > known(best) ? p : best))
    const rest = left.filter((p) => p !== part)
    const legs = here.get(part)!
    for (const partner of [...free]) {
      if (kindOf(b, partner) !== kindOf(a, part)) continue
      for (const reading of readings(part)) {
        const others = reading.map((pin) => there.get(partner)![pin])
        const added: number[] = []
        const fits = legs.every((net, i) => {
          const other = others[i]
          if (net === null || other === null) return net === other
          if (to.has(net) || back.has(other)) return to.get(net) === other && back.get(other) === net
          to.set(net, other)
          back.set(other, net)
          added.push(net)
          return true
        })
        if (fits) {
          free.delete(partner)
          if (match(rest)) return true
          free.add(partner)
        }
        for (const net of added) {
          back.delete(to.get(net)!)
          to.delete(net)
        }
      }
    }
    return false
  }
  return match(a.parts)
}
