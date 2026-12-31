import { useEffect, useMemo, useState } from 'react'
import type { Circuit } from '../circuit/types'
import { ownLevel, type Kind } from '../levels/maker'
import { fromCode } from '../share'
import { openOwn } from '../circuits'
import { ui } from '../texts'
import { Flask } from './Icons'
import { LevelScreen, type ScreenProps } from './LevelScreen'
import { placeFor } from './PlayScreen'

interface Props extends ScreenProps {
  code: string
  kind: Kind
  onLost: () => void
  onPlay: (c: Circuit) => void
}

/** Somebody's own circuit, to be built once more on a board. */
export function OwnScreen({ code, kind, onLost, ...rest }: Props) {
  const [circuit, setCircuit] = useState<Circuit | null>(null)
  const level = useMemo(() => circuit && ownLevel(circuit, kind), [circuit, kind])
  useEffect(() => {
    let current = true
    void fromCode(code).then((c) => {
      if (!current) return
      const found = c && ownLevel(c, kind)
      if (!found) return onLost()
      openOwn(found.id, found.start)
      setCircuit(c)
    })
    return () => {
      current = false
    }
  }, [code, kind])
  if (!circuit || !level) return null
  const back = <a className="round" href={`#${placeFor(circuit)}`} aria-label={ui.play} title={ui.play}><Flask /></a>
  return <LevelScreen {...rest} level={level} own next={null} allDone={false} isLast={false} onDone={() => {}} last={back} />
}
