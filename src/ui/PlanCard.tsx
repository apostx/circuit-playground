import { useMemo, useRef } from 'react'
import { inNetColors, netsOf } from '../circuit/pcb'
import { simulate, type Sim } from '../circuit/simulate'
import { key, type Circuit } from '../circuit/types'
import { ui } from '../texts'
import { CircuitLayers, useRoutes } from './CircuitView'
import { Close, Zoom } from './Icons'
import { circuitBox, union } from './stage'

/** Nothing moves or lights up on paper. Only the multimeters show what they will read. */
function still(plan: Circuit): Sim {
  const meters = plan.parts.filter((p) => p.type === 'meter')
  const { parts } = meters.length > 0 ? simulate(plan) : { parts: {} as Sim['parts'] }
  return { status: 'open', parts: Object.fromEntries(meters.map((p) => [p.id, { ...parts[p.id], current: p.mode === 'A' ? parts[p.id].current : 0 }])), wires: {} }
}

interface Props {
  plan: Circuit
  /** For circuit boards: draw every connection in the colour that it has on the board. */
  colored?: boolean
  /** Number of a connection to point out. */
  net?: number | null
}

function Sheet({ plan: given, colored, net }: Props) {
  const plan = useMemo(() => (colored ? inNetColors(given, given) : given), [given, colored])
  const lit = useMemo(() => {
    const nets = netsOf(given)
    return given.wires.filter((w) => nets.get(key(w.a)) === net).map((w) => w.id)
  }, [given, net])
  const sim = useMemo(() => still(given), [given])
  const routes = useRoutes(plan)
  const box = useMemo(() => {
    // The number of an upright multimeter stands next to it.
    const numbers = plan.parts.filter((p) => p.type === 'meter' && p.rot % 180 !== 0).map((p) => ({ x: p.x, y: p.y - 12, width: 116, height: 24 }))
    return [circuitBox(plan.parts, routes, 12)!, ...numbers].reduce(union)
  }, [plan, routes])
  return (
    <svg className={colored ? 'nets' : undefined} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden="true">
      <CircuitLayers circuit={plan} sim={sim} routes={routes} view="schematic" lit={lit} />
    </svg>
  )
}

/** The schematic to build from, small next to the goal and large on demand. */
export function PlanCard({ tall, ...sheet }: Props & { tall: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => dialog.current!.close()
  return (
    <>
      <button type="button" className={tall ? 'plan tall' : 'plan'} aria-label={ui.plan} title={ui.plan} onClick={() => dialog.current!.showModal()}>
        <Sheet {...sheet} />
        <Zoom />
      </button>
      <dialog ref={dialog} className="info plan-large" aria-label={ui.plan} onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="info-body">
          <header>
            <h2>{ui.plan}</h2>
            <button type="button" className="round" aria-label={ui.close} onClick={close}><Close /></button>
          </header>
          <Sheet {...sheet} />
        </div>
      </dialog>
    </>
  )
}
