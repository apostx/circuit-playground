import type { ReactNode } from 'react'
import type { Tint } from '../circuit/types'
import { heatText, knobText, leanText, lightText, partText, shineText, showsText, soundText, tintText, toneText, turnedText, turnText, ui } from '../texts'
import { topOf, type Bend, type Zigzag } from '../levels/curve'
import { AS_LIGHT, holdOf, type Limit, type Roles, type Row, type Verdict } from '../levels/evaluate'
import type { View } from '../parts/art'
import { Check, Cross, Next, Question } from './Icons'
import { Mini, MiniCurve, MiniLanes, MiniLean, MiniLines, MiniStrip, MiniSun, MiniWire } from './Mini'

export function Mark({ verdict }: { verdict: Verdict | null }) {
  const label = verdict === 'pass' ? ui.passed : verdict === 'fail' ? ui.failed : ''
  return (
    <span className={`mark ${verdict ?? 'todo'}`} {...(label && { role: 'img', 'aria-label': label })}>
      {verdict === 'pass' ? <Check /> : verdict === 'fail' ? <Cross /> : verdict === 'unknown' ? <Question /> : null}
    </span>
  )
}

const limitText = (what: Limit['what']) => (what === 'wires' || what === 'copper' ? ui[what] : partText[what].name)

/** The number that tells most about a curve: how high it goes, or how long one zigzag takes. */
const scaleOf = (goal: Bend | Zigzag) => ('period' in goal ? `${goal.period} s` : goal.unit === 'mA' ? `${Math.round(topOf(goal))} mA` : `${Math.round(10 * topOf(goal)) / 10} V`)

interface Props {
  rows: Row[]
  /** The colors of the LEDs. They tell the LEDs apart, so no numbers are needed. */
  tints?: Tint[]
  roles: Roles
  view: View
  numbers: Record<string, number>
  marks: (Verdict | null)[]
  active: number | null
  /** The "nothing smokes" line, or null to leave it out. */
  safe: { verdict: Verdict | null } | null
  /** Circuit boards also compare their copper with the schematic, and so does a breadboard without other goals. The marks follow those of the rows. */
  layout?: 'pcb' | 'board' | false
  /** Stars can ask for less of something. */
  limit?: Limit
}

