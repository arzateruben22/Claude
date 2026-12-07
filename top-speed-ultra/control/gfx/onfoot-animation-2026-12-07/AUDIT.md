# On-foot animation: the audit (phase 1, no game code changed)

Brief: `owner-refs/briefs/onfoot-animation-2026-12-07.md`. Start build: `claude/pursuit-one` at d6eb41f0.
Taken 2026-12-07, about 12:40 to 1:05 PM PT.

## How the motion was recorded

Two tools, both in `scripts/`, neither part of the game:

- **The motion studio** (`scripts/studio/`, built from the checked-out source by `vite.studio.config.ts`). One blocky
  figure (Mateo) on a ruled floor (a line every 0.25 m, bold every metre), drawn from three cameras that follow it:
  side, front, three-quarter. It is driven the way the venues drive a body: as **you** (the game's own `Player`
  class on an open floor, plus the pages' `updateAvatar` lines, copied into `studio/drive.ts`) or as a **crowd
  member** (the bar's `stepNpc`, `placeAt` and `drawBodies` lines, copied the same way). `shoot-studio.mjs` steps it
  a frame at a time at 60 and at 30 frames a second, draws the frames, and samples every frame (feet, hips, hands,
  head). `strips.py` lays the frames out.
- **The bar's own page** (`shoot-venue.mjs`, a frozen `sportsbar.html`, Low preset, HUD hidden): you walking to a
  seat of each kind and sitting, in third and first person, stepped a 60th of a second at a time with the page's
  `walkBegin`/`tapSeat`/`walkStep` hooks; and crowd members from the page's running loop.

Strips are in `before/` (60 fps for every motion; 30 fps for the walk, the run, the stool sit and the crowd's
corner). The numbers are in `before/metrics.json` and `before/venue-you-log.json`.

**Foot slide** is the distance a foot's sole point travels over the floor while it carries weight (within 3 cm of
the floor and moving back relative to the body), summed for both feet and divided by the strides in a steady
two-second window. A planted foot scores 0.

What the game has and doesn't have:

- First person on foot draws no body, so its "animation" is the camera: a 1.5 cm bob while walking, and a snap to the
  seat. Third person draws the body. Both are in the venue strips.
- The run ("speed walking") is the jog: 3.0 m/s on a full push of the stick outdoors, 1.4 m/s walking. The bar's
  guests walk at 1.25 m/s; Lot 57 has a jogger on the sidewalk at 2.6 m/s.
- Controls: the body always turns to face the way it moves, so there is no strafe or backward walk; "backing up" is
  a turn and a walk (the `backup` strip).
- Nobody leans on the bar: a guest at the bar stands in the idle pose. There is no car seat on foot.
- Not seen in the bar at the hours shot (Saturday 3 PM and 9 PM): a guest dancing or drinking close to a camera. The
  dance, drink, cheer, clap, groan, pool and darts clips are in the studio strips instead.

## The measurements (start build, 60 fps)

| Motion | Speed | Stride | Steps a second | Foot slide a stride | Slide as a share of the distance |
|---|---|---|---|---|---|
| You, walking | 1.40 m/s | 1.40 m | 2.0 | **50 cm** | 36% |
| You, slow walk (a light push) | 0.85 m/s | 1.42 m | 1.2 | **54 cm** | 38% |
| You, running | 3.00 m/s | 1.50 m | 4.0 | **39 cm** | 26% |
| Crowd member, walking | 1.25 m/s | 1.17 m | 2.1 | **51 cm** | 44% |

| Sitting down | The body's jump in one frame | Peak speed of the hips | Blend | Seat contact | Feet |
|---|---|---|---|---|---|
| You, bar stool (studio) | 78 cm | 47 m/s | 0.28 s | 5.2 cm sunk into the seat | 38 cm over the floor |
| You, bench (studio) | 72 cm, with a half turn in the same frame | 43 m/s | 0.28 s | 5.2 cm sunk | 7 cm over the floor |
| Crowd member, stool / bench | 68 / 60 cm | 40 / 36 m/s | 0.28 s | 5.2 cm sunk | 38 / 7 cm |
| You in the bar: stool, high-top, patio chair, booth | 74, 82, 94 and **185 cm** | | | | |

In first person the same frame moves the camera to the seat and drops it up to 40 cm (1.85 m to 1.45 m at a booth).

| Turning | Peak turn rate of the body | Feet |
|---|---|---|
| You, on the spot (90 degrees, then 180) | 1,078 degrees a second | 127 cm of travel over the floor while down |
| You, reversing direction | 1,617 degrees a second | |
| Crowd member at a path corner | the whole turn in one frame | |

Frame rate: your motion at 30 fps stays within 0.3 to 2.6 cm of the 60 fps run at the same instants (95th centile
of hips, hand and foot), so the pose code is already frame-rate independent. One exception in the crowd's step: the
last, centimetres-long leg of a path sets the facing or not depending on the frame's length, so a guest can end a
walk facing a different way at 30 and at 60 fps.

## The ranking, worst first

1. **Sitting down and standing up teleport.** `before/sitstool-sit-60.jpg`, `sitbench-sit-60.jpg`,
   `crowdsit-sit-60.jpg`, `venue-you-*-third.jpg`. One frame you stand at the approach point; the next you are on
   the seat, 0.6 to 1.85 m away, already turned (a half turn at a bench). Only the limbs blend, over 0.28 s. Standing
   up is the same in reverse. The bar's crowd does the same (Lot 57's crowd slides onto a seat over 0.5 s, which is
   better but is still a slide).
