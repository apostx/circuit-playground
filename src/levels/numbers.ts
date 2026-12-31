/**
 * A fixed number for every level, which is its place in this list. Links with somebody's progress count on it, so new levels go
 * to the end, wherever they are on the map, and nothing is ever moved or taken out.
 */
export const NUMBERS: readonly string[] = [
  'first-light', 'full-loop', 'wrong-end', 'short-circuit', 'switch', 'bypass', 'both', 'either', 'series', 'parallel', 'own-switch', 'main-switch',
  'dimmer', 'one-way', 'save-led', 'night-light', 'measure-battery', 'nine-volts', 'broken-bulb', 'share-voltage', 'measure-current', 'wrong-setting',
  'set-current', 'double-current', 'measure-ohms', 'free-end', 'add-ohms', 'half-ohms', 'afterglow', 'longer', 'one-flash', 'camera-flash', 'inverse',
  'changeover', 'blinker', 'crossing', 'doorbell', 'fridge', 'latch', 'start-stop', 'motor-turn', 'two-ways', 'direction-light', 'reverser',
  'brightness', 'full-turn', 'crossfade', 'motor-speed', 'weak-blue', 'own-resistor', 'stop-and-go', 'rising-lights', 'small-current', 'door-alarm',
  'other-lamp', 'stairway', 'sunlight', 'only-dark', 'street-light', 'drawer-alarm', 'silent-doorbell', 'bell-light', 'two-doors', 'fridge-alarm',
  'both-hands', 'quiz-show', 'two-floors', 'memory', 'strips', 'rails', 'same-column', 'trench', 'board-led', 'board-switch', 'board-parallel',
  'board-afterglow', 'probe-strips', 'broken-wire', 'open-path', 'board-divider', 'board-knob', 'board-reversed', 'board-weak-knob', 'board-stairway',
  'board-sensor', 'board-volts', 'board-daylight', 'board-dusk', 'board-bell', 'board-volume', 'board-belt', 'board-truck', 'copper-line',
  'copper-detour', 'copper-bridge', 'copper-turn', 'pcb-probe', 'pcb-crack', 'pcb-current', 'pcb-largest', 'pcb-switch', 'pcb-place', 'pcb-sides',
  'pcb-blinker', 'pcb-fader', 'pcb-reversed', 'pcb-alarm', 'pcb-turns', 'pcb-night', 'pcb-daylight', 'pcb-fan', 'pcb-barrier', 'pcb-horn',
  'pcb-quiet', 'pcb-fridge', 'pcb-burglar', 'one-way-fan', 'spare-battery', 'two-for-one', 'pcb-rectifier', 'hot-fan',
  'blue-or-red', 'too-early', 'pcb-fire-alarm', 'two-or-three', 'one-to-seven',
  'two-digits', 'pcb-cold-hot', 'first-chip', 'take-turns-chip', 'stairway-light', 'pcb-chip-alarm', 'click-to-tone', 'light-organ', 'three-notes', 'siren', 'lean-right', 'safe-lamp',
  'which-way', 'bike-alarm', 'code-lock', 'night-guard', 'curtain', 'kettle',
  'sun-fan', 'two-cells', 'saved-sun', 'garden-light', 'slow-fill', 'up-and-down', 'falling-current', 'slow-zigzag',
  'board-two-cells', 'board-saved-sun', 'pcb-garden', 'pcb-backup',
]
