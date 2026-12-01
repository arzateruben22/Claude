# WHEEL TIERS: the luxury sport steering wheel only on the OC Hypercar (and the Chad car); a default sport wheel on the others (the owner, 2026-11-16 ~11 AM PT)

The owner: "Also make the luxury sports wheels we've been building into available to the hypercar and the Chad car",
then: "So basically I just want the hypercar and Chad car to only have it and the other cars have default sports
steering wheel".

Worktree /home/user/Claude/tsu-wtier/top-speed-ultra, branch claude/wheel-tiers, from f715bf6 (live v21). Opus-class.
Read src/preview/cockpit.ts (the wheel block ~460-600: `sport = ws === 'gt' || ws === 'corsa'`; the Hypercar's theme
uses wheel 'corsa'), src/preview/wheel-sport.ts, and the regression checks around tests/regression.mjs ~3111-3170 (the
sport wheel's named parts per car).

## What to build

- **Luxury tier (premium sport wheel), ONLY the OC Hypercar today**, exactly as it is now: the flat-bottomed rim, carbon
  top and bottom, Alcantara grips with contrast stitching, the 12 o'clock stripe, shift lights, the two dial widgets
  with knurled rings and live displays, thumb pads, brushed paddles, the premium centre (addSportCentre). Its look must
  stay pixel-identical (prove: a before/after seat-view pair, 1280x720 and 390x844 DPR 3).
- **Default sport tier, the GT and the Corsa** (they have the luxury wheel today): a clean, good-looking standard
  sports steering wheel in each car's trim: a sporty rim (round or a mild flat bottom), leather/Alcantara grips in the
  car's colours with stitching, a 12 o'clock marker, three solid spokes with the thumb pads, paddles, and the simpler
  centre (addSimpleCentre-style with the car's badge). NO dial widgets, NO knurled rings, NO live displays, NO shift
  lights, NO premium pillowed centre or carbon chevron. It must look intentional and premium enough for the car, not a
  stripped placeholder.
- The Brio and the Vela E keep their own wheels as they are.
- Make the tier an explicit per-car field (e.g. Theme `wheelTier: 'luxury' | 'sport' | <own>`), not a test on the wheel
  name, so the Scarlatta M1 (the Chad car, queued, not built) can set 'luxury' with its own trim; add one line in
  PROJECT_OC_TECHNICAL_NOTES.md saying so.
- Hands: the rim path under the hands must stay where it is (spec.ts rimAt / sportRimAt are identical wherever the hands
  hold it); do NOT edit src/preview/hands* (another session owns them). Any wheel-dial code paths (setInstruments) must
  no-op cleanly for cars without dials.
- Phone tier stays cheap: the default wheel's draw calls and triangles no more than the luxury wheel's.

## Tests

Update the wheel checks (~3111): the Hypercar carries the luxury parts (dials, knurl, cover, shift lights); the GT and
the Corsa carry the default sport wheel's parts and NOT the dials, knurl, premium cover or shift lights; the Brio and
the Vela as before. Keep every other assertion; fix setups, don't weaken checks.

## PROVE

npx tsc --noEmit (tsconfig.json and tsconfig.game.json); npm run build (exactly one data-build="owner-test" in
dist/artifact.html); npm test -- --only=boot,cockpit,phone plus the group that holds the wheel checks (find it; one
Playwright at a time, split runs). Frames (look at each one you cite): seat view of the GT, the Corsa and the OC
Hypercar at 1280x720 and 390x844 (DPR 3), before and after; a close-up of each wheel. Log in PROJECT_OC_PROGRESS.md
(dated entry at the top).
