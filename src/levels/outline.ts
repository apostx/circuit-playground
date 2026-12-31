// Written by outline.test.ts from levels.ts and stars.ts. Do not change it by hand.

export interface LevelName {
  id: string
  title: string
  /** The part that a card explains when the level opens. */
  introduces?: string
  /** It has a second problem. */
  star?: boolean
}

/** All chapters and levels with nothing but their names. So the map opens before the levels themselves are loaded. */
export const outline: { title: string; badge: string; levels: LevelName[] }[] = [
  { title: 'First circuits', badge: 'battery', levels: [
    { id: 'first-light', title: 'Light the lamp' },
    { id: 'full-loop', title: 'Two wires' },
    { id: 'wrong-end', title: 'Wrong connection' },
    { id: 'short-circuit', title: 'Hot battery' },
  ] },
  { title: 'Switches', badge: 'switch', levels: [
    { id: 'switch', title: 'On and off', introduces: 'switch' },
    { id: 'bypass', title: 'Always on' },
    { id: 'both', title: 'Two switches' },
    { id: 'either', title: 'Either switch' },
  ] },
  { title: 'Two lamps', badge: 'lamp', levels: [
    { id: 'series', title: 'Only together' },
    { id: 'parallel', title: 'Two bright lamps' },
    { id: 'own-switch', title: 'Two lamp switches' },
    { id: 'main-switch', title: 'Main switch', star: true },
  ] },
  { title: 'Resistors and LEDs', badge: 'resistor', levels: [
    { id: 'dimmer', title: 'Dim light', introduces: 'resistor' },
    { id: 'one-way', title: 'Dark LED', introduces: 'led' },
    { id: 'save-led', title: 'Too much current' },
    { id: 'night-light', title: 'Dim and bright', star: true },
  ] },
  { title: 'Voltage', badge: 'V', levels: [
    { id: 'measure-battery', title: 'Measure the battery', introduces: 'meter', star: true },
    { id: 'nine-volts', title: 'Nine volts' },
    { id: 'broken-bulb', title: 'Broken bulb' },
    { id: 'share-voltage', title: 'Shared voltage', star: true },
  ] },
  { title: 'Current', badge: 'A', levels: [
    { id: 'measure-current', title: 'Part of the path' },
    { id: 'wrong-setting', title: 'Wrong setting' },
    { id: 'set-current', title: 'The right resistor' },
    { id: 'double-current', title: 'Twice the current', star: true },
  ] },
  { title: 'Resistance', badge: 'Ω', levels: [
    { id: 'measure-ohms', title: 'Unknown resistors' },
    { id: 'free-end', title: 'Only the resistor' },
    { id: 'add-ohms', title: 'Add them up' },
    { id: 'half-ohms', title: 'Less resistance', star: true },
  ] },
  { title: 'Capacitors', badge: 'capacitor', levels: [
    { id: 'afterglow', title: 'Afterglow', introduces: 'capacitor' },
    { id: 'longer', title: 'Longer light', star: true },
    { id: 'one-flash', title: 'One flash' },
    { id: 'camera-flash', title: 'Camera flash' },
  ] },
  { title: 'Relays', badge: 'relay', levels: [
    { id: 'inverse', title: 'Reversed switch', introduces: 'relay' },
    { id: 'changeover', title: 'One or the other' },
    { id: 'blinker', title: 'Blinking lamp' },
    { id: 'crossing', title: 'Railway lights' },
  ] },
  { title: 'Push buttons', badge: 'button', levels: [
    { id: 'doorbell', title: 'Doorbell', introduces: 'button' },
    { id: 'fridge', title: 'Fridge light' },
    { id: 'latch', title: 'One press' },
    { id: 'start-stop', title: 'Start and stop' },
  ] },
  { title: 'Motors', badge: 'motor', levels: [
    { id: 'motor-turn', title: 'The other way', introduces: 'motor' },
    { id: 'two-ways', title: 'Forward and back' },
    { id: 'direction-light', title: 'Direction light' },
    { id: 'reverser', title: 'Change direction' },
  ] },
  { title: 'Potentiometers', badge: 'potentiometer', levels: [
    { id: 'brightness', title: 'Brightness knob', introduces: 'potentiometer' },
    { id: 'full-turn', title: 'Full turn' },
    { id: 'crossfade', title: 'From lamp to lamp' },
    { id: 'motor-speed', title: 'Motor speed', star: true },
  ] },
  { title: 'Colored LEDs', badge: 'led', levels: [
    { id: 'weak-blue', title: 'Weak blue light' },
    { id: 'own-resistor', title: 'Not for two' },
    { id: 'stop-and-go', title: 'Stop and go' },
    { id: 'rising-lights', title: 'Rising lights' },
  ] },
  { title: 'Transistors', badge: 'transistor', levels: [
    { id: 'small-current', title: 'Small current', introduces: 'transistor' },
    { id: 'door-alarm', title: 'Door alarm', star: true },
    { id: 'other-lamp', title: 'The other lamp' },
    { id: 'stairway', title: 'Stairway light' },
  ] },
  { title: 'Light sensors', badge: 'sensor', levels: [
    { id: 'sunlight', title: 'Bright or dark', introduces: 'sensor' },
    { id: 'only-dark', title: 'Glow in the dark' },
    { id: 'street-light', title: 'Street light' },
    { id: 'drawer-alarm', title: 'Drawer alarm' },
  ] },
  { title: 'Buzzers', badge: 'buzzer', levels: [
    { id: 'silent-doorbell', title: 'Silent doorbell', introduces: 'buzzer' },
    { id: 'bell-light', title: 'Bell with a light' },
    { id: 'two-doors', title: 'Two doors', star: true },
    { id: 'fridge-alarm', title: 'Fridge alarm' },
  ] },
  { title: 'Logic', badge: '&', levels: [
    { id: 'both-hands', title: 'Both hands', star: true },
    { id: 'quiz-show', title: 'Quiz show' },
    { id: 'two-floors', title: 'Upstairs, downstairs', star: true },
    { id: 'memory', title: 'Memory' },
  ] },
  { title: 'Breadboard', badge: 'board', levels: [
    { id: 'strips', title: 'Hidden strips', introduces: 'board' },
    { id: 'rails', title: 'Long rails', star: true },
    { id: 'same-column', title: 'One shared strip' },
    { id: 'trench', title: 'Across the gap' },
  ] },
  { title: 'From schematic to board', badge: 'wire', levels: [
    { id: 'board-led', title: 'First schematic', star: true },
    { id: 'board-switch', title: 'Breadboard switch', star: true },
    { id: 'board-parallel', title: 'Two paths' },
    { id: 'board-afterglow', title: 'Breadboard afterglow', star: true },
  ] },
  { title: 'Measuring a breadboard', badge: 'meter', levels: [
    { id: 'probe-strips', title: 'Two probes' },
    { id: 'broken-wire', title: 'Broken wire' },
    { id: 'open-path', title: 'Open the path' },
    { id: 'board-divider', title: 'Unequal shares' },
  ] },
  { title: 'Breadboard controls', badge: 'transistor', levels: [
    { id: 'board-knob', title: 'Three legs' },
    { id: 'board-reversed', title: 'Swapped legs', star: true },
    { id: 'board-weak-knob', title: 'Weak knob', star: true },
    { id: 'board-stairway', title: 'Breadboard stairway', star: true },
  ] },
  { title: 'Breadboard sensors', badge: 'sensor', levels: [
    { id: 'board-sensor', title: 'Light control', star: true },
    { id: 'board-volts', title: 'Light in volts', star: true },
    { id: 'board-daylight', title: 'Day instead of night', star: true },
    { id: 'board-dusk', title: 'Street light at dusk', star: true },
  ] },
  { title: 'Breadboard buzzers', badge: 'buzzer', levels: [
    { id: 'board-bell', title: 'Endless bell' },
    { id: 'board-volume', title: 'Volume knob' },
    { id: 'board-belt', title: 'Seat belt alarm', star: true },
    { id: 'board-truck', title: 'Reversing truck', star: true },
  ] },
  { title: 'Circuit boards', badge: 'pcb', levels: [
    { id: 'copper-line', title: 'Copper lines', introduces: 'pcb' },
    { id: 'copper-detour', title: 'The long way around', star: true },
    { id: 'copper-bridge', title: 'One line too many' },
    { id: 'copper-turn', title: 'No way around', star: true },
  ] },
  { title: 'Repair a circuit board', badge: 'meter', levels: [
    { id: 'pcb-probe', title: 'Touch the pads' },
    { id: 'pcb-crack', title: 'Broken line' },
    { id: 'pcb-current', title: 'Cut to measure' },
    { id: 'pcb-largest', title: 'Too much resistance' },
  ] },
  { title: 'Design a circuit board', badge: 'led', levels: [
    { id: 'pcb-switch', title: 'Lamp and switch', star: true },
    { id: 'pcb-place', title: 'Your own layout', star: true },
    { id: 'pcb-sides', title: 'Two sides', star: true },
    { id: 'pcb-blinker', title: 'Blinking board', star: true },
  ] },
  { title: 'Circuit board controls', badge: 'potentiometer', levels: [
    { id: 'pcb-fader', title: 'Three pads', star: true },
    { id: 'pcb-reversed', title: 'Turned around', star: true },
    { id: 'pcb-alarm', title: 'Alarm board', star: true },
    { id: 'pcb-turns', title: 'Taking turns' },
  ] },
  { title: 'Circuit board sensors', badge: 'sensor', levels: [
    { id: 'pcb-night', title: 'Night light board', star: true },
    { id: 'pcb-daylight', title: 'On by day' },
    { id: 'pcb-fan', title: 'Sunny day fan', star: true },
    { id: 'pcb-barrier', title: 'Light barrier', star: true },
  ] },
  { title: 'Circuit board buzzers', badge: 'buzzer', levels: [
    { id: 'pcb-horn', title: 'Silent horn', star: true },
    { id: 'pcb-quiet', title: 'Too loud', star: true },
    { id: 'pcb-fridge', title: 'Fridge board' },
    { id: 'pcb-burglar', title: 'Burglar alarm', star: true },
  ] },
  { title: 'Diodes', badge: 'diode', levels: [
    { id: 'one-way-fan', title: 'One-way fan', introduces: 'diode', star: true },
    { id: 'spare-battery', title: 'Spare battery' },
    { id: 'two-for-one', title: 'Two for one' },
    { id: 'pcb-rectifier', title: 'Always to the right' },
  ] },
  { title: 'Heat sensors', badge: 'thermistor', levels: [
    { id: 'hot-fan', title: 'Fan for hot days', introduces: 'thermistor', star: true },
    { id: 'blue-or-red', title: 'Blue or red' },
    { id: 'too-early', title: 'Too early' },
    { id: 'pcb-fire-alarm', title: 'Fire alarm' },
  ] },
  { title: 'Number displays', badge: 'display', levels: [
    { id: 'two-or-three', title: 'Two or three?', introduces: 'display' },
    { id: 'one-to-seven', title: 'From 1 to 7', star: true },
    { id: 'two-digits', title: 'Two digits' },
    { id: 'pcb-cold-hot', title: 'Cold or hot' },
  ] },
  { title: 'Timer chip', badge: 'timer', levels: [
    { id: 'first-chip', title: 'The first chip', introduces: 'timer', star: true },
    { id: 'take-turns-chip', title: 'Two LEDs, one chip' },
    { id: 'stairway-light', title: 'Stairway light' },
    { id: 'pcb-chip-alarm', title: 'Alarm clock' },
  ] },
  { title: 'Speaker', badge: 'speaker', levels: [
    { id: 'click-to-tone', title: 'From click to tone', introduces: 'speaker', star: true },
    { id: 'light-organ', title: 'Light organ' },
    { id: 'three-notes', title: 'Three notes' },
    { id: 'siren', title: 'Siren' },
  ] },
  { title: 'Tilt switch', badge: 'tilt', levels: [
    { id: 'lean-right', title: 'Leaning right', introduces: 'tilt' },
    { id: 'safe-lamp', title: 'Safe lamp', star: true },
    { id: 'which-way', title: 'Which way?' },
    { id: 'bike-alarm', title: 'Bicycle alarm' },
  ] },
  { title: 'Inventions', badge: '!', levels: [
    { id: 'code-lock', title: 'Code lock', star: true },
    { id: 'night-guard', title: 'Night guard' },
    { id: 'curtain', title: 'Curtain motor' },
    { id: 'kettle', title: 'Kettle' },
  ] },
  { title: 'Solar power', badge: 'solar', levels: [
    { id: 'sun-fan', title: 'Fan in the sun', introduces: 'solar' },
    { id: 'two-cells', title: 'Two cells' },
    { id: 'saved-sun', title: 'Saved sunshine', star: true },
    { id: 'garden-light', title: 'Garden light' },
  ] },
  { title: 'Solar boards', badge: 'solar', levels: [
    { id: 'board-two-cells', title: 'Working together' },
    { id: 'board-saved-sun', title: 'Evening light', star: true },
    { id: 'pcb-garden', title: 'Garden light board' },
    { id: 'pcb-backup', title: 'Sun and battery' },
  ] },
  { title: 'Curves', badge: '~', levels: [
    { id: 'slow-fill', title: 'Slower filling', star: true },
    { id: 'up-and-down', title: 'Up and down' },
    { id: 'falling-current', title: 'Falling current' },
    { id: 'slow-zigzag', title: 'Slower zigzag' },
  ] },
]

export const names = outline.flatMap((c) => c.levels)
export const chapterIn = (id: string) => outline.findIndex((c) => c.levels.some((l) => l.id === id))
