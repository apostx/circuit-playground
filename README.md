# Circuit Playground

Circuit Playground is a browser-based electronics playground for complete beginners, including children. The goal is to take a learner from lighting their first bulb to drawing a schematic and designing a printed circuit board (PCB) for a circuit they understand.

![The level map: every finished level lights a lamp on the way](docs/map.png)

| Levels | Parts |
| --- | --- |
| ![A level that tests a two-switch circuit against its pictorial goal](docs/level.png) | ![The capacitor card with a small live circuit to try](docs/part.png) |

![Two lamps on a breadboard, with the metal strips under the holes visible and the schematic next to it](docs/board.png)

![A hint: a hand draws the copper line that is still missing](docs/hint.png)

![The workshop: a circuit board on which something is broken](docs/workshop.png)

![A star for a circuit board with less copper: 6 of at most 10 steps](docs/star.png)

![A broken circuit, ready to be scanned by a friend](docs/puzzle.png)

![Examples for free play, shown as small pictures](docs/examples.png)

![A multimeter in the shared path of two resistors, showing 90 mA](docs/meter.png)

![A push button held down: the motor turns right and the LED next to it is lit](docs/motor.png)

![A knob turned to the right: the right lamp is bright and the left lamp is weak](docs/knob.png)

![A button held down: a small current into the base of the transistor turns on the lamp](docs/transistor.png)

![A street light: the light sensor is in the dark, so the small current flows into the transistor and the lamp is lit](docs/sensor.png)

![A fridge alarm: light has fallen on the sensor for more than a second, so the transistor is open and the buzzer beeps](docs/buzzer.png)

![The street light on a breadboard at dusk: a knob sets how early the lamp turns on](docs/dusk.png)

![A knob that lights up a red, a green and a blue LED one after another](docs/colors.png)

![The alarm of a reversing truck on a breadboard: two transistors take turns, so the buzzer beeps on and off](docs/truck.png)

![A finished circuit board that makes a lamp blink, with every connection in the color it has in the schematic](docs/pcb.png)

![A circuit board with two transistors and two capacitors, on which two lamps take turns](docs/turns.png)

![Four diodes on a circuit board: the battery has been turned around, and the fan still turns right](docs/diode.png)

![A fire alarm on a circuit board: the heat is gone, and the buzzer still beeps](docs/fire.png)

![Two buttons and a number display on a breadboard: one button shows a 1, the other one a 7](docs/digits.png)

![A timer chip makes a green and a red LED take turns, and a tank inside it shows how full the capacitor is](docs/chip.png)

![Two timer chips and a speaker make a siren, and the tape shows its two tones](docs/siren.png)

![The printed plan of a circuit board for that siren: a picture with all parts, a list of them, and both sides in their true size](docs/plan.png)

![The printed plan for the same siren on a breadboard: a picture, and a list of all legs and wires with the names of their holes](docs/plug-plan.png)

![The second page for a kettle: what to buy, how to tell the legs apart, and why the relay needs a diode](docs/real-parts.png)

![A blinking lamp with wires in the color of their voltage: the coil of the relay and its capacitor are halfway between − and +](docs/voltage.png)

![Two tilt switches on a breadboard: everything leans to the right, so one ball rests on its contacts and one lamp is on](docs/tilt.png)

![A kettle, one of the inventions: one press lets the relay hold itself, and hot water lets it go](docs/kettle.png)

![A light that runs on saved sunshine: it is night, the solar cell is dark, and the diode keeps the charge in the capacitor](docs/solar.png)

![A circuit board with two sources: by day a solar cell drives the fan, and at night the battery takes over](docs/backup.png)

![A capacitor that fills too fast: the green curve runs above the dashed line that it should follow](docs/curve.png)

![A certificate for Ada: twelve badges, 48 problems solved, three stars and twelve repaired circuits](docs/certificate.png)

