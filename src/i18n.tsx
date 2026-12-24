import { createContext, use } from 'react'

export type Lang = 'hu' | 'en'
export type Text = Record<Lang, string>

export const LangContext = createContext<Lang>('hu')

/** Picks the current language out of a `{ hu, en }` pair. */
export function useText(): (text: Text) => string {
  const lang = use(LangContext)
  return (text) => text[lang]
}

const t = (hu: string, en: string): Text => ({ hu, en })

export const ui = {
  play: t('Szabad játék', 'Free play'),
  parts: t('Alkatrészek', 'Parts'),
  map: t('Térkép', 'Map'),
  language: t('Switch to English', 'Váltás magyarra'),
  level: t('szint', 'level'),
  done: t('kész', 'done'),
  picture: t('Kép', 'Picture'),
  schematic: t('Rajz', 'Schematic'),
  undo: t('Vissza', 'Undo'),
  redo: t('Mégis', 'Redo'),
  restart: t('Elölről', 'Start over'),
  clear: t('Üres asztal', 'Clear all'),
  test: t('Teszt', 'Test'),
  next: t('Tovább', 'Next'),
  tryFree: t('Játssz vele', 'Play with it'),
  close: t('Bezár', 'Close'),
  again: t('Még egyszer', 'Try again'),
  rotate: t('Forgatás', 'Rotate'),
  remove: t('Törlés', 'Remove'),
  cut: t('Elvágás', 'Cut'),
  pull: t('Kihúzás', 'Pull out'),
  about: t('Mi ez?', 'What is this?'),
  unscrew: t('Kicsavarás', 'Unscrew'),
  screwIn: t('Becsavarás', 'Screw in'),
  less: t('Kisebb', 'Less'),
  more: t('Nagyobb', 'More'),
  flip: t('Megfordítás', 'Turn around'),
  goal: t('Cél', 'Goal'),
  noSmoke: t('Semmi sem füstöl', 'Nothing smokes'),
  passed: t('sikerült', 'passed'),
  failed: t('nem sikerült', 'failed'),
  workspace: t('Munkaasztal', 'Workbench'),
  tray: t('Tálca', 'Tray'),
  yes: t('Eltaláltad!', 'You got it!'),
  surprise: t('Meglepő, ugye?', 'Surprising, right?'),
  allDone: t('Minden lámpa ég!', 'Every lamp is lit!'),
  deeper: t('Mélyebben', 'Go deeper'),
  pin: t('érintkező', 'contact'),
  pause: t('Állj', 'Pause'),
  resume: t('Mehet', 'Go on'),
  slow: t('Lassítva', 'Slow motion'),
  tape: t('A fény az elmúlt másodpercekben', 'The light over the last few seconds'),
  perSecond: t('/ mp', '/ s'),
  bench: t('Asztal', 'Table'),
  xray: t('Röntgen', 'X-ray'),
  plan: t('Kapcsolási rajz', 'Schematic'),
  hole: t('lyuk', 'hole'),
}

export const statusText = {
  empty: t('Nincs elem', 'No battery'),
  open: t('Nyitott kör', 'Open circuit'),
  blocked: t('Nem folyik áram', 'No current'),
  closed: t('Zárt kör', 'Closed circuit'),
  stored: t('Tárolt töltés', 'Stored charge'),
  blinking: t('Villog', 'Blinking'),
  rattling: t('Berreg', 'Rattling'),
  short: t('Rövidzár!', 'Short circuit!'),
  overload: t('Túl sok áram!', 'Too much current!'),
  polarity: t('Fordított kondenzátor!', 'Capacitor backwards!'),
  unknown: t('Ezt nem tudom kiszámolni', 'I can’t work this one out'),
}

export const reasonText = {
  missing: t('Maradt még alkatrész a tálcán.', 'There are still parts in the tray.'),
  short: t('Az áram kikerüli a lámpát.', 'The current goes around the lamp.'),
  polarity: t('A kondenzátor fordítva áll.', 'The capacitor faces the wrong way.'),
  overload: t('Túl sok az áram. Mi fékezné?', 'Too much current. What could limit it?'),
  reversed: t('A LED fordítva áll.', 'The LED faces the wrong way.'),
  gap: t('Itt szakad meg a kör.', 'The loop is broken here.'),
  bypass: t('Az áram másik utat talált.', 'The current found another path.'),
  tooDim: t('Ez még halvány.', 'Still too dim.'),
  tooBright: t('Ez túl fényes.', 'That is too bright.'),
  tooShort: t('Túl hamar kialudt.', 'It went dark too soon.'),
  staysOn: t('Nem halványul el.', 'It does not fade.'),
  noBlink: t('Nem villog.', 'It does not blink.'),
  tooFast: t('Túl gyors, a szem nem látja.', 'Too fast for the eye to see.'),
  together: t('Egyszerre égnek.', 'They are lit together.'),
  sameStrip: t('A két lába egy sínben van: összeér.', 'Both legs are in one strip: they touch.'),
  unknown: t('Ezt nem tudom kiszámolni.', 'I can’t work this one out.'),
}

