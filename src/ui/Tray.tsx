import { useRef, useState, type PointerEvent } from 'react'
import type { PartType, Tint } from '../circuit/types'
import { partText, ui, type InfoTopic } from '../texts'
import type { View } from '../parts/art'
import { Question } from './Icons'
import { Mini } from './Mini'

export interface TrayItem {
  type: PartType
  /** Pieces left. Leave out for an endless supply. */
  left?: number
  /** The value of the next resistor or capacitor, when a plan asks for one. */
  ohms?: number
  uf?: number
  tint?: Tint
  unmarked?: boolean
}

interface Props {
  items: TrayItem[]
  view: View
  /** What to take next: anything, or one part. */
  nudge?: boolean | PartType
  onDrop: (type: PartType, x: number, y: number) => boolean
  onAdd: (type: PartType) => void
  onInfo: (topic: InfoTopic) => void
}

interface Drag {
  type: PartType
  x0: number
  y0: number
  x: number
  y: number
  moved: boolean
}

/**
 * A touch also sends a click a moment later. By then the tray may be gone,
 * and the click would hit the toolbar that takes its place.
 */
function skipClick() {
  const stop = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }
  addEventListener('click', stop, { capture: true, once: true })
  setTimeout(() => removeEventListener('click', stop, { capture: true }), 350)
}

export function Tray({ items, view, nudge, onDrop, onAdd, onInfo }: Props) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const active = useRef<number | null>(null)

  const down = (type: PartType) => (e: PointerEvent) => {
    if (e.button !== 0 || active.current !== null) return
    active.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ type, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false })
  }
  const move = (e: PointerEvent) => {
    if (!drag || e.pointerId !== active.current) return
    const moved = drag.moved || Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8
    setDrag({ ...drag, x: e.clientX, y: e.clientY, moved })
  }
  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== active.current) return
    active.current = null
    setDrag(null)
    if (drag.moved || Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) onDrop(drag.type, e.clientX, e.clientY)
    else {
      if (e.pointerType !== 'mouse') skipClick()
      onAdd(drag.type)
    }
  }
  const cancel = () => {
    active.current = null
    setDrag(null)
  }

  return (
    <div className="tray" role="group" aria-label={ui.tray}>
      {items.map(({ type, left, ohms, uf, tint, unmarked }) => {
        const name = partText[type].name
        const empty = left !== undefined && left <= 0
        return (
          <div key={type} className={`tile${empty ? ' empty' : ''}${(nudge === true || nudge === type) && !empty ? ' nudge' : ''}`}>
            <button
              type="button" className="take" disabled={empty} aria-label={left === undefined ? name : `${name}, ${left}`}
              onPointerDown={down(type)} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
              // Pointers are handled above; a click without one comes from the keyboard.
              onClick={(e) => e.detail === 0 && onAdd(type)}
            >
              <Mini type={type} view={view} ohms={ohms} uf={uf} tint={tint} unmarked={unmarked} light={type === 'lamp' || type === 'led' || type === 'buzzer' || type === 'speaker' || type === 'diode' ? 'bright' : 'dark'} />
              <span className={name.length > 10 ? 'long' : undefined}>{name}</span>
              {left !== undefined && left > 1 && <b className="count" translate="no">{`${left}×`}</b>}
            </button>
            <button type="button" className="ask" aria-label={`${name}: ${ui.about}`} title={ui.about} onClick={() => onInfo(type)}>
              <Question />
            </button>
          </div>
        )
      })}
      {drag?.moved && (
        <div className="ghost" style={{ left: drag.x, top: drag.y }}>
          <Mini type={drag.type} view={view} rot={drag.type === 'battery' ? 90 : 0} />
        </div>
      )}
    </div>
  )
}
