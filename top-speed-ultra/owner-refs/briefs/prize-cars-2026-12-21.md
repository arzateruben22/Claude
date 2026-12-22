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