2. **The seated pose doesn't fit the blocky body.** Same strips, and `drinkseated-60.jpg`, `venue-crowd-rail-stool.jpg`.
   The seat of the body is 5.2 cm inside the seat; the feet hang 7 cm over the floor on a bench the legs could reach
   from; on a stool the legs hang straight with nothing under them; and both forearms are held up in front of the
   chest "on a table" whether or not a table is there, which reads as a boxer's guard.
3. **Feet slide the whole time while walking.** `before/walk-cycle-60.jpg`, `slowwalk-60.jpg`,
   `crowdwalk-start-60.jpg`. A third to nearly half of every metre is slid, not stepped. The cycle was tuned for the
   realistic builder's 0.85 m legs at one speed; the blocky legs are 0.58 m (hip to ankle) and the cadence is a fixed
   number scaled by speed, so the stride never matches the ground. The slow walk is the worst: the same big cycle
   played slowly.
4. **There is no run.** `before/jog-cycle-60.jpg`. At 3 m/s the body plays the walk at double speed: four small
   steps a second, the same upright body, the same small arm swing, no lean, never both feet off the ground.
5. **Turns are a statue on a turntable.** `before/turnspot-60.jpg`, `backup-60.jpg`, `crowdwalk-corner-60.jpg`. On
   the spot the whole body spins with the feet pivoting flat on the floor; a crowd member's turn at a corner is one
   frame; the head and shoulders never lead.
6. **Starts and stops have no weight.** `before/walk-start-60.jpg`, `walk-stop-60.jpg`, `crowdwalk-stop-60.jpg`,
   `tapstop-60.jpg`. You reach full speed in 0.25 s and stop in 0.15 s while the legs blend over 0.35 s, so the legs
   are still stepping after the body has stopped and both feet slide home. A crowd member goes from 0 to 1.25 m/s
   and back in one frame. No lean into the start, no settle at the stop.
7. **The walk itself is stiff.** `before/walk-cycle-60.jpg`. A 2 cm bob, elbows locked at one angle, the same
   swing at every speed. The arms don't pass through the body in any strip.
8. **The dances skate.** `before/sway-60.jpg`, `twostep-60.jpg`. The body shifts 4 to 11 cm side to side with both
   feet flat and sliding with it (1.6 to 2.3 m of foot travel in three seconds).
9. **Idle is nearly frozen.** `before/idle-60.jpg`. Breathing and a slow weight shift are there but are under a
   degree and about a centimetre; at a phone's size a standing person reads as a statue.
10. **Clips that read well already:** drink, cheer, clap, groan, the pool stance and shot, the dart throw
    (`before/*.jpg`). Each eases in and out over 0.3 s. Left alone unless something above changes them.

## The plan for phase 2, from the top

- One animator for everyone (`src/onfoot/people/anim.ts`, which the blocky cast already shares), driven by how the
  body actually moves over the ground instead of by a clock: feet that plant and stay planted, steps timed and sized
  from the ground speed, legs solved to the planted feet. That covers 3, 4, 5 and 6 for you and for the crowd in
  both venues without touching who goes where.
- A sit that is a motion: the step to the seat, the turn, the lowering with a settle, ending in contact with the
  seat and with the feet on the floor or hanging naturally; the reverse to stand; the arms at rest unless there is
  something to rest them on. That covers 1 and 2.
- A run with lean, bent driving arms and a moment in the air.
- Turns led by the head, then the shoulders, then the feet stepping round.
- More life in the idle, if time allows; then the dances' feet.
