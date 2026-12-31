/**
 * All words of the page, in plain English that a browser can translate well: short whole sentences,
 * no idioms and no wordplay. Text only ever stands alone in its own HTML element (see `translate.test.tsx`).
 */
export const ui = {
  play: 'Free play',
  parts: 'Parts',
  map: 'Map',
  chapters: 'Chapters',
  level: 'level',
  done: 'done',
  on: 'on',
  off: 'off',
  picture: 'Picture',
  schematic: 'Schematic',
  undo: 'Undo',
  redo: 'Redo',
  restart: 'Start over',
  clear: 'Clear all',
  test: 'Test',
  hint: 'Hint',
  next: 'Next level',
  otherWay: 'Another way',
  begin: 'Start',
  goOn: 'Continue',
  makeTask: 'Make a task for a friend',
  yourTask: 'Your task',
  friendBuilds: 'A friend builds a circuit that does this.',
  taskDone: 'You solved it!',
  tidy: 'Tidy up',
  showAll: 'Show everything',
  isTidy: 'This is tidy already.',
  yours: 'Yours',
  alsoWorks: 'This works, too.',
  tryFree: 'Continue in free play',
  close: 'Close',
  rotate: 'Rotate',
  remove: 'Remove (or double-click the part)',
  cut: 'Cut (or double-click the wire)',
  pull: 'Remove (or double-click the wire)',
  cutLine: 'Remove (or double-click the line)',
  about: 'What is this?',
  unscrew: 'Unscrew the bulb',
  screwIn: 'Screw the bulb in',
  less: 'Less',
  more: 'More',
  flip: 'Turn around',
  turnKnob: 'Turn the knob',
  shine: 'Change the light on the sensor',
  heat: 'Heat or cool the sensor',
  lean: 'Lean everything to one side',
  follow: 'Lean this device instead',
  noLean: 'This device does not tell how it leans.',
  recolor: 'Change the color',
  measure: { V: 'Measure voltage', A: 'Measure current', Ω: 'Measure resistance' },
  goal: 'Goal',
  noSmoke: 'Nothing overheats',
  allConnected: 'All pads are connected',
  noneTouch: 'No wrong connections',
  wires: 'wires',
  copper: 'copper',
  most: 'at most',
  passed: 'passed',
  failed: 'failed',
  workspace: 'Workbench',
  tray: 'Available parts',
  allDone: 'Every level is solved!',
  badge: 'You won a badge!',
  examples: 'Examples',
  circuits: 'Your circuits and examples',
  mine: 'Your circuits',
  keep: 'Keep this circuit',
  kept: 'Kept',
  shelfFull: 'There is no more room',
  name: 'Name',
  bringBack: 'Bring it back',
  today: 'Circuit of the day',
  todayTask: 'Repair the circuit of the day.',
  inARow: 'days in a row',
  workshop: 'Workshop',
  install: 'Install on this device',
  devices: 'Your devices',
  qr: 'A code to scan with a camera',
  scan: 'Scan this with another device. It then shows your solved levels.',
  arrived: 'Solved levels',
  solvedThere: 'These levels were solved on another device.',
  starsThere: 'These stars were won on another device.',
  repairedThere: 'These circuits were repaired on another device.',
  addHere: 'Add them here',
  nothingNew: 'This device already has everything.',
  star: 'Win the star',
  starWon: 'You won a star!',
  nextStar: 'Next star',
  repaired: 'Repaired!',
  puzzle: 'Puzzle for a friend',
  chooseCircuit: 'Which circuit do you want to break?',
  stillWorks: 'It still works',
  send: 'Send it',
  yourTurn: 'Your turn',
  friendRepairs: 'Your friend gets this broken circuit and repairs it.',
  sendLink: 'Send the link',
  nextRepair: 'Next repair',
  otherRepair: 'Another repair',
  share: 'Share this circuit',
  copyLink: 'Copy the link',
  copied: 'Link copied',
  savePicture: 'Save a picture',
  makeBoard: 'Make a circuit board from this',
  makeReal: 'Build this on a board',
  volts: 'Show the voltage in colors',
  ownDone: 'Your own circuit board!',
  plugDone: 'Your circuit, ready to build!',
  allPlugged: 'All parts are connected',
  print: 'Print the plan',
  certificate: 'Certificate',
  yourName: 'Your name',
  printIt: 'Print',
  nameStays: 'Your name stays on this device.',
  problemsSolved: 'problems solved',
  starsWon: 'stars won',
  circuitsRepaired: 'circuits repaired',
  noNetwork: 'This needs a network connection.',
  badLink: 'This link does not work.',
  deeper: 'More details',
  pin: 'contact',
  pause: 'Pause',
  resume: 'Continue',
  slow: 'Slow motion',
  tape: 'The last few seconds',
  mute: 'Turn the sound off',
  unmute: 'Turn the sound on',
  bench: 'Table',
  xray: 'X-ray',
  sides: ['Top side', 'Bottom side'],
  hideParts: 'Hide the parts',
  plan: 'Schematic',
  hole: 'hole',
  sounds: 'Sounds',
  theme: 'Color theme',
  themes: { toy: 'Toy box', day: 'Daylight', night: 'Night' },
}