![The same circuit in the three themes: Toy box, Daylight and Night](docs/themes.png)

## What works today

- **156 levels in 39 chapters**: first circuits, switches, two lamps, resistors and LEDs, voltage, current, resistance, capacitors, relays, push buttons, motors, potentiometers, colored LEDs, transistors, light sensors, buzzers, logic, the breadboard, building on it from a schematic, measuring on it, putting knobs and transistors on it, light sensors on it, buzzers on it, circuit boards, repairing them, designing them, circuit boards with knobs and transistors, with light sensors and with buzzers, diodes, heat sensors, number displays, a timer chip, a speaker, a tilt switch, four inventions that need a bit of everything, solar power, also on both kinds of boards, and curves. Every level is a problem to solve: build it, repair it or improve it. Goals are shown as pictures: this switch position gives this light.
- **A hint whenever somebody is stuck.** The button next to Test shows the next step from the circuit as it is now, whatever has been built so far: a hand on the bench, a glowing part or tool, and one short sentence. Levels need no hint texts of their own, because every step is found by comparing the circuit with a working design.
- **Thinking, not wiring.** A level without a schematic starts with whatever is not part of the problem, so no solution is longer than eight steps. A test keeps it that way.
- **Another way.** Many problems have more than one solution. After solving such a level, somebody can put a different circuit next to their own and take either of them apart.
- **Little to begin with.** A first visit starts with one button and almost nothing else on the screen. In the first five levels, a hand shows the next step by itself after a failed test, or when nothing has happened for a while. More tools appear once the first chapter is done.
- **A badge for every chapter.** Solving its fourth level brings confetti, and the badge then hangs on the map.
- **A certificate to print.** From the first badge on, a sheet of paper shows all badges, how many problems, stars and repairs there are, the day, and a name. The name stays on the device.
- **50 stars for a second try.** After a level is solved, a star on the map asks for more with the same circuit: another goal, no wires on the breadboard, or less copper on the circuit board. A good enough design wins the star right away.
- **A map that remembers.** It opens where somebody left off, and a line with all chapters at the top leads to any of them.
- **A workshop that never runs out of work.** It breaks circuits from the levels that are already solved: a wire is missing or in the wrong hole, an LED is backwards, a resistor has the wrong value, a line on a circuit board has a gap or touches its neighbor. Some faults cannot be seen, and then a multimeter lies next to the circuit.
- **A circuit of the day.** Every day brings one broken circuit from the levels that are already solved, easy on Mondays and harder towards Sunday. A lamp for each day of the week shows which ones are repaired, and how many days in a row that has worked.
- **Puzzles for a friend.** Break a circuit from a solved level, and send its link or let the friend scan it. The goals show at once when the circuit no longer works, and only then can it be sent. The friend repairs it and sends one back.
- **Own problems for a friend.** One press in free play turns any circuit into a level: the page tries the switches, buttons, light, heat and lean, and what then happens becomes the goals. The friend gets a link and the parts, but not the way.
- **A free bench** with batteries, solar cells, lamps, switches, push buttons, tilt switches, resistors, potentiometers, light sensors, heat sensors, diodes, LEDs, number displays, buzzers, motors, capacitors, relays, transistors, timer chips, speakers and multimeters. Any level can be copied there, and undo brings the previous bench back.
- **Sounds that answer.** A short tone tells that a wire holds, a part is in its place or something is gone, and a solved level gets a little tune. One switch next to the themes turns them off.
- **Tidying up.** One button finds better places for all parts of a circuit on the free table, with short wires that hardly cross. The circuit stays the same, and undo brings the old places back.
- **A shelf for own circuits.** Up to 24 circuits from any of the three benches are kept with a picture and a name. They stay in the browser, and one that was taken away by mistake can be brought back.
- **Curves.** In a circuit that changes with time, a multimeter also draws what it measured over the last seconds, like an oscilloscope. A finger on the curve reads any moment. In four levels, the curve itself is the goal: a dashed line shows where it should run, and the pen follows it or not.
- **Examples to take apart.** Fourteen finished circuits for free play, among them police lights, a chip that draws a zigzag, a mood light, a beeper that hurries in the sun and an alarm that guards a treasure.
- **From the table to something real.** One button turns whatever is on the free table into a task: to build the same on a breadboard or on a circuit board. The page lays it out by itself first, so there is always a way, and hints lead to it from wherever somebody is. The finished plan can be printed. For a breadboard, it lists every leg and wire with the names of its holes, to tick off while building. For a circuit board, it shows both sides in their true size, with holes 2.54 mm apart, as on a real prototyping board. A second page is for real parts: what to buy, how to tell their legs apart, and what a picture does not show, such as the diode that protects a transistor from a relay.
- **Circuits to share.** A link carries the whole circuit behind its `#`, so no server is needed, and whoever opens it can go on building. A circuit can also be saved as a picture.
- **Two views of one circuit.** Switch between pictures and IEC symbols at any time. Wires, values and switch positions stay the same. Moving dots show the current, and more current means larger and faster dots.
- **Voltage in colors.** One button gives every wire, strip and copper line the color of its voltage, from dark at − to yellow at +. So it can be seen that the color changes only across a part, that an open switch keeps the full voltage, and how a capacitor fills up. The button appears with the chapter about voltage, except where a multimeter has to find the answer.
- **A closer look.** Two fingers, a mouse wheel, or + and − enlarge any bench, and while it is large, one finger on an empty spot moves it. A button shows everything again, and so does a hint.
- **Circuits that change over time.** Capacitors visibly fill up, relay levers move and lamps blink at the rate the circuit produces. A tape records the light, the rate is measured, and time can be paused or slowed down.
- **Buttons to hold and motors that turn.** A push button conducts only while a finger, the mouse or a key holds it down, so it can start a relay that then holds itself. A motor turns right or left with the direction of the current, and faster with more voltage.
- **A knob that changes the light.** The knob of a potentiometer moves a contact along a resistor. Drag it, tap where it should point, or use the slider below the circuit. Lamps and motors follow while it turns. The contact splits the voltage of the battery, so one knob can also fade from one lamp to another.
- **Transistors that open and close.** A small current into the base opens a gate in the picture, and the large current passes from collector to emitter. A missing base resistor destroys the transistor, and swapped legs are pointed out. In free play, two transistors can remember which button was pressed last, or blink by themselves.
- **A sensor that notices the light.** A tap changes between sun and moon, and a slider below the circuit sets everything in between. Light lowers the resistance of the sensor from 100 kΩ to 100 Ω. With a transistor it becomes a street light that turns on by itself in the dark, and with a relay an alarm that stays on. On the breadboard, a multimeter shows how the sensor and a resistor share the voltage, and a knob sets how early the street light turns on. The last circuit board is a light barrier: after one shadow, its lamp stays on.
- **A sensor that feels the heat.** A tap changes between a snowflake and a flame, and a slider sets every degree from 0 to 100 °C. Heat lowers the resistance from 10 kΩ to 100 Ω. So a fan starts by itself, a red light replaces the blue one, and a fire alarm keeps beeping after it has cooled down. A smaller resistor makes the alarm wait for more heat.
- **A diode that knows only one direction.** Its arrow lights up while current passes. The tests turn the battery around, so a fan must not run backwards. A diode also lets a spare battery take over, and lets one switch turn on two lamps while another turns on only one. On a circuit board, four of them form a rectifier.
- **A buzzer that can be heard and seen.** Arcs next to it show how loud it is, so nothing depends on hearing it. More current makes it louder, and it works only when the current enters at the + mark. The speaker button above the bench turns the sound off, and the browser remembers that. It is silent while time is paused, while a card is open and in a background tab, and a tone that does not change becomes softer after six seconds. With a capacitor and a transistor it becomes a fridge alarm that waits before it beeps. On the breadboard, two transistors make it beep on and off like a reversing truck.
- **A timer chip and a speaker.** The chip works like a real 555: a tank in its picture shows how full the capacitor is, and at which marks the chip turns on and off. A slow chip makes the speaker click. With a smaller capacitor the clicks run together into a tone, which can be heard, read in hertz, and seen as a line on the tape. A siren, a light organ and an instrument with three buttons work this way.
- **Solar cells.** More sun makes more current, two cells side by side give twice as much, and at night a cell lets current back. So a capacitor needs a diode to keep its charge for the evening. A garden light lets its own solar cell decide when it is dark.
- **A tilt switch that notices when something leans.** A metal ball rolls to the lower end of its tube, and only one end has contacts. So it matters how the tube lies: flat, it tells left from right, and upright, it notices when something falls over. A slider makes everything lean, and on a phone, the phone itself can do that.
- **LEDs in four colors.** The color decides how much voltage an LED needs, from about 2 V for red to 3 V for blue. So a blue LED next to a red one stays dark until it gets a resistor of its own. In free play, one press changes the color.
- **Circuits that decide and remember.** Two transistors form an AND, two relays let either switch change the light, and the last level of the chapter is a memory for a single bit.
- **A multimeter that behaves like a real one.** On V it goes across a part, on A into the path. Swapped wires give a minus sign, V in the path stops the current, and A across the battery is a short circuit. On Ω it sends its own small current, so the battery must be disconnected first, and it shows OL when there is no path. It finds what cannot be seen, such as an empty battery, a broken bulb or a wire that is broken inside. It also works on the breadboard, where its two probes fit into any hole, and on circuit boards, where they touch the pads.
- **A card for every part**: what it is and how it works in a few plain sentences, a live circuit with one thing to try, the picture next to its symbol, and more details on request. A new part introduces itself the first time it appears.
- **A breadboard you can look through.** An X-ray view shows the metal strips under the holes and the current inside them. Every leg and jumper wire sits in its own hole. Knobs and transistors have three legs, and turning them around swaps the outer two. The board draws its own schematic while it is being built. Free play has a breadboard too.
- **Circuit boards to design.** Place the parts, then draw copper lines from pad to pad with a finger, the mouse or the arrow keys. Pads that belong together have one color on the board and in the schematic, and a second side lets lines cross. The board works while it is being drawn. The last board blinks without a relay: two transistors switch each other off in turn.
- **A check of the copper.** The test compares the board with its schematic. It shows missing connections and lines that touch by mistake separately, next to what the lamps do.
- **Useful mistakes.** Short circuits smoke, broken loops show their loose ends, two legs in one strip are pointed out, and a failed test stops in the state that went wrong.
- **Quick to change.** A double click cuts a wire or a copper line or removes a part, and undo brings it back. Mouse, touch and keyboard all work. Progress is kept in the browser.
- **Works without a network.** After the first visit the page opens on a plane or in a classroom without Wi-Fi. Browsers that can install pages also get a button for it, so the playground has an icon of its own.
- **Progress to take along.** There are no accounts. A code to scan, or a link, brings the solved levels to another device and adds them to what is there.
- **Three themes**: Toy box, Daylight and Night, behind the palette button at the top. The browser remembers the choice.
- **Any language the browser can translate.** The page is written in plain English, and every text is built so that the translator of the browser can replace it while the circuit keeps running.

