import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ui, type InfoTopic } from './texts'
import { names } from './levels/outline'
import { Paints, type View } from './parts/art'
import { fromProgress, news, PROGRESS } from './progress'
import { BREAK, isPlace, LEVEL, OWN, PUZZLE, REPAIR, SHARED, STAR, TASK, TODAY } from './routes'
import { loadDone, loadRepaired, loadStars, loadView, loadXray, saveDone, saveIntroduced, saveRepaired, saveStar, saveView, saveXray } from './storage'
import { ArriveCard } from './ui/Devices'
import { Home } from './ui/Home'
import { announce, onAnnounce } from './ui/notice'

/** How long a message stays, in milliseconds. */
const NOTICE = 5000

type Loaded = typeof import('./ui/screens')
let loading: Promise<Loaded> | null = null
/** All screens but the map. If they cannot be loaded, another try may work. */
const load = () => (loading ??= import('./ui/screens').catch((error: unknown) => {
  loading = null
  throw error
}))

const isName = (id: string) => names.some((l) => l.id === id)
/** Whether a route leads away from the map. */
const isScreen = (route: string) =>
  isPlace(route) || route === REPAIR || route === TODAY || [SHARED, PUZZLE, TASK, OWN.pcb, OWN.plug].some((start) => route.startsWith(start))
  || [LEVEL, BREAK].some((start) => route.startsWith(start) && isName(route.slice(start.length)))
  || (route.startsWith(STAR) && names.some((l) => l.star && l.id === route.slice(STAR.length)))

/** What is loaded so far. On the map that happens when there is nothing else to do. */
function useScreens(needed: boolean): Loaded | null {
  const [screens, setScreens] = useState<Loaded | null>(null)
  useEffect(() => {
    if (screens) return
    const get = () => void load().then(setScreens, () => {
      if (!needed) return
      announce(ui.noNetwork)
      location.replace('#')
    })
    if (needed) return get()
    // Safari does not tell when there is nothing else to do.
    const calm = setTimeout(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback(get, { timeout: 3000 }) : get()), 600)
    return () => clearTimeout(calm)
  }, [needed, screens])
  return screens
}

export function App() {
  // Hash routes work on GitHub Pages without any server rules.
  const [hash, setHash] = useState(() => location.hash.slice(1))
  const [view, setView] = useState<View>(loadView)
  const [xray, setXray] = useState(loadXray)
  const [done, setDone] = useState(loadDone)
  const [stars, setStars] = useState(loadStars)
  const [info, setInfo] = useState<InfoTopic | null>(null)
  const [notice, setNotice] = useState('')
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
  const onDone = useCallback((id: string) => {
    saveDone(id)
    setDone((list) => (list.includes(id) ? list : [...list, id]))
  }, [])

  /** A link that does not work leads to the map. */
  const onLost = () => {
    setNotice(ui.badLink)
    location.replace('#')
  }

  /** What a link with progress brings, compared with what was here when it was opened. */
  const { arriving, fresh } = useMemo(() => {
    const arriving = hash.startsWith(PROGRESS) ? fromProgress(hash.slice(PROGRESS.length)) : undefined
    return { arriving, fresh: arriving ? news(arriving, { done, stars, repairs: loadRepaired() }) : null }
  }, [hash])
  useEffect(() => {
    if (arriving === undefined || fresh) return
    setNotice(arriving ? ui.nothingNew : ui.badLink)
    location.replace('#')
  }, [arriving, fresh])
  const onAdd = () => {
    saveRepaired(fresh!.repairs)
    for (const level of names.filter((l) => fresh!.done.includes(l.id))) {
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

  const away = isScreen(hash)
  const screens = useScreens(away || info !== null)
  useEffect(() => {
    const [start] = [LEVEL, STAR].filter((s) => away && hash.startsWith(s))
    if (start) last.current = hash.slice(start.length)
  }, [hash, away])

  return (
    <>
      <Paints />
      {!away ? <Home key={fresh ? 'before' : 'after'} done={done} stars={stars} from={last.current} onInfo={setInfo} />
        : screens ? <screens.Screens route={hash} view={view} onView={setView} xray={xray} onXray={setXray} onInfo={setInfo} done={done} stars={stars} onDone={onDone} onStar={onStar} onLost={onLost} />
        : <main className="screen" aria-busy="true" />}
      {fresh && <ArriveCard progress={fresh} onAdd={onAdd} onClose={() => location.replace('#')} />}
      {notice && <p className="notice" role="status">{notice}</p>}
      {info && screens && <screens.InfoCard key={info} topic={info} view={view} onClose={() => setInfo(null)} />}
    </>
  )
}