export const statusText = {
  empty: 'No battery',
  night: 'No sunlight',
  open: 'Open circuit',
  blocked: 'No electric current',
  closed: 'Closed circuit',
  stored: 'Using stored charge',
  measuring: 'Measuring',
  live: 'Disconnect the battery',
  blinking: 'Blinking',
  beeping: 'Beeping',
  clicking: 'Clicking',
  sounding: 'Tone',
  rattling: 'Switching too fast',
  short: 'Short circuit!',
  overload: 'Overload!',
  polarity: 'Capacitor is backwards!',
  unknown: 'This circuit cannot be calculated',
}

/** What a hint says about the next step, while a hand shows it. */
export const stepText = {
  take: 'You still need this part.',
  remove: 'This part does not belong here.',
  flip: 'Turn this part around.',
  turn: 'Rotate this part.',
  move: 'Move this part.',
  cut: 'This connection is wrong.',
  connect: 'Connect these two points.',
  leg: 'Move this leg.',
  draw: 'Draw this line.',
  again: 'This line is broken. Draw it again.',
  share: 'Legs in the same strip need no wire between them.',
  closer: 'Move or rotate parts, so that lines get shorter.',
  touch: 'Move this probe.',
  mode: 'Choose another letter on the multimeter.',
  larger: 'This part needs a larger value.',
  smaller: 'This part needs a smaller value.',
  left: 'Turn this knob to the left.',
  right: 'Turn this knob to the right.',
  test: 'It works. Press Test.',
  restart: 'Start over and try again.',
}