Copper lines follow a grid that keeps them far enough apart, so there is no spacing check. Boards have no vias: lines change sides only at the pads. Relays do not fit the breadboard, but they fit a circuit board. On a circuit board there is one multimeter, which stands beside the board, and each pad has room for one probe. The display rounds: volts to one decimal, milliamperes to two digits, ohms to whole numbers. The [original lamp demo](docs/lamp.html) is still in the repository.

## Run it

```bash
npm install
npm run dev
```

`npm test` runs the simulator, router and level tests. `npm run build` writes the static site to `dist`.

### Publish on GitHub Pages

Open **Settings → Pages** once and set **Source** to **GitHub Actions**. After that, every push to `main` is tested and published by [`pages.yml`](.github/workflows/pages.yml).

Browsers may keep a page for ten minutes, so `src/update.ts` looks for a newer version whenever the page opens or moves to another level, and reloads if there is one. It never interrupts somebody who is building.

A service worker (`src/worker.ts`) keeps a copy of the page for times without a network. The build writes the list of files into it, so there is nothing to maintain. With a network, the page itself always comes from the server. The worker is only part of the built page: use `npm run build` and `npm run preview` to try it.

### Test it in other browsers

`npm run test:browsers` opens the built page in the engines of Chrome, Firefox and Safari, and on an iPhone with a touch screen. It solves every level, follows hints with the mouse or a finger, and tries the map, links, pictures and the copy for days without a network. The engines come with `npx playwright install`, and `npm run test:browsers -- --project=firefox` runs just one. The page is only published when all of them agree.

