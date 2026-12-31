import { useState } from 'react'
import { loadDays, rowOf, today, weekOf } from '../days'
import { TODAY } from '../routes'
import { ui } from '../texts'
import { Next } from './Icons'
import { Mini } from './Mini'

/** The way to the circuit of the day, with a lamp for each day of the week. */
export function TodayCard() {
  const [day] = useState(today)
  const [days] = useState(loadDays)
  const solved = days.includes(day)
  const row = rowOf(days, day)
  return (
    <a className={`today${solved ? ' solved' : ''}`} href={`#${TODAY}`}>
      <span className="today-text">
        <strong>{ui.today}</strong>
        {row > 1 && <span className="in-a-row"><b translate="no">{row}</b> <span>{ui.inARow}</span></span>}
      </span>
      <span className="week" aria-hidden="true">
        {weekOf(day).map((d) => <span key={d} className={d === day ? 'now' : d > day ? 'later' : undefined}><Mini tight type="lamp" view="picture" light={days.includes(d) ? 'bright' : 'dark'} /></span>)}
      </span>
      <Next />
    </a>
  )
}
