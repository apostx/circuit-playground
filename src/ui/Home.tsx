import { useEffect, useRef, useState } from 'react'
import { PART_TYPES } from '../circuit/types'
import { partText, ui, useText, type InfoTopic } from '../i18n'
import { chapters, levels } from '../levels/levels'
import { Flow } from './Flow'
import { Check, Flask } from './Icons'
import { Mini, MiniWire } from './Mini'
import { LangButton } from './TopBar'

const COLS = 4

interface Spot {
  x: number
  y: number
}

function layout(width: number) {
  const cell = width / COLS
  const row = Math.max(134, Math.min(164, cell * 1.05))
  const spots: Spot[] = levels.map((_, i) => {
    const r = Math.floor(i / COLS)
    const c = i % COLS
    return { x: (r % 2 ? COLS - 1 - c : c) * cell + cell / 2, y: r * row + row * 0.46 }
  })
  return { cell, row, spots, height: row * chapters.length }
}

/** Copper track between two neighbouring lamps, with the 45° corners of a real board. */
function track(a: Spot, b: Spot, cell: number): { d: string; length: number } {
  if (a.y === b.y) return { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, length: 20 * Math.round(Math.abs(b.x - a.x) / 20) }
  const side = a.x > cell * 2 ? 1 : -1
  const out = cell * 0.41
  const c = Math.min(18, out / 2)
  const x = a.x + side * out
  return {
    d: `M${a.x} ${a.y}L${x - side * c} ${a.y}L${x} ${a.y + c}L${x} ${b.y - c}L${x - side * c} ${b.y}L${b.x} ${b.y}`,
    length: 20 * Math.round((2 * out + b.y - a.y) / 20),
  }
}

export function Home({ done, onLang, onInfo }: { done: string[]; onLang: () => void; onInfo: (topic: InfoTopic) => void }) {
  const text = useText()
  const board = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(board.current!)
    return () => observer.disconnect()
  }, [])

  const { cell, row, spots, height } = layout(width || 1000)
  const isDone = (i: number) => done.includes(levels[i].id)
  const nextUp = levels.findIndex((_, i) => !isDone(i))

  return (
    <div className="home">
      <header className="home-top">
        <h1>Circuit Playground</h1>
        <LangButton onLang={onLang} />
        <a className="primary" href="#play"><Flask />{text(ui.play)}</a>
      </header>

      <main>
        <div className="board" ref={board} style={{ height }}>
          {width > 0 && (
            <>
              <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
                {chapters.map((_, r) => (
                  <rect key={r} className="silk" x="4" y={r * row + 8} width={width - 8} height={row - 14} rx="12" />
                ))}
                {spots.slice(1).map((b, i) => {
                  const { d, length } = track(spots[i], b, cell)
                  const live = isDone(i)
                  return (
                    <g key={i} className={`track${live ? ' live' : ''}`}>
                      <path className="track-edge" d={d} />
                      <path className="track-core" d={d} />
                      {live && <Flow d={d} length={length} current={0.12} />}
                    </g>
                  )
                })}
              </svg>
              {chapters.map((c, r) => (
                <h2 key={r} style={{ top: r * row, [r % 2 ? 'right' : 'left']: 22 }}>{text(c.title)}</h2>
              ))}
              {levels.map((l, i) => (
                <a
                  key={l.id} href={`#level-${l.id}`} className={`node${isDone(i) ? ' done' : ''}${i === nextUp ? ' next' : ''}`}
                  style={{ left: spots[i].x, top: spots[i].y, width: cell - 8 }}
                  aria-label={`${i + 1}. ${text(ui.level)}: ${text(l.title)}${isDone(i) ? `, ${text(ui.done)}` : ''}`}
                >
                  <span className="pad">
                    <Mini tight type="lamp" view="picture" light={isDone(i) ? 'bright' : 'dark'} />
                    <b>{isDone(i) ? <Check /> : i + 1}</b>
                  </span>
                  <span className="node-title">{text(l.title)}</span>
                </a>
              ))}
            </>
          )}
        </div>

        <section className="catalog" aria-labelledby="parts-title">
          <h2 id="parts-title">{text(ui.parts)}</h2>
          <div className="catalog-row">
            {([...PART_TYPES, 'wire'] as InfoTopic[]).map((topic) => (
              <button key={topic} type="button" onClick={() => onInfo(topic)}>
                <span className="pair">
                  {topic === 'wire' ? <MiniWire view="picture" /> : <Mini type={topic} view="picture" light="bright" />}
                  {topic === 'wire' ? <MiniWire view="schematic" /> : <Mini type={topic} view="schematic" />}
                </span>
                <span>{text(partText[topic].name)}</span>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
