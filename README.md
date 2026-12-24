# Circuit Playground

Circuit Playground is a browser-based electronics playground for complete beginners, including children. The goal is to take a learner from lighting their first bulb to drawing a schematic and designing a printed circuit board (PCB) for a circuit they understand.

This document describes product expectations. The milestones below are proposals. The small demo below illustrates the intended learning experience.

## Try the lamp demo

![The same closed circuit shown with a battery and glowing bulb on the left and standard schematic symbols on the right](docs/lamp.svg)

[Download the interactive demo](https://github.com/apostx/circuit-playground/raw/refs/heads/main/docs/lamp.html) and open `lamp.html` in a browser. It works offline. [View the source](docs/lamp.html).

Close the switch first. Why is the lamp still dark? Connect the return wire, then select **Schematic view**. Try opening the switch again.

The key interaction is that the learner can change the drawing without changing the circuit. The lamp, switch and short explanation respond immediately to each experiment. This prototype uses a fixed circuit with two controls. The full editor should let learners build the connections themselves.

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

Breadboard editing, PCB routing, manufacturing exports and advanced simulation can follow in later milestones. The choice of simulator, rendering library and repository structure remains open.
