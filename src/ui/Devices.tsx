import { useMemo, useState } from 'react'
import { encode } from 'uqr'
import { useInstall } from '../install'
import { PROGRESS, toProgress, type Progress } from '../progress'
import { ui } from '../texts'
import { CopyLink } from './CopyLink'
import { Dialog } from './Dialog'
import { Devices as Icon, Install, Plus } from './Icons'
import { Medal } from './Medal'

/** The light margin that scanners need. */
const MARGIN = 3

function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { data } = encode(text, { ecc: 'M', border: MARGIN })
    // Runs of dark squares, so that no thin gaps show between them.
    const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark && !row[x - 1] ? `M${x} ${y}h${row.slice(x).findIndex((d) => !d)}v1H${x}z` : []))).join('')
    return { size: data.length, path }
  }, [text])
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={ui.qr}><rect width={size} height={size} rx="2" fill="#fff" /><path d={path} fill="#1a1633" /></svg>
}

export function DevicesCard({ progress, install, onClose }: { progress: Progress; install: (() => void) | null; onClose: () => void }) {
  const link = `${location.origin}${location.pathname}#${PROGRESS}${toProgress(progress)}`
  return (
    <Dialog className="devices" title={ui.devices} onClose={onClose}>
      {progress.done.length > 0 && (
        <>
          <QrCode text={link} />
          <p>{ui.scan}</p>
          <CopyLink className="wide" link={link} />
        </>
      )}
      {install && <button type="button" className="wide" onClick={install}><Install /><span>{ui.install}</span></button>}
    </Dialog>
  )
}

/** Takes the solved levels to another device, and installs the page on this one. */
export function Devices({ progress }: { progress: Progress }) {
  const [open, setOpen] = useState(false)
  const install = useInstall()
  if (progress.done.length === 0 && !install && !open) return null
  return (
    <>
      <button type="button" className="round" aria-label={ui.devices} title={ui.devices} onClick={() => setOpen(true)}><Icon /></button>
      {open && <DevicesCard progress={progress} install={install} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Somebody opened a link with progress. It may be from somebody else, so nothing happens without a press. */
export function ArriveCard({ progress, onAdd, onClose }: { progress: Progress; onAdd: () => void; onClose: () => void }) {
  return (
    <Dialog className="devices" title={ui.arrived} onClose={onClose}>
      <Medal chapter={0} sign={String(progress.done.length || progress.repairs)} />
      <p>{progress.done.length > 0 ? ui.solvedThere : ui.repairedThere}</p>
      <button type="button" className="primary" onClick={onAdd}><Plus /><span>{ui.addHere}</span></button>
    </Dialog>
  )
}
