import { useMemo, useRef } from 'react'
import type { Sim } from '../circuit/simulate'
import type { Circuit } from '../circuit/types'
import { ui, useText } from '../i18n'
import { CircuitLayers, useRoutes } from './CircuitView'
import { Close, Zoom } from './Icons'
import { circuitBox } from './stage'

const STILL: Sim = { status: 'open', parts: {}, wires: {} }

function Sheet({ plan }: { plan: Circuit }) {
  const routes = useRoutes(plan)
  const box = useMemo(() => circuitBox(plan.parts, routes, 12)!, [plan, routes])
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden="true">
      <CircuitLayers circuit={plan} sim={STILL} routes={routes} view="schematic" />
    </svg>
  )
}

/** The schematic to build from, small next to the goal and large on demand. */
export function PlanCard({ plan, tall }: { plan: Circuit; tall: boolean }) {
  const text = useText()
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => dialog.current!.close()
  return (
    <>
      <button type="button" className={tall ? 'plan tall' : 'plan'} aria-label={text(ui.plan)} title={text(ui.plan)} onClick={() => dialog.current!.showModal()}>
        <Sheet plan={plan} />
        <Zoom />
      </button>
      <dialog ref={dialog} className="info plan-large" aria-label={text(ui.plan)} onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="info-body">
          <header>
            <h2>{text(ui.plan)}</h2>
            <button type="button" className="round" aria-label={text(ui.close)} onClick={close}><Close /></button>
          </header>
          <Sheet plan={plan} />
        </div>
      </dialog>
    </>
  )
}
