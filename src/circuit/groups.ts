/** Keeps track of which things are connected with each other. */
export function groups<T>() {
  const up = new Map<T, T>()
  const find = (n: T): T => {
    const next = up.get(n)
    return next === undefined || next === n ? n : find(next)
  }
  return { find, join: (a: T, b: T) => void up.set(find(a), find(b)) }
}
