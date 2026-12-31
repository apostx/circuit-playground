import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Circuit } from './circuit/types'
import { ui, type InfoTopic } from './texts'
import { chapterOf, chapters, levels } from './levels/levels'
import { isStar, nextStar, STAR, starOf } from './levels/stars'
import { Paints, type View } from './parts/art'
import { fromProgress, news, PROGRESS } from './progress'
import { fromCode, SHARED } from './share'
import { loadDone, loadRepairs, loadStars, loadView, loadXray, saveDone, saveIntroduced, saveRepairs, saveStar, saveView, saveXray } from './storage'
import { ArriveCard } from './ui/Devices'
import { Home } from './ui/Home'
import { InfoCard } from './ui/InfoCard'
import { LevelScreen } from './ui/LevelScreen'
import { onAnnounce } from './ui/notice'
import { OwnScreen } from './ui/OwnBoard'
import { isPlace, placeFor, PlayScreen } from './ui/PlayScreen'
import { OWN } from './ui/PlayTools'
import { BREAK, BreakScreen, PUZZLE, PuzzleScreen } from './ui/Puzzle'
import { StarScreen } from './ui/Star'
import { REPAIR, Workshop } from './ui/Workshop'

/** How long a message stays, in milliseconds. */
const NOTICE = 5000

export function App() {
  // Hash routes work on GitHub Pages without any server rules.
  const [hash, setHash] = useState(() => location.hash.slice(1))
  const [view, setView] = useState<View>(loadView)
  const [xray, setXray] = useState(loadXray)
  const [done, setDone] = useState(loadDone)
  const [stars, setStars] = useState(loadStars)
  const [info, setInfo] = useState<InfoTopic | null>(null)
  const [notice, setNotice] = useState('')
  const incoming = useRef<Circuit | null>(null)
  /** The last level on the screen. The map opens there. */
  const last = useRef<string>(undefined)

  useEffect(() => saveView(view), [view])
  useEffect(() => saveXray(xray), [xray])
  useEffect(() => {
    const onNavigate = () => {
      // One update for both: the new level may open its own card right after it appears.
      setInfo(null)
      setHash(location.hash.slice(1))
      scrollTo(0, 0)
    }
    addEventListener('hashchange', onNavigate)
    return () => removeEventListener('hashchange', onNavigate)
  }, [])

  const onStar = useCallback((id: string) => {
    saveStar(id)
    setStars((list) => (list.includes(id) ? list : [...list, id]))
  }, [])
  const onDone = useCallback((id: string, circuit?: Circuit) => {
    saveDone(id)
    setDone((list) => (list.includes(id) ? list : [...list, id]))
    if (circuit && isStar(id, circuit)) onStar(id)
  }, [])
  /** Brings a circuit to the free bench it belongs to. */
  const onPlay = (c: Circuit) => {
    incoming.current = c
    location.hash = placeFor(c)
  }

  /** A link that does not work leads to the map. */
  const onLost = () => {
    setNotice(ui.badLink)
    location.replace('#')
  }

  const code = hash.startsWith(SHARED) ? hash.slice(SHARED.length) : null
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
  /** What a link with progress brings, compared with what was here when it was opened. */
  const { arriving, fresh } = useMemo(() => {
    const arriving = hash.startsWith(PROGRESS) ? fromProgress(hash.slice(PROGRESS.length)) : undefined
    return { arriving, fresh: arriving ? news(arriving, { done, stars, repairs: loadRepairs().count }) : null }
  }, [hash])
  useEffect(() => {
    if (arriving === undefined || fresh) return
    setNotice(arriving ? ui.nothingNew : ui.badLink)
    location.replace('#')
  }, [arriving, fresh])
  const onAdd = () => {
    saveRepairs({ ...loadRepairs(), count: fresh!.repairs })
    for (const level of levels.filter((l) => fresh!.done.includes(l.id))) {
      onDone(level.id)
      // Its new part has been seen, too.
      if (level.introduces) saveIntroduced(level.introduces)
    }
    fresh!.stars.forEach(onStar)
    location.replace('#')
  }
  useEffect(() => onAnnounce(setNotice), [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), NOTICE)
    return () => clearTimeout(timer)
  }, [notice])

  const shared = { view, onView: setView, xray, onXray: setXray, onInfo: setInfo }

  const index = levels.findIndex((l) => hash === `level-${l.id}`)
  const star = hash.startsWith(STAR) ? starOf(hash.slice(STAR.length)) : undefined
  const kind = (['plug', 'pcb'] as const).find((k) => hash.startsWith(OWN[k]))
  let screen = null
  if (isPlace(hash)) {
    screen = <PlayScreen key={hash} {...shared} place={hash} incoming={incoming.current} onPlay={onPlay} />
  } else if (index >= 0) {
    screen = (
      <LevelScreen
        key={levels[index].id} level={levels[index]} next={levels[index + 1]?.id ?? null} allDone={levels.every((l) => done.includes(l.id))}
        isLast={chapters[chapterOf(levels[index])].levels.every((l) => done.includes(l.id) === (l !== levels[index]))} {...shared} onDone={onDone} onPlay={onPlay}
        starred={starOf(levels[index].id) && stars.includes(levels[index].id)}
      />
    )
  } else if (star) screen = <StarScreen key={hash} {...shared} star={star} next={nextStar(done, stars, star.level)?.level ?? null} onDone={onStar} onPlay={onPlay} />
  else if (hash === REPAIR) screen = <Workshop {...shared} done={done} onPlay={onPlay} />
  else if (hash.startsWith(BREAK) && levels.some((l) => l.id === hash.slice(BREAK.length))) screen = <BreakScreen key={hash} {...shared} id={hash.slice(BREAK.length)} done={done} onPlay={onPlay} />
  else if (hash.startsWith(PUZZLE)) screen = <PuzzleScreen key={hash} {...shared} code={hash.slice(PUZZLE.length)} done={done} onLost={onLost} onPlay={onPlay} />
  else if (kind) screen = <OwnScreen key={hash} {...shared} kind={kind} code={hash.slice(OWN[kind].length)} onLost={onLost} onPlay={onPlay} />
  else if (code === null) screen = <Home key={fresh ? 'before' : 'after'} done={done} stars={stars} from={last.current} onInfo={setInfo} />

  useEffect(() => {
    // The free bench has picked the circuit up. Coming back later must not load it again.
    if (isPlace(hash)) incoming.current = null
    if (index >= 0) last.current = levels[index].id
    if (star) last.current = star.level
  }, [hash, index, star])

  return (
    <>
      <Paints />
      {screen}
      {fresh && <ArriveCard progress={fresh} onAdd={onAdd} onClose={() => location.replace('#')} />}
      {notice && <p className="notice" role="status">{notice}</p>}
      {info && <InfoCard key={info} topic={info} view={view} onClose={() => setInfo(null)} />}
    </>
  )
}
