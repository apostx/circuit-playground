import type { Circuit, Part, PartType, Pin, Rotation, Wire } from '../circuit/types'
import { removeWire, toggleBulb, toggleSwitch } from '../circuit/edit'
import { end, hole } from '../circuit/holes'
import type { InfoTopic, Text } from '../i18n'
import { judge, watch, type Light, type Row } from './evaluate'

export type Hint =
  | { kind: 'connect'; from: [string, Pin]; to: [string, Pin] }
  | { kind: 'tray' }
  | { kind: 'wire'; id: string }
  /** On a breadboard: from one hole to another, for a leg or a new wire. */
  | { kind: 'plug'; from: string; to: string }

interface LevelBase {
  id: string
  title: Text
  /** At most one short sentence. The goal itself is shown in pictures. */
  task: Text
  /** What the learner just saw, shown after success. */
  learned: Text
  start: Circuit
  /** Part explained before the first try, because it appears here for the first time. */
  introduces?: InfoTopic
  hint?: Hint
}

export interface BuildLevel extends LevelBase {
  kind: 'build'
  /** Everything the learner may use, including the parts already on the bench. */
  stock: Partial<Record<PartType, number>>
  rows: Row[]
  /** Schematic to build from. */
  plan?: Circuit
}

/** Guess first, then watch it happen. The right answer comes from the simulator. */
export interface PredictLevel extends LevelBase {
  kind: 'predict'
  event: { kind: 'cut'; wire: string } | { kind: 'unscrew'; lamp: string } | { kind: 'close'; switch: string }
  /** Lamp the question is about. */
  watch: string
  /** Possible answers. Bright, dim or dark when left out. */
  guesses?: Light[]
}

export const GUESSES: Light[] = ['bright', 'dim', 'dark']

/** The circuit after the event of a prediction level. */
export const afterEvent = ({ start, event }: PredictLevel): Circuit =>
  event.kind === 'cut' ? removeWire(start, event.wire)
    : event.kind === 'unscrew' ? toggleBulb(start, event.lamp) : toggleSwitch(start, event.switch)

/** What the watched lamp does once the event has happened. */
export function outcome(level: PredictLevel): Light | undefined {
  const [, after] = watch([{ circuit: level.start, seconds: 1 }, { circuit: afterEvent(level), seconds: 2 }])
  return (level.guesses ?? GUESSES).find((guess) => judge(after, level.watch, guess) === null)
}

export type Level = BuildLevel | PredictLevel

export interface Chapter {
  title: Text
  levels: Level[]
}

const t = (hu: string, en: string): Text => ({ hu, en })

const part = (id: string, type: PartType, x: number, y: number, rot: Rotation = 0, extra: Partial<Part> = {}): Part => ({
  id, type, x, y, rot, ...extra,
})

/** Wires written as "b1.0 l1.0": pin 0 of b1 to pin 0 of l1. */
export function wires(...list: string[]): Wire[] {
  return list.map((entry, i) => {
    const [a, b] = entry.split(' ').map((end) => {
      const [id, pin] = end.split('.')
      return { part: id, pin: Number(pin) as Pin }
    })
    return { id: `w${i + 1}`, a, b, color: i % 5 }
  })
}

/** Jumper wires on a breadboard, written as "+3 a5": from the plus rail in column 3 to row a in column 5. */
export function jumpers(...list: string[]): Wire[] {
  return list.map((entry, i) => {
    const [a, b] = entry.split(' ').map((name) => end(hole(name)))
    return { id: `w${i + 1}`, a, b, color: i % 5 }
  })
}

/** Plugs parts into a breadboard. Each entry names the holes of one part, in the order of the parts. */
export const board = (parts: Part[], holes: string[], ...list: string[]): Circuit => ({
  parts: parts.map((p, i) => ({ ...p, holes: holes[i].split(' ').map(hole) })),
  wires: jumpers(...list),
  board: true,
})

const battery = part('b1', 'battery', -200, 0, 90)
const lampRight = part('l1', 'lamp', 200, 0, 90)

const onOff: Row[] = [
  { switches: [false], lamps: ['dark'] },
  { switches: [true], lamps: ['lit'] },
]

