# STEER: make freeway curves drivable at high speed (owner, 2026-11-22 ~6 PM PT)

The owner: "when driving high speeds it's kind of hard to turn which can effect the gameplay for users when driving and
trying to turn for freeway", then a screenshot (open it: top-speed-ultra/owner-refs/images/bugs/steer-91east-234mph.webp):
the OC Hypercar Unleashed at 234 mph on CA-91 East, a gentle left curve: "basically impossible at that speed to go with
the turn unless I'm on the other side" (he has to start from the outside lane).

Worktree /home/user/Claude/tsu-steer/top-speed-ultra, branch claude/steer, from 0d311bd (v25 37a4a73 + the pause-shake
fix). Three limits stack (found by the other session):
1. src/game/input.ts ~L177 (keyboard/digital steering): turn-in rate `2.4 - sp*1.2` (1.2/s at 70 m/s) and
   `steerT *= 1 - sp*0.35` (you can't ask for more than 65% above ~157 mph). Touch/analog paths differ: check them too.
2. src/game/vehicle/Physics.ts L139 `maxDelta()`: lock = `(L*13.5)/(v²+1) + 0.03*(1-smoothstep(18,55,v)) + 0.0065`,
   x (1 + handling*0.35) x SPEC.steerGain: tuned to ~1.4 g of ordinary grip; it ignores the hypercar's fan downforce,
   so at speed the hypercar can't use its grip. The other session (Physics.ts's owner) allows changing maxDelta's
   CURVE only: leave steerLock()'s counter-steer opening alone.
3. The hypercar's SPEC.steerGain and the handling profiles.

## Build
1. MEASURE first (a Node/Playwright probe with window.__game: fastForward with {steer: ±1} after a cruise to each speed):
   for the OC Hypercar (Unleashed and its race tune), the Rossini GT and the Corsa, at 100, 150, 200, 234 and 300 mph,
   Arcade / Sport / Simulation: the steady lateral g and turn radius at full keyboard steer, and on touch (analog). And
   the REAL curve radii on the freeway network near the screenshot (CA-91 East around the owner's spot; also a few I-5 /
   I-405 curves and a typical freeway-to-freeway connector), from src/data/oc-network.json / the path curvature (k).
   Print a table: needed lateral g (v²/R) vs available at each speed.
2. FIX so a player can follow ANY freeway main-line curve at the car's top speed in Arcade and Sport, and at least to
   ~200 mph in Simulation, starting from any lane, while staying stable (no spins from a normal input, no twitchy
   straights):
   - maxDelta: never below what the road under the car needs: a floor of ~1.3 x atan(L x |k|) from the current road
     curvature (the physics has the road point's k), plus a downforce-aware term so cars with downforce (the hypercar's
     fan) get lock that matches their grip at speed.
   - input.ts: soften the high-speed cap (e.g. 1 - sp*0.15 instead of 0.35) and the turn-in rate slowdown (e.g. 2.4 -
     sp*0.6); keep the quick return to centre.
   - Optional, Arcade only: a gentle road-follow assist (feed-forward of the road's curvature while the player steers
     toward the curve), off in Simulation.
3. Keep: the slide-catch counter-steer (steerLock) unchanged; Physics.ts edits limited to maxDelta (and a getter it
   needs); no change to grip, power or top speed (store rules: never sell power; this is control, not speed).
## Prove
npx tsc --noEmit (both configs); npm run build (one owner-test mark); npm test -- --only=phone,modes,abilities (one at a
time; df -h first). New check: at 234 mph (hypercar Unleashed) and 150 mph (GT, Sport) the car follows a real CA-91 /
I-405 curve from the inside lane for 10 s without leaving its lane band or hitting the wall, with keyboard steer; a
straight at 200 mph stays straight with no input. Before/after table in PROJECT_OC_PROGRESS.md; a chase-cam frame pair
on the owner's curve.

## FROM PHYSICS.TS'S OWNER (2026-11-22, the other session): CATCHES
- maxDelta() has a SECOND caller: Game.ts ~L1526, the autopilot (pure pursuit) normalises with
  `c.steer = clamp(-deltaLeft / this.phys.maxDelta(), -1, 1)`. Compute the curvature floor ONCE per physics step (store
  it) or pass the same k to both, so the autopilot's lock doesn't drift between its call and the step.
- fastForward / navigateTo drive through the autopilot: ALSO run the boot and launch groups (with phone, modes,
  abilities).
- steerLock()'s base is maxDelta(), so a higher floor raises where the counter-steer opening starts a little: fine, but
  check it doesn't make a slide EASIER to start at speed (a check: a full steer input at 200+ mph on Sport doesn't put
  the car into a spin or a slide past ~8 deg).