export const lightText = {
  dark: t('sötét', 'dark'),
  lit: t('világít', 'lit'),
  dim: t('halvány', 'dim'),
  bright: t('fényes', 'bright'),
  fading: t('elhalványul', 'fades out'),
  flash: t('felvillan', 'flashes'),
  blink: t('villog', 'blinks'),
}

export const partText = {
  battery: {
    name: t('Elem', 'Battery'),
    line: t('Ez hajtja körbe az áramot.', 'It pushes current around the loop.'),
    more: t('A + és a − között itt 4,5 volt van. Két elem sorban: 9 volt.', 'There are 4.5 volts between + and −. Two in a row make 9 volts.'),
  },
  lamp: {
    name: t('Lámpa', 'Lamp'),
    line: t('Vékony szál: izzik, ha áram folyik rajta.', 'A thin wire that glows when current flows.'),
    more: t('Több áram, több fény. Mindegy, melyik irányból jön.', 'More current, more light. Either direction works.'),
  },
  switch: {
    name: t('Kapcsoló', 'Switch'),
    line: t('Híd az áramnak. Nyitva nincs átjárás.', 'A bridge for current. Open means no crossing.'),
    more: t('Zárt kapcsoló: zárt kör. Nyitott kapcsoló: nyitott kör.', 'Closed switch, closed circuit. Open switch, open circuit.'),
  },
  resistor: {
    name: t('Ellenállás', 'Resistor'),
    line: t('Szűk út: kevesebb áram jut át.', 'A narrow path: less current gets through.'),
    more: t('Mértéke az ohm (Ω). A színes csíkok ezt a számot írják le.', 'Measured in ohms (Ω). The coloured bands spell out the number.'),
  },
  led: {
    name: t('LED', 'LED'),
    line: t('Egyirányú lámpa. A hosszú lába a +.', 'A one-way lamp. The long leg is +.'),
    more: t('Ellenállás nélkül túl sok áramot kap és tönkremegy.', 'Without a resistor it gets too much current and breaks.'),
  },
  capacitor: {
    name: t('Kondenzátor', 'Capacitor'),
    line: t('Kis tartály: megtelik töltéssel, aztán kiadja.', 'A small tank: it fills with charge, then lets it out.'),
    more: t('Mérete a mikrofarad (µF). A csíkos vége a −, fordítva tönkremegy.', 'Sized in microfarads (µF). The striped end is −. Backwards, it breaks.'),
  },
  relay: {
    name: t('Relé', 'Relay'),
    line: t('Mágnes, ami egy kapcsoló karját húzza.', 'A magnet that pulls the lever of a switch.'),
    more: t('Áram a tekercsben: a kar az alsó érintkezőre vált. Nincs áram: visszaugrik.', 'Current in the coil moves the lever to the lower contact. Without it, the lever springs back.'),
  },
  wire: {
    name: t('Vezeték', 'Wire'),
    line: t('Út az áramnak.', 'A road for current.'),
    more: t('Húzd az egyik érintkezőtől a másikig.', 'Drag from one contact to another.'),
  },
  board: {
    name: t('Próbapanel', 'Breadboard'),
    line: t('A lyukak alatt fémsínek kötik össze a lábakat.', 'Metal strips under the holes join the legs.'),
    more: t('Függőlegesen öt lyuk tartozik össze, a + és a − sín pedig végig ér. Minden lyukba egy láb fér.', 'Five holes in a column belong together, and the + and − rails run all the way. One leg per hole.'),
  },
}

/** Names of the relay's contacts, in pin order. */
export const relayPins = [
  t('tekercs 1', 'coil 1'), t('tekercs 2', 'coil 2'), t('kar', 'lever'), t('felső', 'upper'), t('alsó', 'lower'),
]

export type InfoTopic = keyof typeof partText
