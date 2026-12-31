import { useState, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Printer } from './Icons'

/** A button that prints a sheet of its own instead of the page. The sheet is only made when somebody wants it. */
export function Printing({ sheet, className, children }: { sheet: () => ReactNode; className?: string; children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const press = () => {
    flushSync(() => setReady(true))
    window.print()
  }
  return (
    <>
      <button type="button" className={className} onClick={press}><Printer />{children}</button>
      {ready && createPortal(sheet(), document.body)}
    </>
  )
}
