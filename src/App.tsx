import { useCallback, useEffect, useRef, useState } from 'react'
import type { Circuit } from './circuit/types'
import type { InfoTopic } from './texts'
import { levels } from './levels/levels'
import { Paints, type View } from './parts/art'
import { loadDone, loadView, loadXray, saveDone, saveView, saveXray } from './storage'
import { Home } from './ui/Home'
import { InfoCard } from './ui/InfoCard'
import { LevelScreen } from './ui/LevelScreen'
import { PlayScreen } from './ui/PlayScreen'

/** Free play on the table and on the breadboard. */
const PLAY = ['play', 'play-board']

export function App() {
  // Hash routes work on GitHub Pages without any server rules.
  const [hash, setHash] = useState(() => location.hash.slice(1))
  const [view, setView] = useState<View>(loadView)
  const [xray, setXray] = useState(loadXray)
  const [done, setDone] = useState(loadDone)
  const [info, setInfo] = useState<InfoTopic | null>(null)
  const incoming = useRef<Circuit | null>(null)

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

  const onDone = useCallback((id: string) => {
    saveDone(id)
    setDone((list) => (list.includes(id) ? list : [...list, id]))
  }, [])
  const shared = { view, onView: setView, xray, onXray: setXray, onInfo: setInfo }

  const index = levels.findIndex((l) => hash === `level-${l.id}`)
  let screen
  if (PLAY.includes(hash)) {
    screen = <PlayScreen key={hash} {...shared} board={hash === PLAY[1]} incoming={incoming.current} />
  } else if (index >= 0) {
    screen = (
      <LevelScreen
        key={levels[index].id} level={levels[index]} next={levels[index + 1]?.id ?? null} allDone={levels.every((l) => done.includes(l.id))} {...shared} onDone={onDone}
        onPlay={(c) => {
          incoming.current = c
          location.hash = PLAY[c.board ? 1 : 0]
        }}
      />
    )
  } else screen = <Home done={done} onInfo={setInfo} />

  useEffect(() => {
    // The free bench has picked the circuit up. Coming back later must not load it again.
    if (PLAY.includes(hash)) incoming.current = null
  }, [hash])

  return (
    <>
      <Paints />
      {screen}
      {info && <InfoCard key={info} topic={info} view={view} onClose={() => setInfo(null)} />}
    </>
  )
}
