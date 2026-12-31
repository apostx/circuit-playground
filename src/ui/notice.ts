/** Lets anything on the page say a short sentence at its lower edge. */
type Listener = (text: string) => void
const listeners = new Set<Listener>()

export const announce = (text: string) => {
  for (const listener of [...listeners]) listener(text)
}
export function onAnnounce(listener: Listener) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
