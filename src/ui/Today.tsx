import { useMemo, useState } from 'react'
import type { Circuit } from '../circuit/types'
import { openBench } from '../circuits'
import { loadDays, rowOf, saveDay, today } from '../days'
import { dailyJob } from '../levels/daily'
import { levelOf } from '../levels/workshop'
import { TODAY } from '../routes'
import { loadDaily, saveDaily } from '../circuits'
import { ui } from '../texts'
import { LevelScreen, type ScreenProps } from './LevelScreen'

/** The circuit of the day. It stays the same until midnight, even when more levels get solved. */
export function TodayScreen({ done, onPlay, ...looks }: ScreenProps & { done: string[]; onPlay: (c: Circuit) => void }) {
  const [day] = useState(today)
  const [{ job, before }] = useState(() => {
    const kept = loadDaily()
    const job = kept?.day === day ? kept.job : dailyJob(day, done)
    if (kept?.day !== day) saveDaily({ day, job })
    openBench(TODAY, String(day), job.start)
    return { job, before: loadDays() }
  })
  const { origin, level } = useMemo(() => levelOf(job, TODAY, ui.todayTask), [job])
  const onNext = () => {
    location.hash = ''
  }
  return (
    <LevelScreen
      {...looks} level={level} next={null} allDone={false} isLast={false} onDone={() => saveDay(day)} onPlay={onPlay}
      repair={{ origin, count: rowOf([...before, day], day), onNext, next: ui.map }}
    />
  )
}
