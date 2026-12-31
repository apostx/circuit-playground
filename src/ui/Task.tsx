import { useEffect, useState } from 'react'
import type { Circuit } from '../circuit/types'
import { openOwn } from '../circuits'
import { naturalRoles } from '../levels/evaluate'
import { tintsOf, type Level } from '../levels/levels'
import { taskOf } from '../levels/task'
import { TASK } from '../routes'
import { fromCode, toCode } from '../share'
import { ui } from '../texts'
import { GoalRows } from './GoalCard'
import { LevelScreen, type ScreenProps } from './LevelScreen'
import { SendCard } from './Puzzle'

/** What the friend will see, and the link to it. */
export function TaskCard({ circuit, level, onClose }: { circuit: Circuit; level: Level; onClose: () => void }) {
  const [link, setLink] = useState('')
  useEffect(() => {
    let current = true
    void toCode(circuit).then((code) => current && setLink(`${location.origin}${location.pathname}#${TASK}${code}`))
    return () => {
      current = false
    }
  }, [circuit])
  return (
    <SendCard link={link} title={ui.yourTask} text={ui.friendBuilds} onClose={onClose}>
      <GoalRows rows={level.rows} tints={tintsOf(level)} roles={naturalRoles(level.designs![0])} view="picture" numbers={{}} marks={[]} active={null} safe={null} />
    </SendCard>
  )
}

/** Somebody else's circuit, of which only the goals are known. */
export function TaskScreen({ code, onLost, onPlay, ...looks }: ScreenProps & { code: string; onLost: () => void; onPlay: (c: Circuit) => void }) {
  const [level, setLevel] = useState<Level | null>(null)
  useEffect(() => {
    let current = true
    void fromCode(code).then((c) => {
      if (!current) return
      const found = c && taskOf(c)
      if (!found || !('level' in found)) return onLost()
      openOwn(found.level.id, found.level.start)
      setLevel(found.level)
    })
    return () => {
      current = false
    }
  }, [code])
  return level && <LevelScreen {...looks} level={level} friend next={null} allDone={false} isLast={false} onDone={() => {}} onPlay={onPlay} />
}
