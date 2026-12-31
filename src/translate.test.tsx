import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Engine } from './circuit/engine'
import { PART_TYPES } from './circuit/types'
import { chapters, levels, part, type Level } from './levels/levels'
import { taskOf } from './levels/task'
import { evaluate, naturalRoles } from './levels/evaluate'
import { examples } from './levels/examples'
import { ownLevel } from './levels/maker'
import { stars } from './levels/stars'
import { cautionText, meterText, obstacleText, partText, printText, realText, reasonText, statusText, stepText, taskText, ui, type InfoTopic } from './texts'
import { HistoryButtons, StatusChip } from './ui/Extras'
import { GoalRows } from './ui/GoalCard'
import { ArriveCard, DevicesCard } from './ui/Devices'
import { Home } from './ui/Home'
import { InfoCard } from './ui/InfoCard'
import { LevelScreen } from './ui/LevelScreen'
import { PlayScreen } from './ui/PlayScreen'
import { RealParts } from './ui/RealParts'
import { ShareList } from './ui/PlayTools'
import { PrintSheet } from './ui/PrintSheet'
import { BreakScreen, Chooser, SendCard } from './ui/Puzzle'
import { Gallery, Shelf } from './ui/Shelf'
import { CertificateCard } from './ui/Certificate'
import { StarScreen } from './ui/Star'
import { TaskCard } from './ui/Task'
import { TimeBar } from './ui/TimeBar'
import { WinCard } from './ui/WinCard'
import { Workshop } from './ui/Workshop'

const nothing = () => {}
const looks = { view: 'picture' as const, onView: nothing, xray: true, onXray: nothing, onInfo: nothing }

/**
 * A browser's translator wraps every piece of text in elements of its own. React can still update or remove
 * a text after that, but only when the text is the single child of its element. This finds all other texts.
 */
function mixedTexts(node: ReactNode): string[] {
  const html = renderToString(node)
  const pieces = html.match(/<[^>]*>|[^<]+/g) ?? []
  const wrong: string[] = []
  let quiet = 0
  pieces.forEach((piece, i) => {
    // Drawings and numbers are marked, so a translator leaves them alone.
    if (piece.startsWith('<')) {
      if (quiet > 0) quiet += piece.startsWith('</') ? -1 : /\/>$|^<!/.test(piece) ? 0 : 1
      else if (/translate="no"|notranslate/.test(piece) && !piece.endsWith('/>')) quiet = 1
      return
    }
    if (quiet > 0 || !/\p{L}/u.test(piece)) return
    const alone = /^<[^/!]/.test(pieces[i - 1]) && pieces[i + 1].startsWith('</')
    if (!alone) wrong.push(piece)
  })
  return wrong
}

