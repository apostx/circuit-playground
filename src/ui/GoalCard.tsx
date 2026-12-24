import type { ReactNode } from 'react'
import { lightText, partText, ui, useText } from '../i18n'
import type { Roles, Row, Verdict } from '../levels/evaluate'
import type { View } from '../parts/art'
import { Check, Cross, Next, Question } from './Icons'
import { Mini, MiniStrip } from './Mini'

export function Mark({ verdict }: { verdict: Verdict | null }) {
  const text = useText()
  const label = verdict === 'pass' ? text(ui.passed) : verdict === 'fail' ? text(ui.failed) : ''
  return (
    <span className={`mark ${verdict ?? 'todo'}`} role="img" aria-label={label}>
      {verdict === 'pass' ? <Check /> : verdict === 'fail' ? <Cross /> : verdict === 'unknown' ? <Question /> : null}
    </span>
  )
}

interface Props {
  rows: Row[]
  roles: Roles
  view: View
  numbers: Record<string, number>
  marks: (Verdict | null)[]
  active: number | null
  /** The "nothing smokes" line, or null to leave it out. */
  safe: { verdict: Verdict | null } | null
}

/** The goal as pictures: this switch position gives this light. */
export function GoalRows({ rows, roles, view, numbers, marks, active, safe }: Props) {
  const text = useText()
  return (
    <ul className="goal-rows">
      {rows.map((row, i) => {
        const inputs: ReactNode[] = [
          ...(row.switches ?? [])
            .map((closed, s) => ({ closed, n: numbers[roles.switches[s]] ?? s + 1 }))
            .sort((a, b) => a.n - b.n)
            .map(({ closed, n }) => <Mini tight key={`s${n}`} type="switch" view={view} closed={closed} badge={row.switches!.length > 1 ? n : undefined} />),
          ...(row.out ?? []).map((l) => <Mini tight key={`o${l}`} type="lamp" view={view} out badge={numbers[roles.lamps[l]] ?? l + 1} />),
        ]
        const lights = (row.lamps ?? []).map((light, l) => ({ type: 'lamp' as const, light, n: numbers[roles.lamps[l]] ?? l + 1, many: row.lamps!.length > 1 }))
        const leds = (row.leds ?? []).map((light, l) => ({ type: 'led' as const, light, n: numbers[roles.leds[l]] ?? l + 1, many: row.leds!.length > 1 }))
        const outputs = [...lights, ...leds].filter((o) => o.light !== null).sort((a, b) => a.n - b.n)
        const spoken = [
          ...(row.switches ?? []).map((closed, s) => `${text(partText.switch.name)} ${s + 1}: ${closed ? '●' : '○'}`),
          ...outputs.map((o) => `${text(partText[o.type].name)} ${o.many ? o.n : ''}: ${text(lightText[o.light!])}`),
        ].join(', ')
        return (
          <li key={i} className={`${active === i ? 'active' : ''}${inputs.length === 0 && outputs.length === 1 ? ' solo' : ''}`} aria-label={spoken}>
            {inputs.length > 0 && <span className="inputs">{inputs}</span>}
            {inputs.length > 0 && <span className="arrow"><Next /></span>}
            <span className="outputs">
              {outputs.map((o) => (
                <span key={`${o.type}${o.n}`} className="output">
                  <Mini tight type={o.type} view={view} light={o.light!} badge={o.many ? o.n : undefined} />
                  <MiniStrip light={o.light!} />
                </span>
              ))}
              {row.glow && <b className="seconds">{row.glow} s</b>}
            </span>
            <Mark verdict={marks[i] ?? null} />
          </li>
        )
      })}
      {safe && (
        <li className="safe" aria-label={text(ui.noSmoke)}>
          <span className="outputs"><Mini tight type="battery" view={view} over={safe.verdict === 'fail'} /></span>
          <span className="safe-text">{text(ui.noSmoke)}</span>
          <Mark verdict={safe.verdict} />
        </li>
      )}
    </ul>
  )
}
