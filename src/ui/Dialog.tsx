import { useEffect, useId, useRef, type ReactNode } from 'react'
import { ui } from '../texts'
import { Close } from './Icons'

interface Props {
  title: string
  className?: string
  children: ReactNode
  onClose: () => void
}

/** A card above the page. Escape, the cross and a press next to it close it. */
export function Dialog({ title, className = '', children, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => dialog.current!.showModal(), [])
  const close = () => dialog.current!.close()
  return (
    <dialog ref={dialog} className={`info ${className}`} aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="info-body">
        <header>
          <h2 id={id}>{title}</h2>
          <button type="button" className="round" aria-label={ui.close} onClick={close}><Close /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
