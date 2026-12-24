import type { Circuit, Part, PartType, Pin, Rotation, Wire } from '../circuit/types'
import type { Text } from '../i18n'
import type { Row } from './evaluate'

export type Hint =
  | { kind: 'connect'; from: [string, Pin]; to: [string, Pin] }
  | { kind: 'tray' }
  | { kind: 'wire'; id: string }

interface LevelBase {
  id: string
  title: Text
  /** At most one short sentence. The goal itself is shown in pictures. */
  task: Text
  /** What the learner just saw, shown after success. */
  learned: Text
  start: Circuit
  /** Part explained before the first try, because it appears here for the first time. */
  introduces?: PartType
  hint?: Hint
}

export interface BuildLevel extends LevelBase {
  kind: 'build'
  /** Everything the learner may use, including the parts already on the bench. */
  stock: Partial<Record<PartType, number>>
  rows: Row[]
}

/** Guess first, then watch it happen. The right answer comes from the simulator. */
export interface PredictLevel extends LevelBase {
  kind: 'predict'
  event: { kind: 'cut'; wire: string } | { kind: 'unscrew'; lamp: string }
  /** Lamp the question is about. */
  watch: string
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
]

export const levels: Level[] = chapters.flatMap((c) => c.levels)

export const stockLeft = (level: BuildLevel, circuit: Circuit, type: PartType) =>
  (level.stock[type] ?? 0) - circuit.parts.filter((p) => p.type === type).length

/** A goal with no switches or bulbs to operate is met the moment the light is right. */
export const hasStates = (rows: Row[]) => rows.length > 1
