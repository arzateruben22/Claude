# Prize cars at full detail, and floating cars that park and lift smoothly (2026-12-21)

## The owner's words (2026-12-21, ~3:22 to ~3:31 PM PT)

> And make the new cars that ar shocked through chests etc. are fully rendered for maximum graphics as well too

> Also make sure the Anaheim's flow smoothly with any floating cars as well too when getting off and how it looks
> parking etc.

> I mean *animations

Read as: the cars a player gets from cases look as finished as the paid cars at the top graphics setting, and the
Park, Get out and Drive on animations flow for floating (hover) cars too.

## What a measuring pass found (4:00 PM PT; full notes and pictures in `control/gfx/prize-cars-2026-12-21/`)

Measured on the v93 owner test build at the top setting (Ultra), one read-only pass. `findings.md` there has every
number, file and line; `sheet-stage.jpg` and `sheet-studies.jpg` are the pictures to look at first.

| Car | How a player gets it | Drives | Triangles (car, Ultra) | How it looks beside the paid cars |
|---|---|---|---|---|
| OC Hypercar (paid) | store, or Founders' Road | yes | 147,204 | the standard |
| Rovente (paid) | Chad Pack | yes | 158,372 | the standard |
| Tempesta | After Hours Cases, guaranteed by case 4 | yes | 123,055 | close: the same parts, no light strips |
| OC Vespera body | owning both Aurora items; a look on the Tempesta, same physics | yes | 35,114 | well behind: no mirrors, nothing behind the wheels, box seats, no wheel or dash, flat lamps |
| OC Monarch, OC Halo | the owner's test build only | no | 16,420 and 17,188 | boxes on a traffic shell: slab sides, a flat black rear, no cabin |

Also found:

- The top setting builds cars exactly as High does: the car builders have two levels only (`high`, `phone`).
- With the Vespera fitted, the garage card and the menu pictures still show the stock yellow Tempesta (only the drive
  car is fitted, `Game.ts:2065`), and the driver sits in the Tempesta's cockpit while the outside shows two box seats.
- The case-opening reveal shows no car at all, the Tempesta included (`Rewards.tsx:363`).
- Park, Get out and Drive on with the Vespera, at both venues: the same body throughout, no swap or pop, tyres on the
  ground. But its doors never open, its lamps stay lit when parked, and Get out passes through a frame looking straight
  down at the asphalt.
- The doors branch (`claude/getout-doors-2026-12-21`), by reading its code: it would open a Tempesta-shaped door over
  the Vespera, and it has nothing for floating cars.
- The two floating studies cannot be driven and are folded out of every public build.

## The plan: two builds, after the doors branch merges (same model and parking code)

### Build 1: prize cars at full detail

1. **The OC Vespera to the paid cars' standard** at `high`: a real cabin (seats, wheel, dash), door mirrors, discs and
   calipers behind the wheels, lit front and rear lamps with brake, indicator and reverse, a badge, a plate, an exhaust
   or its electric equal, clearcoat on every painted panel. Its own cockpit when driving, or the outside matched to the
   Tempesta's. Target 90 to 150 thousand triangles at `high`, 45 thousand or fewer and 18 draw calls or fewer at `phone`.
2. **Its butterfly doors work** in Get out and Drive on, through the doors branch's door system: the leaf that opens
   is the Vespera's own.
3. **Parked lamps go dark** for every lamp of every car on the walking pages.
4. **The Tempesta** gets the light strips the paid cars have.
5. **Every picture of a car shows the fitted body**: the garage card, the menu's car pictures, the case reveal. The
   case reveal shows the car that was won.
6. **Get out never shows the frame looking straight down.**

### Build 2: floating cars that drive, park and lift

1. A floating body is **a look on an existing car**: the same entry in `cars.ts`, the same physics, speed, grip and
   collision box. A table of body, donor and builder replaces the one-off code in `atelier.ts`.
2. The two studies are **rebuilt on the donor's shape** (as `vespera.ts` does), not on the traffic shell, to the same
   standard as build 1: cabin, mirrors, lit lamps, thruster housings underneath, a canopy or doors that open, a badge.
