import { useMemo, useRef } from 'react'
import { inNetColors, netsOf } from '../circuit/pcb'
import type { Sim } from '../circuit/simulate'
import { key, type Circuit } from '../circuit/types'
import { ui } from '../texts'
import { CircuitLayers, useRoutes } from './CircuitView'
import { Close, Zoom } from './Icons'
import { circuitBox } from './stage'

const STILL: Sim = { status: 'open', parts: {}, wires: {} }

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
  const routes = useRoutes(plan)
  const box = useMemo(() => circuitBox(plan.parts, routes, 12)!, [plan, routes])
  return (
    <svg className={colored ? 'nets' : undefined} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden="true">
      <CircuitLayers circuit={plan} sim={STILL} routes={routes} view="schematic" lit={lit} />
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
