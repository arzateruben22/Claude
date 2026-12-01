# SCARLATTA M1: the Chad package's car (the Rossini Scarlatta), built from the owner's references, with butterfly doors

THE OWNER (2026-11-16 ~7:15 PM PT): "here are reference images for the chad package car and also make sure to include
the car having butterfly doors". The owner's standing priority: the Chad package FIRST.

## The references (they govern; open every one with the Read tool FIRST)

Five 2026-11-16 renders in top-speed-ultra/owner-refs/images/car2/refs-2026-11-16/:
side.jpg, rear.webp, front.webp, top.webp (portrait, 941x1672), interior.jpg. Older material, still valid where the new
ones don't contradict it: ../reference-sheet.jpg (hero 3/4, front, rear, side, top, close-ups of headlight, wing,
wheel/caliper, side intake) and ../wheel/wheel-ref-1..3.webp (the steering wheel language). The plan:
../plan.md (name, skill, rules) and ../../pack/plan.md (the pack: Chad + Chadaline + this car, $22.22, 18+, test mode).

What they show (build it):
- OUTSIDE: deep candy crimson with strong clear-coat reflections; a black-glass canopy (dark tinted wraparound screen
  and side glass; from above, the roof is a crimson pod over a black-glass bubble); a low, long nose with deep
  fender crowns; thin vertical-blade LED headlights in dark pods at the top of the front fenders; two carbon bonnet
  vents ahead of the screen; a black honeycomb front intake split by carbon fins, a carbon splitter with a thin bronze
  edge; slim carbon mirrors on stalks; a deep black side scoop behind the door (honeycomb inside); carbon side skirts
  with a bronze pin line; a large carbon rear wing on two curved posts from the rear deck, with crimson end plates;
  a short roof fin/spine; rear: two oval smoked light pods with three glowing red Y-shaped light elements each, a
  black honeycomb grille panel, twin oval exhausts in the centre, a big carbon diffuser with vertical strakes and a
  bronze-lined edge; a black mesh engine cover behind the canopy (from above).
- WHEELS: satin bronze ten-spoke (five split pairs) forged wheels, black centre caps, large drilled/slotted discs, RED
  calipers; low-profile tyres with sidewall detail.
- COCKPIT (interior.jpg + the wheel refs): burgundy/oxblood leather dash, door cards and seat bolsters with bronze
  contrast stitching; cream (ivory) perforated leather seat centres; carbon-fibre console, door inserts and A-pillar
  trim; brushed bronze/copper trim lines, vent surrounds and pedals (drilled, slotted pedal faces); a flat-bottom
  wheel with burgundy leather top and bottom, cream suede side grips, bronze spokes, bronze paddles, a dark leather hub
  with the badge; a slim digital cluster behind the wheel (speed numeral "0", gear "N", a tach arc); a landscape centre
  screen showing a bronze line drawing of the car; three knurled bronze rotary knobs, four bronze toggle switches, a
  bronze rotary drive selector, a red flip-cover start switch near the armrest; warm amber ambient light lines along the
  dash and doors; a rear-view mirror and a small dome light.

## BRAND RULES (CLAUDE.md "Our own brands"; they override the pictures)

- This is OUR car, the Rossini Scarlatta (our Rossini brand). Match the references' look, colours, materials and
  details, but do NOT reproduce any real maker's car design or identifiers (no real badge, script, grille signature or
  name). If a feature reads as a specific real model's trademark design, keep the idea and make the shape our own.