3. **Driving:** hover 0.16 to 0.22 m with a soft bob (off with reduced motion), pitch and roll from the sprung body, the
   donor's wheels hidden, the shadow kept on the ground, a glow under it.
4. **Park:** it settles over about 1 s onto skids 0.02 to 0.04 m off the ground, the glow fades, the lamps dim.
5. **Get out:** its own canopy or door opens; the driver steps out at ground level.
6. **Drive on:** the door closes, the lights come up, it lifts over about 1.2 s.
7. On the walking pages the parked version is built without building the donor first.

## Each new car's own cockpit (owner, 2026-12-21 ~4:35 PM PT)

> And give you the new cars a unique cockpit as well too - whether ultra super simplistic, or one has ambient lighting,
> one looks old school with widgets and buttons, etc.

The game is played from the driver's seat, so this is what a player of these cars looks at most. Three cars, the three
styles the owner named, nothing shared between them that a player would notice:

| | OC Halo: ultra simple | OC Monarch: ambient light | OC Vespera: old school |
|---|---|---|---|
| In one line | A quiet white room with one line of light | A lounge that glows at night | A gentleman's racer from another age |
| Wheel | A slim open yoke, two thumb rests, no buttons | A two-spoke wheel in quilted leather, a gold ring in the hub | A thin wood rim, three drilled metal spokes, a horn button |
| What tells the speed | One pane of clear glass over the dash: big thin digits, nothing else until it matters | A wide curved screen with a soft glow behind it: speed in the middle, music and map at the sides | Round dials with real moving needles: speed and revs big, fuel, oil and heat small |
| Things to look at | A single light line from door to door that is the only instrument: it fills with speed and turns red when the police close in | Light lines in the doors, dash and floor that change with the hour, the music's beat and the heat level; a ceiling of small stars | Toggle switches in a row, turned metal knobs, a radio with a tuning needle that moves with the station, a gated shifter, a clock |
| Materials | Matte white and pale grey, one strip of bare metal | Midnight leather, brushed gold, smoked glass | Walnut, oxblood leather, cream dials, chrome |
| By night | Nearly dark, the line and the digits | The star of the show | Warm bulbs behind the dials |
| It answers you | The line dips when you brake and sweeps when you signal | The light breathes when you stop, runs forward when you launch | Needles swing at start-up, switches click over for lights and wipers |

- Each lives in its own file beside `src/preview/cockpit.ts`, reached through one table of body and cockpit, so the
  three can be built and checked one at a time and never disturb the six cars' own cockpits.
- What works today works in each: the mirrors, the warnings, the arms on the wheel at the right grip points, the sun
  shade, the Retro look, reduced motion, left and right turns, upright and sideways on a phone.
- Anything that reads out speed, station, time or heat shows the game's real value. Nothing is a painted-on fake.
- Same phone cost as the cockpit it replaces, or less; say the numbers.
- The outside matches the inside: what you see through the glass from the chase camera is this cockpit in its low version.
- Our own designs: no car maker's dash, gauge face, start button or badge.

**Order:** the OC Vespera's first (the car exists and can be driven today), with build 1; the OC Halo's and the OC
Monarch's with build 2.

## Rules that bind this work

- **Never power.** A body's top speed, acceleration, grip and collision box equal its donor's exactly; a check runs the
  same drive with and without the body and compares the traces. No other car or boost comes from a case
  (`CLAUDE.md`, the third exception is the Tempesta alone).
- **How a floating body is obtained is the owner's decision** and is not part of this build. Until the owner says, the
  two floating bodies stay in the owner's test build only, as today.
- Nothing is sold, or shown as obtainable, before it exists in the game.
- Phone budgets hold; say the numbers before and after.
- One drive, no loading screens: the transition tests pass.
- Our own brands only.

## Proof

The checks listed at the end of `control/gfx/prize-cars-2026-12-21/findings.md` ("Checks a builder should add"), and
pictures the session judges: each car on the showroom stage beside the OC Hypercar from the same four angles; a close
low view on the road; the Park, Get out, Drive on strip at both venues for the Vespera and for a floating body; the
garage card, the menu and the case reveal with a prize body fitted.

## Open for the owner

- How a player gets a floating car (a case item, a project, Founders-style goals, a purchase), and whether both the
  OC Monarch and the OC Halo ship or one.