export const reasonText = {
  missing: 'There are still parts in the tray.',
  tooMany: 'It works, but less is enough.',
  short: 'Short circuit: the current goes straight from + to −.',
  polarity: 'The capacitor is connected backwards.',
  overload: 'Too much current. A resistor can limit it.',
  reversed: 'The LED is connected backwards.',
  gap: 'There is still a gap here.',
  blocked: 'The diode stops the current.',
  held: 'Another LED keeps the voltage too low for this one.',
  bypass: 'The electric current found another path.',
  tooDim: 'This light is too dim.',
  tooBright: 'This light is too bright.',
  tooShort: 'The light went out too soon.',
  staysOn: 'The light does not go out.',
  noBlink: 'The lamp does not blink.',
  tooFast: 'The lamp blinks too fast to see.',
  together: 'Both lamps are lit at the same time.',
  sameStrip: 'Two legs are in one metal strip, so they touch.',
  unconnected: 'Some pads are not connected yet.',
  touching: 'These copper lines must not touch.',
  loose: 'Something is not connected yet.',
  joined: 'Something is connected that must stay apart.',
  facing: 'A tilt switch points the wrong way.',
  crossed: 'C and E of the transistor are swapped.',
  backwards: 'The buzzer is connected backwards.',
  noisy: 'The buzzer must be silent here.',
  tooSoon: 'The buzzer beeps too soon.',
  tooQuiet: 'The buzzer is too quiet.',
  tooLoud: 'The buzzer is too loud.',
  noPulse: 'The buzzer does not beep on and off.',
  pulseFast: 'The beeps are too fast.',
  pulseSlow: 'The beeps are too slow. A smaller capacitor makes them faster.',
  mustRest: 'The speaker must be silent here.',
  onlyClicks: 'The speaker only clicks. It needs more pushes per second.',
  steady: 'A steady current makes no sound.',
  toneStops: 'The tone must not stop in between.',
  tooLow: 'This tone is too low.',
  tooHigh: 'This tone is too high.',
  oneTone: 'The tone always stays the same.',
  sirenSlow: 'The tone changes too rarely.',
  sirenFast: 'The tone changes too often.',
  turning: 'The motor must stand still here.',
  wrongWay: 'The motor turns the wrong way.',
  tooSlow: 'The motor gets too little current.',
  wrongMode: 'The multimeter is set to the wrong letter.',
  swapped: 'The two wires of the multimeter are swapped.',
  fewBars: 'One of the light bars is still dark.',
  manyBars: 'One of the light bars must stay dark.',
  minusLeg: 'The current must leave at the − leg.',
  readsLow: 'The multimeter shows too little.',
  readsHigh: 'The multimeter shows too much.',
  curveLow: 'The curve runs below the dashed line.',
  curveHigh: 'The curve runs above the dashed line.',
  noZigzag: 'The curve does not go up and down.',
  zigzagFast: 'The zigzag is too fast.',
  zigzagSlow: 'The zigzag is too slow.',
  around: 'On A, a multimeter is like a wire. The current takes it and skips the light.',
  live: 'The battery disturbs this measurement.',
  hidden: 'Something is broken inside. The multimeter can find it.',
  unknown: 'This circuit cannot be calculated.',
}

export const lightText = {
  dark: 'dark',
  lit: 'lit',
  dim: 'dim',
  bright: 'bright',
  fading: 'fades out',
  flash: 'flashes once',
  blink: 'blinks',
}

/** What to do before a circuit can become a circuit board. */
export const obstacleText = {
  loose: 'Connect some parts first.',
  noBattery: 'Connect a battery first.',
  batteries: 'A circuit board has room for one battery.',
  plugBatteries: 'A breadboard has room for two batteries.',
  relay: 'A relay does not fit on a breadboard.',
  hot: 'Something overheats. Repair that first.',
  tooBig: 'There are too many parts for one board.',
}

/** What to do before a circuit can become a task for a friend. */
export const taskText = {
  loose: 'Connect some parts first.',
  noBattery: 'Connect a battery first.',
  dull: 'Nothing lights up, moves or beeps yet.',
  tricky: 'There are no simple goals for this circuit.',
}

/** Each setting of a multimeter has its own way to connect it. */
export const meterText = {
  V: 'On V, it measures voltage. Connect it to both ends of a part.',
  A: 'On A, it measures current. Make it a part of the path.',
  Ω: 'On Ω, it measures resistance. Disconnect the battery first.',
}

/** The printed plan of a circuit board. */
export const printText = {
  title: 'My circuit board',
  plugTitle: 'My breadboard',
  plan: 'Tick what is in its place.',
  wire: 'Wire',
  any: 'The holes a to e in one column are connected, and so are f to j.',
  parts: 'Parts',
  above: 'Side with the parts',
  below: 'Other side, seen from below',
  ruler: 'Print at 100 %. This line must be 5 cm long.',
  holes: 'The holes are 2.54 mm apart, as on most prototyping boards.',
  legs: 'If the legs of a part do not reach its holes, connect them with short wires.',
  real: 'Real parts',
  safe: 'Use batteries only, never a wall socket. Disconnect the battery when something gets hot.',
  /** How a transistor and a chip stand on the breadboard, seen from the lower edge of the picture. */
  flatHere: 'flat side towards you',
  flatThere: 'flat side away from you',
  notchLeft: 'notch on the left',
  notchRight: 'notch on the right',
}

