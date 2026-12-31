import type { PartSim, Sim } from './simulate'

/** The little that pictures of parts have to know about the simulation, without all of its code. */

export const BATTERY_VOLTS = 4.5
/** Less current than this does not show. */
export const FLOW_MIN = 0.0002
export const SHORT_AMPS = 5

export const IDLE: PartSim = { current: 0, volts: 0, light: 0, tone: 0, halo: 0, speed: 0, over: false, reversed: false, contact: 0, pulled: false, rattling: false, middle: 0, open: 0, pins: [], segments: [], levels: [], ohms: Infinity, ball: -1 }

export const partSim = (sim: Sim, id: string): PartSim => sim.parts[id] ?? IDLE
