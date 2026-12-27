import { useMemo } from 'react'
import { encode } from 'uqr'
import { ui } from '../texts'

/** The light margin that scanners need. */
const MARGIN = 3

/** A link that a camera can read. */
export function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { data } = encode(text, { ecc: 'M', border: MARGIN })
    // Runs of dark squares, so that no thin gaps show between them.
    const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark && !row[x - 1] ? `M${x} ${y}h${row.slice(x).findIndex((d) => !d)}v1H${x}z` : []))).join('')
    return { size: data.length, path }
  }, [text])
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={ui.qr}><rect width={size} height={size} rx="2" fill="#fff" /><path d={path} fill="#1a1633" /></svg>
}