/** What to buy for each part, and how to tell its legs apart. */
export const realText = {
  battery: { buy: 'Three AA batteries in a holder.' },
  solar: { buy: 'A small solar panel for 5 V and about 160 mA.', legs: 'The red wire is +.' },
  lamp: { buy: 'A small bulb for 4.5 V and 0.3 A, with a socket.' },
  switch: { buy: 'A small slide switch.' },
  button: { buy: 'A push button for breadboards.', legs: 'If it has four legs, use two that are diagonally opposite.' },
  tilt: { buy: 'A ball tilt switch, for example SW-520D.', legs: 'The end with the legs is the one with the contacts.' },
  resistor: { buy: 'The colored bands show the value, as in the picture.' },
  potentiometer: { buy: 'A linear one with a knob.', legs: 'The leg in the middle is the contact that the knob moves.' },
  sensor: { buy: 'A light sensor (LDR), for example GL5528.' },
  thermistor: { buy: 'A heat sensor (NTC) with about 3.3 kΩ at 25 °C.' },
  diode: { buy: 'A 1N4001.', legs: 'The ring marks the end where the current leaves.' },
  led: { buy: 'An LED with 5 mm.', legs: 'The longer leg is +. The flat side of the rim marks −.' },
  display: { buy: 'One digit with a common cathode.', legs: 'Its legs are in another order, and it has no resistors inside. Follow its data sheet, and give every bar 220 Ω.' },
  buzzer: { buy: 'An active buzzer for 5 V.', legs: 'The longer leg is +.' },
  speaker: { buy: 'A small speaker with 50 Ω or more.' },
  motor: { buy: 'A small motor for 3 to 6 V.' },
  capacitor: { buy: 'An electrolytic capacitor for 10 V or more.', legs: 'The longer leg is +. The stripe marks −.' },
  relay: { buy: 'A relay for 5 V.', legs: 'Its legs are in other places. Follow the drawing on its case.' },
  transistor: { buy: 'A BC337.', legs: 'Look at the flat side, with the legs down. From left to right, they are C, B and E.' },
  timer: { buy: 'An NE555. It needs fresh batteries.', legs: 'A notch or a dot is next to leg 1. Seen from above, the numbers go around against the clock.' },
}

/** What a real circuit needs, although the picture works without it. */
export const cautionText = {
  spike: 'Put a diode across the motor or the relay, with its ring at the + side. It protects the transistor or the chip when the current stops.',
  weakTilt: 'A real tilt switch only carries about 20 mA. That is enough for an LED with 220 Ω, but not for a lamp, a motor or a relay.',
  hotResistor: 'A resistor with less than 100 Ω gets hot here. Buy one for 2 W.',
}

export const tintText = { red: '(red)', yellow: '(yellow)', green: '(green)', blue: '(blue)' }

export const soundText = { silent: 'silent', beeps: 'beeps', quiet: 'beeps quietly', loud: 'beeps loudly', pulses: 'beeps on and off' }

export const toneText = { silent: 'silent', low: 'low tone', middle: 'middle tone', high: 'high tone', siren: 'two tones in turn' }

export const turnText = { still: 'stands still', right: 'turns right', left: 'turns left' }

/** What a number display shows in a goal. */
export const showsText = (sign: string) => sign || lightText.dark

/** Where the knob of a potentiometer points in a goal. */
export const knobText = (knob: number) => (knob < 0.25 ? 'left' : knob > 0.75 ? 'right' : 'middle')

/** How everything leans in a goal. */
export const leanText = { left: 'leans left', level: 'stands straight', right: 'leans right' }

/** Which way round a battery is in a goal. */
export const turnedText = (turned: boolean) => (turned ? 'the wrong way around' : 'the right way around')

/** How much light falls on a light sensor in a goal. */
export const shineText = (shine: number) => (shine < 0.25 ? 'in the dark' : shine > 0.75 ? 'in bright light' : 'in dim light')