- The gold orbit emblem drawn in these pictures is NOT used (plan.md: the Scarlatta's own emblem comes later from the
  owner's pick). Use the existing Rossini "R" badge in polished bronze/gold as the placeholder on the nose, tail, wheel
  hub, seat headrests and centre caps, through one function so the emblem can be swapped later.

## BUILD (M1 = the car itself; the Red Shift skill is a later lane, M2)

1. THE CAR in the game: id 'rossini-scarlatta' in src/game/cars.ts (paints: Scarlatta Crimson as the first, plus a few
   of ours; wheels: its own bronze ten-spoke first). Put the new geometry in NEW files where possible
   (e.g. src/preview/scarlatta-body.ts, scarlatta-cockpit.ts, car-doors.ts) and keep edits to the shared builders
   (car-shape.ts, car-body.ts, car.ts, cockpit.ts, car-dash.ts, wheel-sport.ts) to small, flag-gated hooks: another
   lane (claude/hyper-gfx) is rebuilding the OC Hypercar in those files right now, and every other car must render
   EXACTLY as before (prove it: before/after frames of the Rossini GT and the OC Hypercar, pixel-equal or explained).
2. BUTTERFLY DOORS (the owner's explicit ask). Both doors are separate meshes (outer skin with its shut lines, the
   frameless side glass, the inner door card in burgundy leather with a bronze pull, the carbon door edge) on a hinge
   along the A-pillar/screen-frame line; they open UP and FORWARD with an outward tilt (a dihedral butterfly, about 70 to
   80 degrees up), revealing a carbon sill/jamb and the cabin. API on the built car: doors.open(side|'both', seconds?),
   doors.close(...), doors.amount (0..1 per side), driven by the render loop with no per-frame allocation; eased like
   gas struts (about 0.9 s open, 0.7 s close), a soft original close sound if the audio system has a place for it;
   reduced motion: a shorter fade-like move. HOOK THEM UP: the garage/showroom and the store preview get a sleek
   "Doors" toggle for this car; on foot in Lot 57 and the sports bar (src/onfoot/main.ts for Lot 57 and
   src/onfoot/venues/sportsbar/main.ts, minimal edits, your car = yourCar(...)), walking up to your Scarlatta's driver
   door opens it, Drive closes it as you get in, and arriving on foot shows it shut. The open doors stay inside a
   parking stall's width and clear the ground; the player's collider ignores the raised door. Other cars keep their
   painted shut lines (doors on other cars are not in scope).
3. INTERIOR: the cockpit from interior.jpg (above), at the seat view (setCam('cockpit')) on phone and desktop;
   the cluster and centre screen live (speed, gear, the car line drawing), the toggles and knobs modelled (no
   function needed beyond the existing ones). Warm ambient lines on HD/Ultra; Low cheaper.
4. QUALITY TIERS: Low (cheap, flat-shaded fallbacks), HD and Ultra (clear-coat crimson with flake, carbon weave with
   anisotropy where the pipeline supports it, bronze metal, LED emissives with bloom where the game already blooms).
   Budgets: the OC Hypercar's own per-tier budget (find it in spec.ts BUDGET / PROJECT_OC_TECHNICAL_NOTES.md) plus at
   most 4 calls for the doors; phone frame time unchanged within noise.
5. THE PACK: the car belongs to the Chad/Chadaline pack (store item 'pack', $22.22, available false, TEST MODE). In the
   garage it shows locked with "Chad & Chadaline pack" and the price; it unlocks with the pack entitlement through the
   existing entitlements module, and in the test-mode build the same labelled test unlock the characters use (if the
   claude/cast lane's 'TEST: try the pack' unlock is not on your base, add the entitlement check only and say so).
   Nothing is charged; no real-money claims.
6. DRIVING: a tune at the OC Hypercar's level in Free Drive only (PROJECT_OC_MONETIZATION.md rule 3a, the same
   exception); in Speed Survival it runs at the Corsa's level. Do NOT edit src/game/vehicle/Physics.ts; express the tune
   in the car's spec data the way the OC Hypercar does. No Red Shift skill yet (M2).

## DO NOT EDIT

src/onfoot/people/*, src/preview/hands*, src/game/vehicle/Physics.ts, the sports bar's look files beyond the minimal
door hook (another lane rebuilds the venue), the store's prices.

## PROVE

npx tsc --noEmit (both configs); npm run build (exactly one data-build="owner-test"); npm test -- --only=boot,render,phone,
store (and the venue groups if you touched them); NEW regression checks: the Scarlatta is in the garage, locked
without the pack and unlocked with it; it drives; its doors open to >= 70 degrees and close, both sides, with no
allocation per frame; the open doors stay within the stall width; the other cars render unchanged. FRAMES, each beside
the matching reference (a side-by-side image per reference): side, rear, front, top (an overhead orthographic camera)
and the interior seat view, all by day in a dark studio-like garage or the showroom at 1280x720 and the seat view also
at 390x844 (phone viewport copy, isMobile, hasTouch, DPR 3); a 6-frame strip of the doors opening; the doors open
in Lot 57's lot on foot; a night freeway chase frame. Log it in PROJECT_OC_PROGRESS.md and a new
PROJECT_OC_SCARLATTA.md (what matches the references, what doesn't yet, and the M2 plan for Red Shift).

## THE STEERING WHEEL (owner, 2026-11-16 ~9:45 AM PT)

"Also make the luxury sports wheels we've been building into available to the hypercar and the Chad car" (answered:
the STEERING wheel). The Scarlatta M1's cockpit (like the OC Hypercar) uses the premium sport steering wheel of src/preview/wheel-sport.ts (its
flat-bottomed rim, the two dial widgets with knurled rings, thumb pads, shift lights, paddles, the premium centre with
our badge), exactly as the GT, the Corsa and the OC Hypercar do (cockpit.ts: a Theme whose wheel is a sport wheel), but
dressed in the Scarlatta's trim from its own reference above (burgundy leather top and bottom, cream suede grips, bronze
spokes and paddles) instead of the Hypercar's carbon and Alcantara. Prove it in the seat view at 390x844 and 1280x720.