### Find your way around

| Path | What it does |
| --- | --- |
| `src/circuit/solver.ts` | Nodal analysis with Newton iteration for LEDs, buzzers and transistors. Every wire keeps a tiny resistance, so each one has its own current. |
| `src/circuit/engine.ts` | Runs circuits with capacitors, relays, timer chips or several transistors in 4 ms steps, and measures how fast lights blink and buzzers beep. |
| `src/circuit/tidy.ts` | Finds places for the parts on the table, so that the wires are short and hardly cross. |
| `src/circuit/tilt.ts` | Which way everything leans, and where that takes the balls in the tilt switches. |
| `src/circuit/beat.ts` | Works out the tone of a timer chip that switches faster than those steps. |
| `src/circuit/board.ts` | Everything one can do on the breadboard, and the schematic of a finished board. `holes.ts` next to it says which holes are joined. |
| `src/circuit/pcb.ts` | Circuit boards: copper on a grid, footprints, finding a way for a line, and the comparison with the schematic. |
| `src/circuit/design.ts` | Lays out a board for any circuit: places the parts, and finds a line for every connection. |
| `src/circuit/meter.ts` | What the display of the multimeter shows. Goals compare exactly this text. |
| `src/circuit/router.ts` | Draws the wires around parts and marks real junctions. |
| `src/ui/Curve.tsx` | The curve that a multimeter draws. |
| `src/ui/useZoom.ts` | Enlarges and moves a bench. |
| `src/ui/deviceLean.ts` | Lets the bench lean with the phone. |
| `src/ui/cues.ts` | The short sounds, and which change of a circuit gets which one. |
| `src/ui/sound.ts` | The tones of buzzers and speakers, and the clicks. Browsers allow sound only after a click or a key press. |
| `src/ui/volts.tsx` | The colors for voltages, and their switch. |
| `src/routes.ts`, `src/ui/screens.tsx` | The addresses, and all screens behind the map. Browsers load these screens as a piece of their own, so the map opens first. `first.test.ts` keeps it that way. |
| `src/storage.ts`, `src/circuits.ts` | What stays on this device: progress and settings, and the circuits. |
| `src/levels/outline.ts` | The names of all chapters and levels for the map. A test writes it: `npx vitest run src/levels/outline.test.ts -u`. |
| `src/levels/levels.ts` | All levels as data: starting circuit, available parts, goal rows and texts. |
| `src/levels/evaluate.ts` | Simulates every goal row, over time where needed, and accepts any design that behaves correctly. |
| `src/levels/solutions.ts` | A working design for every level. The tests use them, and hints lead to them. |
| `src/levels/steps.ts` | The search behind the hints: one step from any circuit towards a solution. |
| `src/levels/workshop.ts` | Breaks a working design for the workshop. The tests repair every level's circuits by following the hints. |
| `src/days.ts`, `src/levels/daily.ts` | The calendar for the circuit of the day, and how it is chosen. |
| `src/levels/curve.ts` | The curves that a level can ask for. |
| `src/levels/stars.ts` | The second problems of levels, with other goals or limits. |
| `src/levels/puzzle.ts` | Puts a broken circuit and its level into a link, and checks what comes out of one. |
| `src/levels/examples.ts` | The examples of free play. |
| `src/levels/maker.ts` | Turns somebody's own circuit into a level with a breadboard or a circuit board. |
| `src/levels/task.ts` | Finds the goals for somebody's own circuit, so that a friend can solve it. |
| `src/levels/boarding.ts` | Lays out a breadboard for any circuit, also around parts that are there already. |
| `src/levels/ways.ts` | Finds a solution that works differently from somebody's own. |
| `src/levels/match.ts` | Tells whether two circuits are the same, although equal parts may change places. |
| `src/ui/Certificate.tsx`, `src/ui/Printing.tsx` | The certificate, and how a sheet of its own gets printed instead of the page. |
| `src/ui/PrintSheet.tsx` | The plans of both kinds of boards on paper. |
| `src/circuit/real.ts`, `src/ui/RealParts.tsx` | What a real circuit needs, although the simulation works without it. |
| `src/share.ts` | Packs a circuit into a link, and lets nothing but a valid circuit out of one. |
| `src/progress.ts` | Packs the solved levels into a link. It counts on the fixed numbers in `src/levels/numbers.ts`. |
| `src/worker.ts` | The service worker: what is kept, and when the copy is used. `vite.config.ts` gives it the list of files. |
| `src/install.ts` | Remembers the browser's offer to install the page, for the button on the map. |
| `src/ui/picture.ts` | Turns a drawing on the page into a PNG file. |
| `src/parts/art.tsx` | Both drawings of every part. |
| `src/themes.css` | The colours of the three themes as variables. `theme.test.ts` checks that no theme misses one and that text stays readable. |
| `src/texts.ts` | All other words of the page. `translate.test.tsx` checks that a browser can translate them safely. |

