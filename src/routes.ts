/** What the address of the page starts with behind its `#`. The map needs these names long before the screens themselves are loaded. */
export const SHARED = 'circuit-'
export const STAR = 'star-'
export const LEVEL = 'level-'
export const REPAIR = 'repair'
export const TODAY = 'today'
export const BREAK = 'break-'
export const PUZZLE = 'puzzle-'
/** A problem that somebody has made out of the circuit behind it. */
export const TASK = 'task-'
/** Boards for the circuit behind them. */
export const OWN = { pcb: 'board-', plug: 'plug-' } as const

/** The three free benches. */
export const FREE = ['play', 'play-board', 'play-pcb'] as const
export type Place = (typeof FREE)[number]
export const isPlace = (route: string): route is Place => (FREE as readonly string[]).includes(route)
