import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PART_TYPES } from '../circuit/types'
import { partText, ui, type InfoTopic } from '../texts'
import { names, outline } from '../levels/outline'
import { LEVEL, REPAIR, STAR } from '../routes'
import { isNew, loadRepaired } from '../storage'
import { chapterColor } from '../theme'
import { CertificateButton } from './Certificate'
import { Devices } from './Devices'
import { Flow } from './Flow'
import { Check, Flask, Play, Star, Wrench } from './Icons'
import { Jumps } from './Jumps'
import { Medal } from './Medal'
import { Mini, MiniTopic } from './Mini'
import { ThemePicker } from './ThemePicker'
import { TodayCard } from './TodayCard'

const COLS = 4
/** Room for the rounded ends of the rows. */
const EDGE = 10
/** How far the track swings out beyond the last lamp of a row, as a part of a cell. */
const SWING = 0.41

interface Spot {
  x: number
  y: number
}

function layout(width: number) {
  const cell = (width - 2 * EDGE) / COLS
  const row = Math.max(152, Math.min(182, cell * 1.05))
  const spots: Spot[] = names.map((_, i) => {
    const r = Math.floor(i / COLS)
    const c = i % COLS
    return { x: EDGE + (r % 2 ? COLS - 1 - c : c) * cell + cell / 2, y: r * row + row * 0.53 }
  })
  return { cell, row, spots, height: row * outline.length }
}

/** Copper track between two neighbouring lamps, with the 45° corners of a real board. */
function track(a: Spot, b: Spot, cell: number): { d: string; length: number } {
  if (a.y === b.y) return { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, length: 20 * Math.round(Math.abs(b.x - a.x) / 20) }
  const side = a.x > cell * 2 ? 1 : -1
  const out = cell * SWING
  const c = Math.min(18, out / 2)
  const x = a.x + side * out
  return {
    d: `M${a.x} ${a.y}L${x - side * c} ${a.y}L${x} ${a.y + c}L${x} ${b.y - c}L${x - side * c} ${b.y}L${b.x} ${b.y}`,
    length: 20 * Math.round((2 * out + b.y - a.y) / 20),
  }
}

interface Props {
  done: string[]
  stars: string[]
  /** The level somebody comes back from. */
  from?: string
  onInfo: (topic: InfoTopic) => void
}

export function Home({ done, stars, from, onInfo }: Props) {
  const board = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [repaired] = useState(loadRepaired)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(board.current!)
    return () => observer.disconnect()
  }, [])

  const { cell, row, spots, height } = layout(width || 1000)
  const isDone = (i: number) => done.includes(names[i].id)
  const nextUp = names.findIndex((_, i) => !isDone(i))
  const won = outline.map((c) => c.levels.every((l) => done.includes(l.id)))

  const back = names.findIndex((l) => l.id === from)
  const [goal] = useState(back < 0 ? nextUp : back)
  const drawn = width > 0
  // Opens where somebody left off, in the middle of the window.
  useLayoutEffect(() => {
    if (drawn && goal >= 0) scrollTo(0, board.current!.getBoundingClientRect().top + scrollY + spots[goal].y - innerHeight / 2)
  }, [drawn])

  return (
    <div className="home">
      <header className="home-top">
        <h1 translate="no">Circuit Playground</h1>
        <CertificateButton done={done} stars={stars} repairs={repaired} />
        <Devices progress={{ done, repairs: repaired, stars }} />
        <ThemePicker />
        <nav>
          {isNew(done) && nextUp >= 0 ? (
            <>
              <a className="primary second" href="#play"><Flask /><span>{ui.play}</span></a>
              <a className="primary" href={`#${LEVEL}${names[nextUp].id}`}><Play /><span>{done.length === 0 ? ui.begin : ui.goOn}</span></a>
            </>
          ) : (
            <>
              <a className="primary second" href={`#${REPAIR}`}><Wrench /><span>{ui.workshop}</span>{repaired > 0 && <b translate="no">{repaired}</b>}</a>
              <a className="primary" href="#play"><Flask /><span>{ui.play}</span></a>
            </>
          )}
        </nav>
      </header>
      <Jumps won={won} map={board} row={row} />

      <main>
        {!isNew(done) && <TodayCard />}
        <div className="board" ref={board} style={{ height }}>
          {width > 0 && (
            <>
              <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
                {outline.map((_, r) => (
                  <rect key={r} className="map-row" style={chapterColor(r)} x="4" y={r * row + 8} width={Math.max(0, width - 8)} height={row - 12} rx="24" />
                ))}
                {spots.slice(1).map((b, i) => {
                  const { d, length } = track(spots[i], b, cell)
                  const live = isDone(i)
                  return (
                    <g key={i} className={`track${live ? ' live' : ''}`}>
                      <path className="track-line" d={d} />
                      {live && <Flow d={d} length={length} current={0.12} />}
                    </g>
                  )
                })}
              </svg>
              {outline.map((c, r) => (
                <div key={r} className="chapter" style={{ ...chapterColor(r), top: r * row + 10, [r % 2 ? 'right' : 'left']: EDGE + cell * (0.5 - SWING) + 6 }}>
                  <Medal chapter={r} won={won[r]} />
                  <h2>{c.title}</h2>
                </div>
              ))}
              {names.map((l, i) => (
                <a
                  key={l.id} href={`#${LEVEL}${l.id}`} className={`node${isDone(i) ? ' done' : ''}${i === nextUp ? ' next' : ''}`}
                  style={{ left: spots[i].x, top: spots[i].y, width: cell * 0.8, ...chapterColor(Math.floor(i / COLS)) }}
                  aria-label={`${i + 1}. ${ui.level}: ${l.title}${isDone(i) ? `, ${ui.done}` : ''}`}
                >
                  <span className="pad">
                    <Mini tight type="lamp" view="picture" light={isDone(i) ? 'bright' : 'dark'} />
                    <b translate="no">{isDone(i) ? <Check /> : i + 1}</b>
                  </span>
                  <span className="node-title">{l.title}</span>
                </a>
              ))}
              {names.map((l, i) => isDone(i) && l.star && (
                <a
                  key={l.id} href={`#${STAR}${l.id}`} className={`map-star${stars.includes(l.id) ? ' won' : ''}`} style={{ left: spots[i].x, top: spots[i].y }}
                  aria-label={`${l.title}: ${stars.includes(l.id) ? ui.starWon : ui.star}`} title={stars.includes(l.id) ? undefined : ui.star}
                ><Star /></a>
              ))}
            </>
          )}
        </div>

        <section className="catalog" aria-labelledby="parts-title">
          <h2 id="parts-title">{ui.parts}</h2>
          <div className="catalog-row">
            {([...PART_TYPES, 'wire', 'volts', 'board', 'pcb'] as InfoTopic[]).map((topic) => (
              <button key={topic} type="button" onClick={() => onInfo(topic)}>
                <span className="pair">
                  <MiniTopic topic={topic} view="picture" />
                  <MiniTopic topic={topic} view="schematic" />
                </span>
                <span>{partText[topic].name}</span>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