To add a theme, add a block to `themes.css`, its name to `THEMES` in `theme.ts` and a label to `texts.ts`.

To add a level, add an entry to `levels.ts`, a working design to `solutions.ts` and its name to the end of `numbers.ts`. The tests check that it starts unsolved, that it can be solved with the parts provided, and that hints lead to a solution even from a mess.

The rest of this document describes product expectations. The milestones below are proposals.

## The first five minutes

> Can you make the lamp light up? Can you turn it off again without removing a wire?

Start with a battery, a small incandescent bulb and one wire already connected. Let the learner try the second wire. When they complete the circuit, the bulb lights up immediately. When they disconnect either wire, it goes dark.

Now ask them to predict what will happen if they move the break to the other side of the bulb. Let them test the prediction. Introduce the term **closed circuit** once they have seen why both connections matter.

Next, give them a switch. Once it works, let them switch to a schematic and operate the same switch again. The learner should recognize their own circuit in the drawing.

## Core expectations

- **Start from zero.** Assume no knowledge of electricity, symbols, units or equations. Introduce one idea at a time through a visible result. Give short explanations in plain language and make deeper explanations optional.
- **Make building the main activity.** Let learners place, move, rotate, connect and remove parts, change relevant values and undo mistakes. A free workspace should be available from the start, without completing lessons.
- **Make connections easy to read.** Use recognizable parts, large connection targets and clear highlights. Show which terminal a wire will connect to. Distinguish a junction from two wires crossing. Keep important states understandable without relying on color alone.
- **Show what changes immediately.** A switch moves, a bulb glows or dims, and a flasher blinks at the rate produced by the circuit. Visual feedback must follow the simulated electrical behavior, including after an unexpected edit.
- **Teach real schematic symbols.** Pair each part with its name, terminals and standard symbol. Use a consistent convention such as IEC. Let learners move between an illustrated view and a schematic without rebuilding anything. Preserve connections, values, switch positions and the selected component.
- **Make mistakes useful.** Distinguish an open circuit from a short circuit. Identify the relevant terminals or path and offer a next experiment. For example, “The switch is open, but the lamp is still on. Can you find another path around the switch?”
- **Run on GitHub Pages.** Building, simulation, lessons and evaluation must work in the browser from the repository’s published site, without a backend, account, installation or AI service.