describe('browser translation', () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: nothing })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('location', new URL('https://circuits.test/'))

  it('notices text that shares its element', () => {
    expect(mixedTexts(<p>one {'two'}</p>)).not.toEqual([])
    expect(mixedTexts(<p><b>one</b> two</p>)).toEqual([' two'])
    expect(mixedTexts(<p><b>one</b><span>two</span></p>)).toEqual([])
    expect(mixedTexts(<p><b translate="no">one <i>two</i></b><span>three</span></p>)).toEqual([])
  })

  const expectAlone = (screens: ReactNode[]) => {
    for (const screen of screens) expect(mixedTexts(screen)).toEqual([])
  }

  it('finds every text alone in its element', () => {
    const engine = new Engine(levels.find((l) => l.id === 'blinker')!.start)
    const curve = new Engine(examples.find((e) => e.title === 'Zigzag curve')!.circuit)
    curve.run(1)
    const own = ownLevel(examples[0].circuit, 'pcb')!
    const plug = ownLevel(examples[0].circuit, 'plug')!
    const task = taskOf(examples[0].circuit) as { level: Level }
    expectAlone([
      <Home done={['first-light', 'main-switch', 'rails']} stars={['rails']} onInfo={nothing} />,
      ...(['play', 'play-board', 'play-pcb'] as const).map((place) => <PlayScreen {...looks} place={place} incoming={null} onPlay={nothing} />),
      <WinCard heading={ui.allDone} learned="It works." next="switch" onPlay={nothing} onClose={nothing} />,
      <HistoryButtons canUndo canRedo onUndo={nothing} onRedo={nothing} onReset={nothing} />,
      <TimeBar engine={curve} circuit={examples.find((e) => e.title === 'Zigzag curve')!.circuit} pace="normal" onPace={nothing} />,
      <TimeBar engine={engine} circuit={levels[0].start} pace="normal" onPace={nothing} badges={{ l1: 1 }} />,
      ...(Object.keys(statusText) as (keyof typeof statusText)[]).map((status) => <StatusChip status={status} rate={2} />),
      ...(Object.keys(partText) as InfoTopic[]).map((topic) => <InfoCard topic={topic} view="picture" onClose={nothing} />),
      <Workshop {...looks} done={[]} onPlay={nothing} />,
      ...[true, false].map((won) => <WinCard learned="It works." next="switch" star={{ won, open: '#star-rails' }} onPlay={nothing} onClose={nothing} />),
      <WinCard heading={ui.repaired} learned="It works." next={null} repair={{ chapter: 0, count: 3, onNext: nothing }} onPlay={nothing} onClose={nothing} />,
      <Gallery onOpen={nothing} />,
      <Shelf circuit={examples[0].circuit} onOpen={nothing} />,
      <Chooser done={['switch']} onClose={nothing} />,
      <BreakScreen {...looks} id="switch" done={[]} onPlay={nothing} />,
      <SendCard link="https://circuits.test/#puzzle-0.abc" onClose={nothing} />,
      <DevicesCard progress={{ done: ['switch'], repairs: 2, stars: [] }} install={nothing} onClose={nothing} />,
      ...[['switch'], []].map((done) => <ArriveCard progress={{ done, repairs: 2, stars: ['rails'] }} onAdd={nothing} onClose={nothing} />),
      <ShareList onTask={nothing} circuit={levels[0].start} onPicture={nothing} />,
      <ShareList onTask={nothing} circuit={own.designs![0]} onPicture={nothing} />,
      <LevelScreen {...looks} level={own} own next={null} allDone={false} isLast={false} onDone={nothing} onPlay={nothing} />,
      <WinCard heading={ui.ownDone} learned={own.learned} next={null} board={own.designs![0]} onPlay={nothing} onClose={nothing} />,
      <PrintSheet circuit={own.designs![0]} />,
      <LevelScreen {...looks} level={task.level} friend next={null} allDone={false} isLast={false} onDone={nothing} onPlay={nothing} />,
      <CertificateCard done={levels.map((l) => l.id)} stars={['switch']} repairs={2} onClose={nothing} />,
      <TaskCard circuit={examples[0].circuit} level={task.level} onClose={nothing} />,
      <PrintSheet circuit={plug.designs![0]} />,
      <PrintSheet circuit={ownLevel(examples[5].circuit, 'pcb')!.designs![0]} />,
      <RealParts circuit={{ parts: PART_TYPES.map((type, i) => part(`x${i}`, type, 0, 0, 0, { ohms: 100, uf: 100, lean: 0, shine: 1, heat: 0, knob: 0.5 })), wires: [] }} />,
      <LevelScreen {...looks} level={plug} own next={null} allDone={false} isLast={false} onDone={nothing} onPlay={nothing} />,
    ])
  })

  it.each(chapters)('finds every text of "$title" alone in its element', ({ levels }) => {
    expectAlone([
      ...levels.map((level) => <LevelScreen {...looks} level={level} next={null} allDone isLast onDone={nothing} onPlay={nothing} />),
      ...levels.map((l) => (
        <GoalRows
          rows={l.rows} roles={naturalRoles(l.start)} view="schematic" numbers={{}} active={0} safe={{ verdict: 'fail' }} layout={l.start.pcb ? 'pcb' : false}
          marks={evaluate(l.start, l.rows).rows.map((r) => r.verdict)}
        />
      )),
    ])
  })

  it('finds every text of the stars alone in its element', () => {
    expectAlone(stars.map((star) => <StarScreen {...looks} star={star} next="rails" onDone={nothing} onPlay={nothing} />))
  })

  it('has cards that somebody reads to the end', () => {
    for (const { name, what, tryIt } of Object.values(partText)) {
      expect(what.length, name).toBeLessThanOrEqual(118)
      expect(tryIt.length, name).toBeLessThanOrEqual(100)
    }
  })

  it('has short whole sentences to translate', () => {
    const sentences = [
      ...Object.values(partText).flatMap((p) => [p.what, p.tryIt, p.more]), ...Object.values(reasonText), ...Object.values(stepText), ...Object.values(obstacleText), ...Object.values(taskText), ...Object.values(meterText), printText.ruler, printText.holes, printText.legs, printText.plan, printText.any, printText.safe, ...Object.values(cautionText), ...Object.values(realText).flatMap((r: { buy: string; legs?: string }) => [r.buy, ...(r.legs ? [r.legs] : [])]), ...[...levels, ...stars].flatMap((l) => [l.task, l.learned]),
    ].flatMap((text) => text.split(/(?<=[.!?]) /))
    for (const sentence of sentences) {
      expect(sentence).toMatch(/^[A-Z].*[.!?]$/)
      expect(sentence.split(' ').length, sentence).toBeLessThanOrEqual(24)
    }
  })
})
