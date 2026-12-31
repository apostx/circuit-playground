/** The way a multimeter has to go, in the unit it shows: from one value to another, fast at first and then ever slower. */
export interface Bend {
  unit: 'V' | 'mA'
  from: number
  to: number
  /** Seconds until about two thirds of the way are done. */
  pace: number
}

/** Up and down again and again between two voltages. */
export interface Zigzag {
  low: number
  high: number
  /** Seconds for one time up and down. */
  period: number
}

/** The value of a curve after some seconds. */
export const bendAt = ({ from, to, pace }: Bend, t: number) => to + (from - to) * Math.exp(-t / pace)

/** The highest value on the way, for the scale. */
export const topOf = (goal: Bend | Zigzag) => ('period' in goal ? goal.high : Math.max(goal.from, goal.to))

/** A straight zigzag that starts at the bottom. */
export function zigzagAt({ low, high, period }: Zigzag, t: number) {
  const share = (t / period) % 1
  return low + (high - low) * (share < 0.5 ? 2 * share : 2 - 2 * share)
}

export const curveAt = (goal: Bend | Zigzag, t: number) => ('period' in goal ? zigzagAt(goal, t) : bendAt(goal, t))

/** The dashed line of a goal, from left to right. */
export function dashed(goal: Bend | Zigzag, seconds: number, x: (t: number) => number, y: (value: number) => number): string {
  const steps = 'period' in goal ? Math.floor((2 * seconds) / goal.period) : 30
  return `M${Array.from({ length: steps + 1 }, (_, i) => (seconds * i) / steps).map((t) => `${x(t).toFixed(1)} ${y(curveAt(goal, t)).toFixed(1)}`).join('L')}`
}