## Three ways to use the same workspace

| Mode | What the learner does | Example |
| --- | --- | --- |
| Learn | Predicts, tries a change and sees a short explanation. | What happens when you remove one bulb from a series circuit? |
| Challenges | Builds or repairs a circuit to satisfy a goal. | Make two lamps work independently so either can stay on when the other is removed. |
| Playground | Experiments freely with the available components and tools. | Change a resistor and watch the bulb’s brightness change. |

A learner should be able to open a copy of a lesson or challenge in Playground and experiment without losing their original work.

## How challenges are evaluated

Following the approach of [ArchitectMate](https://github.com/apostx/architect-mate) and [SolutionValidator](https://github.com/apostx/solution-validator), each challenge defines observable requirements. Accept every design that satisfies them, regardless of component positions, wire shapes or resemblance to an example solution.

For the switch-controlled lamp, the evaluator should operate the switch itself and check each requirement.

| Test | Expected result |
| --- | --- |
| Close the switch | The bulb lights up. |
| Open the switch | The bulb goes dark. |
| Close it again | The bulb lights up again. |
| Inspect both switch states | Neither state short-circuits the battery. |
| Move the switch to the other side of the bulb in the same series loop | The alternative design passes the same tests. |

Report each result separately and explain what the learner can observe. Keep checks repeatable and independent of the current view. If the simulator cannot evaluate a design, explain the limitation and leave that requirement unresolved.

## Learning path toward PCB design

PCB design is a central learning goal. Reuse familiar circuits across stages so the learner can focus on what each new representation adds.

1. **Build a working circuit.** Explore closed loops, switches, series and parallel paths. Repair broken connections.
2. **Read and draw schematics.** Build directly with standard symbols. Explore voltage, current and resistance through measurements, then introduce LED polarity and current limiting.
3. **Explore changes over time.** Try a capacitor, build a blinking light and measure its blink rate. Allow learners to slow down or pause the simulation.
4. **Try a breadboard.** Show which holes are connected internally. Let learners reproduce a schematic with physical pin positions and diagnose misplaced leads.
5. **Lay out a PCB.** Start with a familiar switch-controlled light. Match schematic pins to pads on physical component footprints, place the parts within a board outline and route copper traces.
6. **Check the board.** Highlight missing connections, unintended connections and spacing violations separately. Let learners select a problem on the board and see the corresponding pins in the schematic.

The schematic defines which pins should connect. The board records which pads the learner has actually connected. Keep these separate so an unfinished or incorrectly routed board can be compared with the intended circuit.

## Proposed first playable release

Start with a battery, wires, a switch, an incandescent bulb and a resistor. Support simple DC circuits in both illustrated and schematic views. Focus on a small set of activities that learners can complete from start to finish.

- Light a bulb, then break and restore the circuit.
- Add a switch and verify both positions.
- Repair a lamp that stays on because a wire bypasses the switch.
- Change a series resistor and observe the effect on brightness.
- Build a new circuit from an empty workspace.

The first release is ready to try when these activities work on GitHub Pages, switching views preserves the circuit, and the evaluator accepts alternative working designs while explaining common mistakes. Verify the lamp behavior with working, disconnected, bypassed and short-circuited examples.

PCB routing, manufacturing exports and advanced simulation can follow in later milestones. The first release uses React, SVG and a small simulator of its own.
