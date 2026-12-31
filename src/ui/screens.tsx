import { useEffect, useRef } from 'react'
import type { Circuit } from '../circuit/types'
import { chapterOf, chapters, levels } from '../levels/levels'
import { isStar, nextStar, starOf } from '../levels/stars'
import { BREAK, isPlace, LEVEL, OWN, PUZZLE, REPAIR, SHARED, STAR, TASK, TODAY } from '../routes'
import { fromCode } from '../share'
import { LevelScreen, type ScreenProps } from './LevelScreen'
import { OwnScreen } from './OwnBoard'
import { placeFor, PlayScreen } from './PlayScreen'
import { BreakScreen, PuzzleScreen } from './Puzzle'
import { StarScreen } from './Star'
import { TaskScreen } from './Task'
import { TodayScreen } from './Today'
import { Workshop } from './Workshop'

export { InfoCard } from './InfoCard'

export interface ScreensProps extends ScreenProps {
  /** What the address says behind its `#`. */
  route: string
  done: string[]
  stars: string[]
  onDone: (id: string) => void
  onStar: (id: string) => void
  /** For links that do not work. */
  onLost: () => void
}

/** Everything behind the map. It is loaded as one piece, while somebody looks at the map or as soon as a link leads here. */
export function Screens({ route, done, stars, onDone, onStar, onLost, ...looks }: ScreensProps) {
  const incoming = useRef<Circuit | null>(null)
  /** Brings a circuit to the free bench it belongs to. */
  const onPlay = (c: Circuit) => {
    incoming.current = c
    location.hash = placeFor(c)
  }
  const code = route.startsWith(SHARED) ? route.slice(SHARED.length) : null
  useEffect(() => {
    if (code === null) return
    let current = true
    void fromCode(code).then((c) => {
      if (!current) return
      if (!c) return onLost()
      incoming.current = c
      // The way back must not lead to the link again.
      location.replace(`#${placeFor(c)}`)
    })
    return () => {
      current = false
    }
  }, [code])
  useEffect(() => {
    // The free bench has picked the circuit up. Coming back later must not load it again.
    if (isPlace(route)) incoming.current = null
  }, [route])

  if (isPlace(route)) return <PlayScreen key={route} {...looks} place={route} incoming={incoming.current} onPlay={onPlay} />
  if (route === TODAY) return <TodayScreen key={route} {...looks} done={done} onPlay={onPlay} />
  if (route === REPAIR) return <Workshop {...looks} done={done} onPlay={onPlay} />
  if (route.startsWith(LEVEL)) {
    const index = levels.findIndex((l) => l.id === route.slice(LEVEL.length))
    const level = levels[index]
    const finish = (id: string, circuit: Circuit) => {
      onDone(id)
      if (isStar(id, circuit)) onStar(id)
    }
    return level && (
      <LevelScreen
        key={level.id} level={level} next={levels[index + 1]?.id ?? null} allDone={levels.every((l) => done.includes(l.id))}
        isLast={chapters[chapterOf(level)].levels.every((l) => done.includes(l.id) === (l !== level))} {...looks} onDone={finish} onPlay={onPlay}
        starred={starOf(level.id) && stars.includes(level.id)}
      />
    )
  }
  if (route.startsWith(STAR)) {
    const star = starOf(route.slice(STAR.length))
    return star && <StarScreen key={route} {...looks} star={star} next={nextStar(done, stars, star.level)?.level ?? null} onDone={onStar} onPlay={onPlay} />
  }
  if (route.startsWith(BREAK)) return <BreakScreen key={route} {...looks} id={route.slice(BREAK.length)} done={done} onPlay={onPlay} />
  if (route.startsWith(PUZZLE)) return <PuzzleScreen key={route} {...looks} code={route.slice(PUZZLE.length)} done={done} onLost={onLost} onPlay={onPlay} />
  if (route.startsWith(TASK)) return <TaskScreen key={route} {...looks} code={route.slice(TASK.length)} onLost={onLost} onPlay={onPlay} />
  const kind = (['plug', 'pcb'] as const).find((k) => route.startsWith(OWN[k]))
  return kind ? <OwnScreen key={route} {...looks} kind={kind} code={route.slice(OWN[kind].length)} onLost={onLost} onPlay={onPlay} /> : null
}
