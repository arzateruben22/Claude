# On-foot animation pass: what changed and how it measured (2026-12-07)

Branch `claude/onfoot-animation`, from `claude/pursuit-one` at d6eb41f0. The audit this answers is `AUDIT.md`; the
start build's strips are in `before/`, the before-and-after pairs (same camera, same times) in `after/`.

## What changed, worst first

1. **Sitting down and standing up** (was: a one-frame jump of 60 to 78 cm, up to 185 cm at a booth). The venues still
   put the body on the seat in one step; the animator (`src/onfoot/people/anim.ts`) now carries the drawn body from
   where it stood to the seat, turns it, lowers it with a 1.6 cm settle, and ends on the seat; the reverse to stand.
   A sit takes 1.0 to 2.0 s by distance (0.95 s + 0.55 s a metre), a stand 0.9 to 1.8 s. The player's camera, first
   and third person, glides with it (`lot57/player.ts`; reduced motion keeps the cut). Lot 57's guests' own
   half-second slide onto a seat is replaced by the same sit.
2. **The seated pose on the blocky body** (was: 5.2 cm sunk into the seat, forearms held up like a guard). The seat
   height is worked out from the body's own hips and thighs; the hands rest on the thighs; on a low seat the toes
   point down toward the floor.
3. **Feet sliding** (was: 50 cm a stride). Each foot is planted at a point in the world and stays there until it
   steps; steps are timed and sized from the body's real ground speed; legs are solved to the feet; the pelvis bobs
   with the legs' reach; the foot rolls heel to ball.
4. **A run** (was: the walk played faster). Above about 2 m/s: a moment in the air, forward lean, bent driving arms,
   a longer stride (2.0 m at 3 m/s, 3 steps a second; it was 1.5 m at 4 steps a second).
5. **Turns** (was: 1,078 degrees a second on the spot, the crowd's corners in one frame). The drawn body comes round
   at 540 degrees a second at most, the head leads, the feet step round after it.
6. **Starts and stops**: the lean follows the speed's change; a foot caught in the air at a stop comes down by its
   hip; a foot left out of place takes a small step home.
7. **Idle**: a little more breath and weight shift, the knees following the hips because the feet stay planted.

Callers no longer scale the animation's clock by speed, and pass the floor's height (`group.userData.floor`) for a
seated body's feet. No draw calls, meshes or materials were added; the characters' looks and the driving view's
arms (`blocky/arms.ts`) are untouched.

## Measured (the motion studio, Mateo, 60 fps; `after/metrics.json`, `before/metrics.json`)

| | before | after |
|---|---|---|
| foot slide a stride, walk 1.4 m/s | 50.2 cm | 5.3 cm |
| foot slide a stride, slow walk 0.85 m/s | 54.3 cm | 2.9 cm |
| foot slide a stride, crowd walk 1.25 m/s | 50.9 cm | 5.0 cm |
| foot slide a stride, run 3.0 m/s | 39.2 cm | 9.1 cm |
| body's jump in the frame it sits (stool / bench) | 78.3 / 71.9 cm | 0.3 / 0.3 cm |
| hips' peak speed through a sit and stand (stool / bench) | 46.9 / 43.1 m/s | 1.66 / 1.82 m/s |
| seated: underside against the seat top (stool / bench) | -5.2 / -5.2 cm | +0.1 / -1.3 cm |
| seated: feet over the floor (stool 0.78 m / bench 0.47 m) | 38.2 / 7.2 cm | 41.5 / 6.5 cm |
| turn on the spot, peak | 1,078 deg/s | 541 deg/s |
| crowd's corner, peak | one frame | 579 deg/s |

What is left of the slide is the foot's own roll (the heel's point moves as the foot pivots on its ball). All eight
characters: slide 2.3 to 6.8 cm a stride walking, 9.1 to 13.6 cm running; seat gap -1.3 to +1.5 cm
(`scripts/check-motion.mjs`, all pass; on the start build the same check fails all three lines).

Same motion at 30 and 60 fps (95th-centile gap): walk 0.9 cm hips, 3.4 cm feet; sits under 2 cm hips. Sharp turns
(reverse, a walking turn, the crowd's corner) differ by up to 47 cm at a foot between the two rates: the steps fall at
different moments, both runs are whole motions.

## Checks

- `node scripts/check-motion.mjs --studio=<built studio> --out=<scratch>`: foot slide and the sit's contact, eight
  characters. Final build: all pass. Start build (Mateo): 3 of 3 fail, as it should.
- Suites from frozen copies, the start build and the final build, the same on both:
  `tests/sportsbar-s4.mjs --only=budgets --presets=low,hd` 16 of 16; `tests/regression.mjs
  --only=venues,cast,cast-venues` 29/29; `tests/sportsbar.mjs` 148 of 164 with the same 16 failing (15 "budgets ...
  the pass without people" rows and the "memory" round trip), the known list. `tests/onfoot.mjs` was not run.

## What still looks awkward, and what is left (ranked)

1. **Dances skate** (sway, two-step, arm pump: 229, 174, 67 cm of foot travel while down, unchanged). The clip layer
   moves the root after the legs are solved; the legs need solving again after it.
2. **A booth or a table in the way**: the body is carried in a straight line from where it stood to the seat, so at a
   booth it passes the table's corner. The venues' seats would need a side to enter from.
3. **Feet on a 0.47 m bench hang 2 to 8 cm over the floor** on the blocky bodies' short legs (toes pointed); on a bar
   stool they hang free (no footrest pose).
4. **A sharp corner at walking speed** dips the hips up to 5 cm for a moment while the inside foot catches up.
5. **Lot 57's far guests** are animated at a lower rate; their planted feet were not looked at there, and
   `tests/onfoot.mjs` was not run.
6. **No strafe or backward walk, no lean on the bar**: neither exists in the game's controls or venues yet.