/** The goal as pictures: this switch position gives this light. */
export function GoalRows({ rows, tints, roles, view, numbers, marks, active, safe, layout, limit }: Props) {
  return (
    <ul className="goal-rows">
      {rows.map((row, i) => {
        const inputs: ReactNode[] = [
          ...(row.turned ?? []).map((turned, b) => <Mini tight key={`b${b}`} type="battery" view={view} rot={turned ? 180 : 0} />),
          ...(row.switches ?? [])
            .map((closed, s) => ({ closed, n: numbers[roles.switches[s]] ?? s + 1 }))
            .sort((a, b) => a.n - b.n)
            .map(({ closed, n }) => <Mini tight key={`s${n}`} type="switch" view={view} closed={closed} badge={row.switches!.length > 1 ? n : undefined} />),
          ...(row.buttons ?? [])
            .map((closed, s) => ({ closed, n: numbers[roles.buttons[s]] ?? s + 1 }))
            .sort((a, b) => a.n - b.n)
            .map(({ closed, n }) => <Mini tight key={`p${n}`} type="button" view={view} closed={closed} badge={row.buttons!.length > 1 ? n : undefined} />),
          ...(row.knobs ?? [])
            .map((knob, s) => ({ knob, n: numbers[roles.knobs[s]] ?? s + 1 }))
            .sort((a, b) => a.n - b.n)
            .map(({ knob, n }) => <Mini tight key={`v${n}`} type="potentiometer" view={view} knob={knob} badge={row.knobs!.length > 1 ? n : undefined} />),
          ...(row.sensors ?? [])
            .map((shine, s) => ({ shine, n: numbers[roles.sensors[s]] ?? s + 1 }))
            .sort((a, b) => a.n - b.n)
            .map(({ shine, n }) => <Mini tight key={`o${n}`} type="sensor" view={view} shine={shine} badge={row.sensors!.length > 1 ? n : undefined} />),
          ...(row.heats ?? []).map((heat, h) => <Mini tight key={`h${h}`} type="thermistor" view={view} heat={heat} />),
          ...(row.sun !== undefined ? [<MiniSun key="sun" shine={row.sun} />] : []),
          ...(row.lean ? [<MiniLean key="lean" lean={row.lean} />] : []),
          ...(row.out ?? []).map((l) => <Mini tight key={`l${l}`} type="lamp" view={view} out badge={numbers[roles.lamps[l]] ?? l + 1} />),
        ]
        const lights = (row.lamps ?? []).map((light, l) => ({ type: 'lamp' as const, light, tint: undefined, n: numbers[roles.lamps[l]] ?? l + 1, many: row.lamps!.length > 1 }))
        const leds = (row.leds ?? []).map((light, l) => ({ type: 'led' as const, light, tint: tints?.[l], n: numbers[roles.leds[l]] ?? l + 1, many: !tints && row.leds!.length > 1 }))
        const outputs = [...lights, ...leds].filter((o) => o.light !== null).sort((a, b) => a.n - b.n)
        const buzzers = row.buzzers ?? []
        const tones = row.tones ?? []
        const motors = row.motors ?? []
        const shows = row.shows ?? []
        const meters = row.meters ?? []
        const curves = row.curves ?? []
        const spoken = [
          ...(row.turned ?? []).map((turned) => `${partText.battery.name}: ${turnedText(turned)}`),
          ...(row.switches ?? []).map((closed, s) => `${partText.switch.name} ${s + 1}: ${closed ? '●' : '○'}`),
          ...(row.buttons ?? []).map((closed, s) => `${partText.button.name} ${s + 1}: ${closed ? '●' : '○'}`),
          ...(row.knobs ?? []).map((knob, s) => `${partText.potentiometer.name} ${s + 1}: ${knobText(knob)}`),
          ...(row.sensors ?? []).map((shine, s) => `${partText.sensor.name} ${s + 1}: ${shineText(shine)}`),
          ...(row.heats ?? []).map((heat) => `${partText.thermistor.name}: ${heatText(heat)}`),
          ...(row.sun !== undefined ? [`${partText.solar.name}: ${shineText(row.sun)}`] : []),
          ...(row.lean ? [leanText[row.lean]] : []),
          ...buzzers.map((sound) => `${partText.buzzer.name}: ${soundText[sound]}`),
          ...tones.map((tone) => `${partText.speaker.name}: ${toneText[tone]}`),
          ...motors.map((turn) => `${partText.motor.name}: ${turnText[turn]}`),
          ...outputs.map((o) => `${partText[o.type].name} ${o.tint ? tintText[o.tint] : o.many ? o.n : ''}: ${lightText[o.light!]}`),
          ...shows.map((sign) => `${partText.display.name}: ${showsText(sign)}`),
          ...meters.map((reading) => `${partText.meter.name}: ${reading}`),
          ...curves.map((goal) => `${partText.meter.name}: ${'period' in goal ? `${goal.low} – ${goal.high} V, ${goal.period} s` : `${goal.from} – ${goal.to} ${goal.unit}`}`),
        ].join(', ')
        return (
          <li key={i} className={`${active === i ? 'active' : ''}${inputs.length === 0 && outputs.length + buzzers.length + tones.length + motors.length + shows.length + meters.length + curves.length === 1 ? ' solo' : ''}`} aria-label={spoken}>
            {inputs.length > 0 && <span className="inputs">{inputs}</span>}
            {inputs.length > 0 && <span className="arrow"><Next /></span>}
            <span className="outputs">
              {motors.map((turn, m) => <span key={`e${m}`} className="output"><Mini tight type="motor" view={view} turn={turn} /></span>)}
              {shows.map((sign, n) => <span key={`n${n}`} className="output"><Mini tight type="display" view={view} shows={sign} /></span>)}
              {outputs.map((o, at) => (
                <span key={`${o.type}${o.n}`} className="output">
                  <Mini tight type={o.type} view={view} light={o.light!} tint={o.tint} badge={o.many ? o.n : undefined} second={row.alternate && at === 1} />
                  <MiniStrip light={o.light!} tint={o.tint} second={!!row.alternate && at === 1} />
                </span>
              ))}
              {tones.map((tone, t) => <span key={`a${t}`} className="output"><Mini tight type="speaker" view={view} light={tone === 'silent' ? 'dark' : 'bright'} tone={tone} /><MiniLanes tone={tone} /></span>)}
              {buzzers.map((sound, b) => <span key={`z${b}`} className="output"><Mini tight type="buzzer" view={view} light={AS_LIGHT[sound]} /><MiniStrip light={AS_LIGHT[sound]} /></span>)}
              {meters.map((reading, m) => (
                <span key={`m${m}`} className="output">
                  <Mini tight type="meter" view={view} reading={reading} />
                  <b className="readout" translate="no">{reading}</b>
                </span>
              ))}
              {curves.map((goal, c) => (
                <span key={`c${c}`} className="output">
                  <MiniCurve goal={goal} seconds={holdOf(row)} />
                  <b className="readout" translate="no">{scaleOf(goal)}</b>
                </span>
              ))}
              {(row.glow ?? row.delay) && <b className="seconds" translate="no">{`${row.glow ?? row.delay} s`}</b>}
            </span>
            <Mark verdict={marks[i] ?? null} />
          </li>
        )
      })}
      {layout && [layout === 'pcb' ? ui.allConnected : ui.allPlugged, ui.noneTouch].map((text, i) => (
        <li key={text} className={`safe${active === rows.length + i ? ' active' : ''}`} aria-label={text} title={text}>
          <span className="outputs"><MiniLines apart={i === 1} board={layout === 'board'} /></span>
          <span className="safe-text">{text}</span>
          <Mark verdict={marks[rows.length + i] ?? null} />
        </li>
      ))}
      {limit && (
        <li className={`limit${active === rows.length + (layout ? 2 : 0) ? ' active' : ''}`} aria-label={`${limitText(limit.what)}: ${limit.used}, ${ui.most} ${limit.most}`} title={limitText(limit.what)}>
          <span className="outputs">{limit.what === 'copper' ? <MiniLines apart={false} /> : limit.what === 'wires' ? <MiniWire view={view} /> : <Mini tight type={limit.what} view={view} />}</span>
          <b className="amount" translate="no"><span className={limit.used > limit.most ? 'over' : undefined}>{limit.used}</span>{` / ${limit.most}`}</b>
          <Mark verdict={limit.used > limit.most ? 'fail' : 'pass'} />
        </li>
      )}
      {safe && (
        <li className="safe" aria-label={ui.noSmoke}>
          <span className="outputs"><Mini tight type="battery" view={view} over={safe.verdict === 'fail'} /></span>
          <span className="safe-text">{ui.noSmoke}</span>
          <Mark verdict={safe.verdict} />
        </li>
      )}
    </ul>
  )
}