/** How hot it is at a heat sensor in a goal. */
export const heatText = (heat: number) => (heat < 0.15 ? 'ice-cold' : heat > 0.7 ? 'very hot' : 'warm')

interface Explanation {
  name: string
  /** What it is and how it works, for someone who has never heard of it. */
  what: string
  /** What to do with the small live circuit, and what that shows. */
  tryIt: string
  more: string
}

const explain = (name: string, what: string, tryIt: string, more: string): Explanation => ({ name, what, tryIt, more })

export const partText = {
  battery: explain(
    'Battery',
    'A battery pushes electricity through a circuit, from its + end back to its − end. This flow is called current. The moving dots show it.',
    'Choose two batteries. Together they push more current through the lamp, so it gets brighter.',
    'The strength of the push is called voltage and is measured in volts (V). One battery here has 4.5 V. Two batteries in a row have 9 V.',
  ),
  solar: explain(
    'Solar cell',
    'A solar cell turns light into electric current. More light makes more current. In the dark it makes none.',
    'Move the slider to the moon. The fan gets slower and stops.',
    'This one gives up to 160 mA, about half of what a lamp takes. Two cells side by side give twice the current. In the dark, a solar cell even lets some current back, so a diode keeps a full capacitor from emptying through it.',
  ),
  lamp: explain(
    'Lamp',
    'A lamp turns electric current into light. The current heats a very thin wire inside the bulb until the wire glows.',
    'Unscrew the bulb. This opens the circuit, so the current stops and the lamp goes dark.',
    'More current makes the wire hotter and the light brighter. The current can enter a lamp from either side.',
  ),
  switch: explain(
    'Switch',
    'A switch opens and closes a circuit. When it is open, there is a gap, and no current flows.',
    'Press the switch. The dots only move while it is closed.',
    'In a circuit with a single path, the switch can be anywhere. A gap at any point stops the current everywhere in that path.',
  ),
  button: explain(
    'Push button',
    'A push button closes a circuit only while you press it. When you let go, a spring pushes it up again and the circuit opens.',
    'Press the button and hold it. The lamp is lit until you let go.',
    'Doorbells, keyboards and game controllers use push buttons. A switch stays the way you leave it, but a push button always goes back.',
  ),
  resistor: explain(
    'Resistor',
    'A resistor makes it harder for the current to pass. So less current flows in the whole path.',
    'Press + to increase the resistance. Less current flows, so the lamp gets dimmer.',
    'Resistance is measured in ohms (Ω). A higher number means less current. The coloured bands on a resistor show this number.',
  ),
  potentiometer: explain(
    'Potentiometer',
    'A potentiometer is a resistor with a knob. The knob moves a metal contact along the resistor. The shorter the way through the resistor, the more current flows.',
    'Turn the knob to the right. The way through the resistor gets shorter, so the lamp gets brighter.',
    'The two outer contacts are the ends of the resistor. The third contact belongs to the knob. If you connect one end to + and the other end to −, the third contact can have any voltage in between. Volume knobs work this way. At the end of the resistor, nothing limits the current any more, so an LED still needs a resistor of its own.',
  ),
  sensor: explain(
    'Light sensor',
    'A light sensor is a resistor that reacts to light. In bright light, current passes through it easily. In the dark, almost no current passes through it.',
    'Move the slider to the moon. The sensor is in the dark now, so the LED goes out.',
    'In sunshine, this sensor has only 100 Ω. In the dark, it has 100 kΩ, which is 1000 times as much. A lamp needs more current than the sensor lets through, so a transistor must help. Street lights use a sensor like this to turn on when it gets dark. This part is also called a photoresistor or LDR.',
  ),
  thermistor: explain(
    'Heat sensor',
    'A heat sensor is a resistor that reacts to temperature. When it is hot, current passes through it easily. When it is cold, hardly any current passes through it.',
    'Move the slider to the flame. The sensor gets hot, so the LED lights up.',
    'At 0 °C, this sensor has 10 kΩ. At 100 °C, it has only 100 Ω. A transistor can turn this difference into a fan or an alarm that starts by itself. Fridges, ovens and phones measure their temperature this way. This part is also called a thermistor or NTC.',
  ),
  diode: explain(
    'Diode',
    'A diode lets current through in only one direction. The arrow on it shows this direction.',
    'Turn the diode around. Now it blocks the current, and the lamp goes dark.',
    'The stripe marks the end where the current leaves. A diode uses about 0.7 V for itself, so a lamp behind it gets a little dimmer. Many devices contain a diode, so that a battery inserted the wrong way around does no harm. An LED is a diode that glows.',
  ),
  led: explain(
    'LED',
    'An LED is a small light that needs very little current. Current can pass through it in only one direction.',
    'Turn the LED around. Now it blocks the current and stays dark.',
    'The + leg of the LED must face the + side of the battery. An LED also needs a resistor in its path. Without one, too much current flows and destroys the LED. The color decides how much voltage it needs: about 2 V for red and about 3 V for blue.',
  ),
  display: explain(
    'Number display',
    'A number display has seven light bars. Every bar is an LED with its own leg, and together they form a digit.',
    'Press + to count. Each digit lights up other bars.',
    'The letters from a to g tell which leg belongs to which bar. The current of all bars leaves at the − leg. In this display, every LED has a small resistor inside. Clocks, scales and ovens show their numbers this way.',
  ),
  buzzer: explain(
    'Buzzer',
    'A buzzer turns electric current into sound. Current can enter it only at the + mark.',
    'Close the switch to hear it. Then turn the buzzer around. Now it stays silent.',
    'Inside the buzzer, a small plate moves back and forth very fast. This makes the air vibrate, and you hear a tone. A buzzer needs much less current than a lamp. With a resistor in its path, it gets quieter. Unlike an LED, it does not need a resistor to survive.',
  ),
  speaker: explain(
    'Speaker',
    'A speaker moves its cone when the current through it changes. One change makes a click. Many quick changes make a tone.',
    'Press + and −. More resistance makes the chip switch more slowly, so the tone gets lower.',
    'Inside the speaker, a coil sits next to a magnet. Current makes the coil move, and the cone pushes the air. While the current stays the same, the cone stands still and you hear nothing. The number of pushes per second is measured in hertz (Hz). A person can hear tones from about 20 Hz to 20 000 Hz. A buzzer makes its own tone, but a speaker needs something that switches quickly.',
  ),
  motor: explain(
    'Motor',
    'A motor turns electric current into movement. The direction of the current decides whether it turns right or left.',
    'Turn the motor around. The current now enters it from the other side, so it turns the other way.',
    'Inside the motor, current makes a coil magnetic, and fixed magnets push that coil around. A higher voltage makes the motor faster. When the current enters at the + mark, the motor turns right.',
  ),
  capacitor: explain(
    'Capacitor',
    'A capacitor stores electric charge. It fills up while the battery is connected. When the battery is switched off, the capacitor gives the charge back.',
    'Open the switch. The LED keeps glowing until the capacitor is empty. The green bar shows how much charge is left.',
    'The size of a capacitor is measured in microfarads (µF). A larger one stores more charge. When a capacitor is full, current stops flowing into it. The striped end is −. Connecting a capacitor backwards destroys it.',
  ),
  tilt: explain(
    'Tilt switch',
    'A metal ball rolls inside a small tube. When the end with the two contacts is low enough, the ball rests on them and closes the circuit.',
    'Move the slider. Everything leans, the ball rolls down, and the lamp lights up.',
    'How the tube lies decides when it closes. Turned around, it closes on the other side. Standing upright with its contacts at the bottom, it is closed until it falls over. Real ones turn off a heater that falls over, or notice when somebody moves a bicycle. On a phone, press the button with the phone, and lean the phone itself.',
  ),
  relay: explain(
    'Relay',
    'A relay is a switch that is moved by a magnet instead of a finger. Current in the coil makes the coil magnetic, and the magnet pulls the lever down.',
    'Press the switch. Current flows through the coil, the lever moves, and the lamp lights up.',
    'The lever always touches one of two contacts. While there is current in the coil, it touches the lower contact. Without current, a spring moves it back to the upper contact.',
  ),
  transistor: explain(
    'Transistor',
    'A transistor is a switch that is controlled by a small current. While this current flows into B, a much larger current can pass from C to E.',
    'Press the switch. Only a small current flows through it, but the lamp gets a large one.',
    'The legs are called collector (C), base (B) and emitter (E). The current into C can be 200 times the current into B. The base needs a resistor in its path. Without one, too much current flows and destroys the transistor. A computer chip contains billions of tiny transistors.',
  ),
  timer: explain(
    'Timer chip',
    'A timer chip watches how full a capacitor is. When the capacitor is almost empty, the chip switches its out leg on. When it is almost full, the chip switches it off.',
    'Press + and −. More resistance fills the capacitor more slowly, so the LED blinks more slowly.',
    'The start leg turns the chip on below one third of the voltage. The stop leg turns it off above two thirds. While the chip is off, the empty leg lets charge flow to −. The reset leg stops the chip when you connect it to −. A real chip only has numbers, from 1 at the − leg to 8 at the + leg. Its name is 555, and many hundreds of transistors fit on it.',
  ),
  meter: explain(
    'Multimeter',
    'A multimeter shows what nobody can see: voltage, current and resistance. Its knob decides which of them.',
    'Press V, A and Ω.',
    'Voltage is the push of the battery, measured in volts (V). Current is measured in amperes (A). One ampere is 1000 milliamperes (mA). A minus sign means that the two wires are swapped. On A, the multimeter is like a plain wire, so connecting it directly from + to − is a short circuit. On Ω, it sends its own small current through the part. OL means that this current finds no path. Err means that a battery disturbs the measurement. On a circuit board, the two probes touch the pads.',
  ),
  wire: explain(
    'Wire',
    'A wire is a metal path for electric current. It connects two parts, so current can pass from one to the other.',
    'Cut the marked wire. The circuit is open now, so the lamp goes dark.',
    'Drag from one contact to another to add a wire. Double-click a wire to cut it. If a wire connects + directly to −, far too much current flows and the battery overheats. This is a short circuit.',
  ),
  volts: explain(
    'Voltage',
    'Voltage is the push that moves the current. Here, each wire has the color of its voltage, from dark at − to yellow at +.',
    'Turn the knob. The color changes only where a part is in the way. Along a wire, it stays the same.',
    'Voltage is measured in volts (V), always between two points. Here, the second point is the − end of the battery. A lamp shines when its two wires have different colors. If both have the same color, nothing pushes a current through it. A gray wire is not connected to a battery.',
  ),
  board: explain(
    'Breadboard',
    'A breadboard is a plate full of holes for building circuits. Metal strips are hidden under the holes. Legs that are plugged into the same strip are connected.',
    'Press the eye to hide or show the metal strips.',
    'Each column of five holes has one strip. The gap in the middle separates the upper columns from the lower columns. The + row and the − row each have one long strip. Only one leg fits into each hole.',
  ),
  pcb: explain(
    'Circuit board',
    'A circuit board is a plate with thin copper lines on it. The lines replace the wires. Each leg of a part is fixed to a round copper pad.',
    'Press the eye to hide the parts. Now you can follow the copper lines.',
    'Almost every electronic device contains a circuit board. Lines that touch are connected, so other lines must stay apart. Many boards have lines on both sides. The metal inside each pad connects the two sides.',
  ),
}

/** Names of the contacts of parts with more than two, in pin order. */
export const pinNames: { [type: string]: string[] | undefined } = {
  relay: ['coil 1', 'coil 2', 'lever', 'upper', 'lower'],
  transistor: ['C', 'B', 'E'],
  potentiometer: ['left', 'middle', 'right'],
  diode: ['in', 'out'],
  display: ['e', 'd', '−', 'c', 'b', 'a', 'f', 'g'],
  timer: ['−', 'start', 'out', 'reset', 'tune', 'stop', 'empty', '+'],
}

export type InfoTopic = keyof typeof partText
