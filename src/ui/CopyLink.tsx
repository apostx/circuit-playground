import { useEffect, useState } from 'react'
import { ui } from '../texts'
import { Check, Link } from './Icons'

/** Copies a link. Where a browser does not let the page do that, the link shows up to be copied by hand. */
export function CopyLink({ link, className }: { link: string; className?: string }) {
  const [copied, setCopied] = useState<boolean | null>(null)
  useEffect(() => setCopied(null), [link])
  const copy = () => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))
  return (
    <>
      {copied === false
        ? <input readOnly value={link} aria-label={ui.copyLink} ref={(field) => field?.select()} />
        : <button type="button" className={className} disabled={!link} onClick={() => void copy()}>{copied ? <Check /> : <Link />}<span>{copied ? ui.copied : ui.copyLink}</span></button>}
      <p className="unseen" role="status">{copied ? ui.copied : ''}</p>
    </>
  )
}
