import { weekOf } from '../days'
import { dice, newJob, type Job } from './workshop'

/** The broken circuit of a day, made from the levels that somebody has solved. The week starts easy. */
export function dailyJob(day: number, done: string[]): Job {
  const roll = dice(day * 7919)
  // Neighboring seeds start with similar numbers.
  for (let i = 0; i < 5; i++) roll(2)
  return newJob(done, 2 * weekOf(day).indexOf(day), undefined, roll)
}