export const chapters: Chapter[] = [
  {
    title: t('A kör', 'The loop'),
    levels: [
      {
        kind: 'build',
        id: 'first-light',
        title: t('Gyújts fényt!', 'Light it up!'),
        task: t('Zárd be a kört.', 'Close the loop.'),
        learned: t('Zárt körben folyik az áram.', 'Current flows in a closed loop.'),
        start: { parts: [battery, lampRight], wires: wires('b1.0 l1.0') },
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
        hint: { kind: 'connect', from: ['b1', 1], to: ['l1', 1] },
      },
      {
        kind: 'build',
        id: 'full-loop',
        title: t('Oda és vissza', 'There and back'),
        task: t('Most te kösd be az egészet.', 'Now wire it all yourself.'),
        learned: t('Az áramnak oda és vissza is kell út.', 'Current needs a way out and a way back.'),
        start: { parts: [battery, part('l1', 'lamp', 100, -140)], wires: [] },
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
      },
      {
        kind: 'predict',
        id: 'what-if-cut',
        title: t('Mi lesz, ha…?', 'What if…?'),
        task: t('Elvágjuk ezt a vezetéket.', 'We cut this wire.'),
        learned: t('Bárhol szakad meg a kör, a lámpa elalszik.', 'Break the loop anywhere and the lamp goes out.'),
        start: { parts: [battery, lampRight], wires: wires('b1.0 l1.0', 'l1.1 b1.1') },
        event: { kind: 'cut', wire: 'w2' },
        watch: 'l1',
      },
      {
        kind: 'build',
        id: 'short-circuit',
        title: t('Forró elem', 'Hot battery'),
        task: t('Melyik vezeték a hibás?', 'Which wire is wrong?'),
        learned: t('Rövidzár: az áram kikerülte a lámpát.', 'Short circuit: the current skipped the lamp.'),
        start: { parts: [battery, lampRight], wires: wires('b1.0 l1.0', 'l1.1 b1.1', 'l1.0 l1.1') },
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
        hint: { kind: 'wire', id: 'w3' },
      },
    ],
  },
  {
    title: t('Kapcsoló', 'Switches'),
    levels: [
      {
        kind: 'build',
        id: 'switch',
        title: t('Ki-be', 'On and off'),
        task: t('Kapcsolóval irányítsd a lámpát.', 'Control the lamp with a switch.'),
        learned: t('A kapcsoló nyitja és zárja a kört.', 'A switch opens and closes the loop.'),
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, switch: 1 },
        rows: onOff,
        introduces: 'switch',
        hint: { kind: 'tray' },
      },
      {
        kind: 'build',
        id: 'bypass',
        title: t('Makacs lámpa', 'Stubborn lamp'),
        task: t('Nem alszik el. Miért?', 'It won’t turn off. Why?'),
        learned: t('Az áram a kapcsoló mellett is átjutott.', 'The current had a way around the switch.'),
        start: {
          parts: [battery, part('s1', 'switch', 0, -140, 0, { closed: false }), lampRight],
          wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1', 's1.0 s1.1'),
        },
        stock: { battery: 1, lamp: 1, switch: 1 },
        rows: onOff,
      },
      {
        kind: 'build',
        id: 'both',
        title: t('Csak együtt', 'Only together'),
        task: t('Csak két zárt kapcsolóval égjen.', 'Lit only when both are closed.'),
        learned: t('Egymás után kötve mindkettő kell.', 'One after the other: both are needed.'),
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, switch: 2 },
        rows: [
          { switches: [false, false], lamps: ['dark'] },
          { switches: [true, false], lamps: ['dark'] },
          { switches: [false, true], lamps: ['dark'] },
          { switches: [true, true], lamps: ['lit'] },
        ],
      },
      {
        kind: 'build',
        id: 'either',
        title: t('Bármelyik', 'Either one'),
        task: t('Bármelyik kapcsoló gyújtsa meg.', 'Any switch should light it.'),
        learned: t('Egymás mellé kötve egy is elég.', 'Side by side: one is enough.'),
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, switch: 2 },
        rows: [
          { switches: [false, false], lamps: ['dark'] },
          { switches: [true, false], lamps: ['lit'] },
          { switches: [false, true], lamps: ['lit'] },
          { switches: [true, true], lamps: ['lit'] },
        ],
      },
    ],
  },
  {
    title: t('Két lámpa', 'Two lamps'),
    levels: [
      {
        kind: 'predict',
        id: 'what-if-unscrew',
        title: t('Mi lesz, ha…?', 'What if…?'),
        task: t('Kicsavarjuk az 1-es izzót.', 'We unscrew bulb 1.'),
        learned: t('Sorban kötve egy úton osztoznak.', 'In series they share a single path.'),
        start: {
          parts: [battery, part('l1', 'lamp', 20, -140), part('l2', 'lamp', 200, 0, 90)],
          wires: wires('b1.0 l1.0', 'l1.1 l2.0', 'l2.1 b1.1'),
        },
        event: { kind: 'unscrew', lamp: 'l1' },
        watch: 'l2',
      },
      {
        kind: 'build',
        id: 'parallel',
        title: t('Teljes fény', 'Full brightness'),
        task: t('Égjenek fényesen, egymás nélkül is.', 'Both bright, even without each other.'),
        learned: t('Párhuzamosan mindkettőnek saját útja van.', 'In parallel each has its own path.'),
        start: { parts: [battery, part('l1', 'lamp', 20, 0, 90), part('l2', 'lamp', 200, 0, 90)], wires: [] },
        stock: { battery: 1, lamp: 2 },
        rows: [
          { lamps: ['bright', 'bright'] },
          { out: [0], lamps: [null, 'bright'] },
          { out: [1], lamps: ['bright', null] },
        ],
      },
      {
        kind: 'build',
        id: 'own-switch',
        title: t('Külön-külön', 'One each'),
        task: t('Minden lámpának saját kapcsoló.', 'Every lamp gets its own switch.'),
        learned: t('Külön út, külön kapcsoló.', 'Own path, own switch.'),
        start: { parts: [battery, part('l1', 'lamp', 200, -120), part('l2', 'lamp', 200, 20)], wires: [] },
        stock: { battery: 1, lamp: 2, switch: 2 },
        rows: [
          { switches: [false, false], lamps: ['dark', 'dark'] },
          { switches: [true, false], lamps: ['lit', 'dark'] },
          { switches: [false, true], lamps: ['dark', 'lit'] },
          { switches: [true, true], lamps: ['lit', 'lit'] },
        ],
      },
      {
        kind: 'build',
        id: 'main-switch',
        title: t('Főkapcsoló', 'Main switch'),
        task: t('Az egyik kapcsoló mindent lekapcsol.', 'One switch turns everything off.'),
        learned: t('A közös út kapcsolója mindent irányít.', 'A switch on the shared path rules them all.'),
        start: { parts: [battery, part('l1', 'lamp', 200, -120), part('l2', 'lamp', 200, 20)], wires: [] },
        stock: { battery: 1, lamp: 2, switch: 2 },
        rows: [
          { switches: [false, false], lamps: ['dark', 'dark'] },
          { switches: [true, false], lamps: ['lit', 'dark'] },
          { switches: [false, true], lamps: ['dark', 'dark'] },
          { switches: [true, true], lamps: ['lit', 'lit'] },
        ],
      },
    ],
  },
  {
    title: t('Ellenállás és LED', 'Resistors and LEDs'),
    levels: [
      {
        kind: 'build',
        id: 'dimmer',
        title: t('Félhomály', 'Dim light'),
        task: t('Égjen a lámpa, de halványan.', 'Lit, but only dimly.'),
        learned: t('Az ellenállás csökkenti az áramot.', 'A resistor reduces the current.'),
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, resistor: 1 },
        rows: [{ lamps: ['dim'] }],
        introduces: 'resistor',
        hint: { kind: 'tray' },
      },
      {
        kind: 'build',
        id: 'one-way',
        title: t('Egyirányú út', 'One-way street'),
        task: t('Miért sötét a LED?', 'Why is the LED dark?'),
        learned: t('A LED csak egy irányba vezet.', 'An LED conducts one way only.'),
        start: {
          parts: [battery, part('r1', 'resistor', 0, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 270)],
          wires: wires('b1.0 r1.0', 'r1.1 d1.1', 'd1.0 b1.1'),
        },
        stock: { battery: 1, resistor: 1, led: 1 },
        rows: [{ leds: ['lit'] }],
        introduces: 'led',
      },
      {
        kind: 'build',
        id: 'save-led',
        title: t('Mentsd meg!', 'Save it!'),
        task: t('A LED túl sok áramot kap.', 'The LED gets too much current.'),
        learned: t('Az ellenállás megvédi a LED-\u2060et.', 'The resistor protects the LED.'),
        start: {
          parts: [battery, part('d1', 'led', 200, 0, 90)],
          wires: wires('b1.0 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, resistor: 1, led: 1 },
        rows: [{ leds: ['lit'] }],
        hint: { kind: 'tray' },
      },
      {
        kind: 'build',
        id: 'night-light',
        title: t('Éjjeli fény', 'Night light'),
        task: t('Halvány vagy fényes: te kapcsolod.', 'Dim or bright: you switch it.'),
        learned: t('Zárt kapcsolónál az áram kikerüli az ellenállást.', 'With the switch closed, current skips the resistor.'),
        start: { parts: [battery, lampRight], wires: wires('l1.1 b1.1') },
        stock: { battery: 1, lamp: 1, switch: 1, resistor: 1 },
        rows: [
          { switches: [false], lamps: ['dim'] },
          { switches: [true], lamps: ['bright'] },
        ],
      },
    ],
  },
  {
    title: t('Kondenzátor', 'Capacitors'),
    levels: [
      {
        kind: 'build',
        id: 'afterglow',
        title: t('Utófény', 'Afterglow'),
        task: t('Lekapcsolás után még világítson.', 'Keep it glowing after switch-off.'),
        learned: t('A kondenzátor töltést gyűjt, aztán visszaadja.', 'A capacitor stores charge and gives it back.'),
        start: {
          parts: [
            battery, part('s1', 'switch', -80, -140, 0, { closed: true }),
            part('r1', 'resistor', 100, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90),
          ],
          wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, resistor: 1, led: 1, capacitor: 1 },
        rows: [
          { switches: [true], leds: ['lit'], seconds: 1.6 },
          { switches: [false], leds: ['fading'] },
        ],
        introduces: 'capacitor',
        hint: { kind: 'tray' },
      },
      {
        kind: 'build',
        id: 'longer',
        title: t('Még tovább!', 'Longer!'),
        task: t('Világítson 2 másodpercig egyedül.', 'Glow for 2 seconds on its own.'),
        learned: t('Nagyobb kondenzátor, több töltés.', 'Bigger capacitor, more charge.'),
        start: {
          parts: [
            battery, part('s1', 'switch', -80, -140, 0, { closed: true }), part('c1', 'capacitor', 0, 0, 90, { uf: 470 }),
            part('r1', 'resistor', 100, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90),
          ],
          wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 's1.1 c1.0', 'c1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, resistor: 1, led: 1, capacitor: 1 },
        rows: [
          { switches: [true], leds: ['lit'], seconds: 1.6 },
          { switches: [false], leds: ['fading'], glow: 2 },
        ],
      },
      {
        kind: 'predict',
        id: 'what-if-full',
        title: t('Mi lesz, ha…?', 'What if…?'),
        task: t('Zárjuk a kapcsolót.', 'We close the switch.'),
        learned: t('Ha megtelt, nem enged át több áramot.', 'Once full, it lets no more current through.'),
        start: {
          parts: [
            battery, part('s1', 'switch', -80, -140, 0, { closed: false }),
            part('c1', 'capacitor', 100, -140, 0, { uf: 10000 }), lampRight,
          ],
          wires: wires('b1.0 s1.0', 's1.1 c1.0', 'c1.1 l1.0', 'l1.1 b1.1'),
        },
        event: { kind: 'close', switch: 's1' },
        watch: 'l1',
        guesses: ['bright', 'flash', 'dark'],
      },
      {
        kind: 'build',
        id: 'camera-flash',
        title: t('Vaku', 'Camera flash'),
        task: t('Egyik kapcsoló tölt, a másik villant.', 'One switch charges, the other flashes.'),
        learned: t('A töltés megvárja, amíg kell.', 'The charge waits until you need it.'),
        start: { parts: [battery, part('c1', 'capacitor', 0, 0, 90, { uf: 10000 }), lampRight], wires: wires('c1.1 b1.1', 'l1.1 c1.1') },
        stock: { battery: 1, lamp: 1, switch: 2, capacitor: 1 },
        rows: [
          { switches: [true, false], lamps: ['dark'] },
          { switches: [false, true], lamps: ['flash'] },
          { switches: [true, false], lamps: ['dark'] },
          { switches: [false, true], lamps: ['flash'] },
        ],
      },
    ],
  },
  {
    title: t('Relé és villogó', 'Relays and blinkers'),
    levels: [
      {
        kind: 'build',
        id: 'inverse',
        title: t('Fordítva', 'Backwards'),
        task: t('Zárt kapcsolónál aludjon ki.', 'Closing the switch turns it off.'),
        learned: t('A mágnes elhúzta a kart a lámpától.', 'The magnet pulled the lever off the lamp.'),
        start: {
          parts: [battery, part('s1', 'switch', -60, 120, 180, { closed: false }), part('k1', 'relay', 0, -60), lampRight],
          wires: wires('b1.1 s1.1', 's1.0 k1.1', 'b1.0 k1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, relay: 1, lamp: 1 },
        rows: [
          { switches: [false], lamps: ['bright'] },
          { switches: [true], lamps: ['dark'] },
        ],
        introduces: 'relay',
      },
      {
        kind: 'build',
        id: 'changeover',
        title: t('Ide vagy oda', 'This or that'),
        task: t('Mindig csak az egyik lámpa égjen.', 'Only one lamp lit at a time.'),
        learned: t('A relé karja két út között vált.', 'The relay lever picks one of two paths.'),
        start: {
          parts: [
            battery, part('s1', 'switch', -60, 120, 180, { closed: false }), part('k1', 'relay', 0, -60),
            part('l1', 'lamp', 220, -120), part('l2', 'lamp', 220, 20),
          ],
          wires: wires('b1.1 s1.1', 's1.0 k1.1', 'b1.0 k1.0'),
        },
        stock: { battery: 1, switch: 1, relay: 1, lamp: 2 },
        rows: [
          { switches: [false], lamps: ['bright', 'dark'] },
          { switches: [true], lamps: ['dark', 'bright'] },
        ],
      },
      {
        kind: 'build',
        id: 'blinker',
        title: t('Villogó', 'Blinker'),
        task: t('A relé berreg. Lassítsd le!', 'The relay rattles. Slow it down!'),
        learned: t('A kondenzátor egy ideig még tartja a mágnest.', 'The capacitor keeps the magnet on a bit longer.'),
        start: {
          parts: [battery, part('k1', 'relay', -40, -80), part('r1', 'resistor', 120, -80, 90, { ohms: 22 }), part('l1', 'lamp', 240, 20, 90)],
          wires: wires('b1.0 k1.2', 'k1.3 r1.0', 'r1.1 k1.1', 'k1.0 b1.1', 'k1.4 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, relay: 1, resistor: 1, lamp: 1, capacitor: 1 },
        rows: [{ lamps: ['blink'] }],
        hint: { kind: 'tray' },
      },
      {
        kind: 'build',
        id: 'crossing',
        title: t('Vasúti lámpa', 'Railway lights'),
        task: t('Villogjanak felváltva!', 'Make them take turns!'),
        learned: t('Áramkört építettél, ami magától dolgozik!', 'You built a circuit that runs by itself!'),
        start: {
          parts: [
            battery, part('k1', 'relay', -40, -80), part('r1', 'resistor', 120, -80, 90, { ohms: 22 }),
            part('c1', 'capacitor', -40, 60, 180, { uf: 10000 }), part('l1', 'lamp', 260, -100, 90), part('l2', 'lamp', 260, 60, 90),
          ],
          wires: wires('b1.0 k1.2', 'k1.3 r1.0', 'r1.1 k1.1', 'k1.0 b1.1', 'k1.1 c1.0', 'c1.1 b1.1'),
        },
        stock: { battery: 1, relay: 1, resistor: 1, lamp: 2, capacitor: 1 },
        rows: [{ lamps: ['blink', 'blink'], alternate: true }],
      },
    ],
  },
  {
    title: t('Próbapanel', 'Breadboard'),
    levels: [
      {
        kind: 'build',
        id: 'strips',
        title: t('Rejtett sínek', 'Hidden strips'),
        task: t('Tedd a lábat a jó oszlopba.', 'Put the leg in the right column.'),
        learned: t('Egy oszlop öt lyuka össze van kötve.', 'The five holes of a column are joined.'),
        start: board([battery, lampRight], ['a4 a10', 'd4 d9']),
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
        introduces: 'board',
        hint: { kind: 'plug', from: 'd9', to: 'd10' },
      },
      {
        kind: 'build',
        id: 'rails',
        title: t('Végig a szélén', 'Along the edge'),
        task: t('Húzz két vezetéket a sínekhez.', 'Run two wires to the rails.'),
        learned: t('A szélső sín végig össze van kötve.', 'A rail is joined all the way along.'),
        start: board([battery, lampRight], ['+1 -1', 'c7 c10']),
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
        hint: { kind: 'plug', from: '+7', to: 'a7' },
      },
      {
        kind: 'build',
        id: 'same-column',
        title: t('Eltűnt fény', 'Lost light'),
        task: t('Miért sötét a lámpa?', 'Why is the lamp dark?'),
        learned: t('Egy oszlopban a két láb összeér.', 'In one column the two legs touch.'),
        start: board([battery, lampRight], ['+1 -1', 'c6 d6'], '+6 a6', '-10 a10'),
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
      },
      {
        kind: 'build',
        id: 'trench',
        title: t('Az árok', 'The trench'),
        task: t('Juttasd át az áramot az árkon.', 'Get the current across the trench.'),
        learned: t('Az árok kettévágja az oszlopokat.', 'The trench cuts every column in two.'),
        start: board([battery, lampRight], ['+1 -1', 'h6 h10'], '+6 a6', '-10 a10'),
        stock: { battery: 1, lamp: 1 },
        rows: [{ lamps: ['lit'] }],
      },
    ],
  },
  {
    title: t('Rajzból panelre', 'From drawing to board'),
    levels: [
      {
        kind: 'build',
        id: 'board-led',
        title: t('Első rajz', 'First drawing'),
        task: t('Építsd meg a rajz alapján.', 'Build it from the drawing.'),
        learned: t('Ugyanaz az áramkör, más formában.', 'The same circuit in another shape.'),
        start: board([battery], ['+1 -1']),
        plan: {
          parts: [battery, part('r1', 'resistor', 0, -140, 0, { ohms: 220 }), part('d1', 'led', 200, 0, 90)],
          wires: wires('b1.0 r1.0', 'r1.1 d1.0', 'd1.1 b1.1'),
        },
        stock: { battery: 1, resistor: 1, led: 1 },
        rows: [{ leds: ['lit'] }],
      },
      {
        kind: 'build',
        id: 'board-switch',
        title: t('Kapcsoló a panelen', 'Switch on board'),
        task: t('Kövesd a rajzot.', 'Follow the drawing.'),
        learned: t('A rajz azt mutatja, mi mivel ér össze.', 'A drawing shows what touches what.'),
        start: board([battery], ['+1 -1']),
        plan: {
          parts: [battery, part('s1', 'switch', 0, -140, 0, { closed: false }), lampRight],
          wires: wires('b1.0 s1.0', 's1.1 l1.0', 'l1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, lamp: 1 },
        rows: onOff,
      },
      {
        kind: 'build',
        id: 'board-parallel',
        title: t('Két út', 'Two paths'),
        task: t('Égjenek egymás nélkül is.', 'Each lit without the other.'),
        learned: t('Egy sínről sok út indulhat.', 'Many paths can start from one rail.'),
        start: board([battery], ['+1 -1']),
        plan: {
          parts: [battery, part('l1', 'lamp', 20, 0, 90), part('l2', 'lamp', 200, 0, 90)],
          wires: wires('b1.0 l1.0', 'l1.0 l2.0', 'l1.1 b1.1', 'l2.1 l1.1'),
        },
        stock: { battery: 1, lamp: 2 },
        rows: [
          { lamps: ['bright', 'bright'] },
          { out: [0], lamps: [null, 'bright'] },
          { out: [1], lamps: ['bright', null] },
        ],
      },
      {
        kind: 'build',
        id: 'board-afterglow',
        title: t('Mestermű', 'Masterpiece'),
        task: t('Utófény a panelen.', 'Afterglow on the board.'),
        learned: t('Rajzból működő áramkört építettél!', 'You turned a drawing into a circuit!'),
        start: board([battery], ['+1 -1']),
        plan: {
          parts: [
            battery, part('s1', 'switch', -80, -140, 0, { closed: false }), part('r1', 'resistor', 100, -140, 0, { ohms: 220 }),
            part('d1', 'led', 200, 0, 90), part('c1', 'capacitor', 0, 0, 90, { uf: 4700 }),
          ],
          wires: wires('b1.0 s1.0', 's1.1 r1.0', 'r1.1 d1.0', 'd1.1 b1.1', 's1.1 c1.0', 'c1.1 b1.1'),
        },
        stock: { battery: 1, switch: 1, resistor: 1, led: 1, capacitor: 1 },
        rows: [
          { switches: [true], leds: ['lit'], seconds: 1.6 },
          { switches: [false], leds: ['fading'] },
        ],
      },
    ],
  },
]

export const levels: Level[] = chapters.flatMap((c) => c.levels)

export const stockLeft = (level: BuildLevel, circuit: Circuit, type: PartType) =>
  (level.stock[type] ?? 0) - circuit.parts.filter((p) => p.type === type).length

/** A goal with no switches or bulbs to operate is met the moment the light is right. */
export const hasStates = (rows: Row[]) => rows.length > 1
