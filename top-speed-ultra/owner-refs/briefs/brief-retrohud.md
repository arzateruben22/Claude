# THE NEW HUD: one layout, two skins: RETRO (flat graphite) and ULTRA (chrome and knurled metal) (owner, 2026-11-22 ~7:25 and ~7:35 PM PT)

SCOPE CHANGE (owner ~7:35 PM PT, read the ULTRA section at the end): the owner then sent the ULTRA design: "heres the design for the
ultra graphics to the best you can incorporate the intricate details". So the NEW LAYOUT below applies to BOTH looks (one DOM),
with two skins: Retro = the flat graphite skin (items 1-9), Ultra = the chrome skin (ULTRA section). Where items 1-9 or Prove say
"Ultra keeps today's HUD / the old lever", that is REPLACED: Ultra gets the new layout too, in its own skin; the lever tab on
BRAKE goes away in both looks (the round HANDBRAKE replaces it). A previous builder started the Retro part and was stopped:
the worktree may hold its partial edits (git status / git diff): review them, keep what is right, continue.

Worktree /home/user/Claude/tsu-rhud/top-speed-ultra, branch claude/retro-hud, from 22e60ef (claude/drift: the phone
handbrake lever on BRAKE + the drift readout chip, on top of live v24). Read the game's CLAUDE.md,
PROJECT_OC_STYLE_GUIDE.md, src/ui/Touch.tsx, src/ui/HUD.tsx, src/ui/App.tsx (the `.tbar` top-right controls, the
round map button, the hold-Pause radial menu), src/ui/RadialMenu.tsx, src/ui/styles.css (the phone HUD and pedal
rules), src/game/settings.ts (`retroOn`). Scratchpad = /tmp/claude-0/-home-user-Claude/104ede24-b5bc-5131-bb4c-1bc7e86a4fd2/scratchpad.

OPEN WITH THE READ TOOL FIRST:
- owner/hud-2026-11-23/retro-hud-layout.webp: THE TARGET. The owner redesigned our own drift frame (same scene, 44 mph,
  gear 4, 0.04 mi, drift 34° 0.4 s). The owner: "this will be the new layout design for retro look", then: "and the
  brake will slide into the red brake to drift as you stated".
- /home/user/Claude/tsu-drift/top-speed-ultra/tests/out/drift/drift-pulled-chase-390x844.png: TODAY's HUD at the same
  moment (what to change).

## Build: the LAYOUT (both looks) and the RETRO skin (when `retroOn(settings)`)

Put the skin in a NEW stylesheet src/ui/hud-retro.css (imported once), every rule scoped under one root attribute
(e.g. `[data-look="retro"]` on the game root, set from `retroOn(settings)` in ONE place), so Ultra is untouched and the
merge with the menu lane (which rewrites App.tsx menus/Settings and styles.css) is easy. Keep JSX edits small.

Match the target at 390x844 (DPR 3, hasTouch), element by element:
1. LOOK: graphite panels (dark charcoal, slightly translucent), generous rounded corners (no chamfers, no slanted
   slabs), a 1 px light hairline border, a soft shadow; white labels in a clean sans (caps, letter-spaced); numbers in
   the existing mono; ONE amber accent (gear badge, bars, GAS outline, the CLEAR PATH ring, DRIFT label); red only for
   the handbrake.
2. SPEED CARD (top left): big speed + small "MPH"; the gear in an amber-outlined rounded square with an amber digit; a
   thin amber bar under; the line "0.04 MI • BEST 67" (BEST = the run's best/top speed as today's TOP; same data).
3. TOP RIGHT: only the square rounded PAUSE button, then the round map with a thick light-grey ring and the "N" tab.
   View (camera) and Go to leave the top bar on Retro phones: they stay in the hold-Pause radial menu (it already has
   Camera and Go to) and on their keys; add a one-time small hint the first Retro drive ("Hold Pause for Camera and Go
   to", fades in 4 s, never again) so nothing is lost. Auto-drive's button stays when offered (same style, under Pause).
4. DRIFT CHIP (above the steering pad): rounded; "DRIFT" amber, the angle big white, the chain time grey mono, an amber
   bar under. Same data as today. It must not cover the steering wheel rim in the seat view (today's open note).
5. STEER PAD: rounded graphite box, "◀ STEER ▶" label, the tick line, a white/silver pill knob with an amber centre line.
6. HANDBRAKE: a ROUND graphite button between the steering pad and BRAKE with the caption "HANDBRAKE" above it, a red
   circled-P icon, and a red arc on its ring that fills while it is pulled (and shows the 0.22 s hold after lift).
   INPUT (the owner's words): sliding from BRAKE into the red HANDBRAKE button pulls it (drift), exactly as today's
   lever slide (BRAKE held, slide toward the steering side past the threshold; slide back or lift releases with the
   short hold); pressing the HANDBRAKE button directly also pulls it while held. A plain BRAKE tap never pulls it.
   Haptic tick on pull as today. Drives the same `input.touch.handbrake`. The new layout replaces the lever tab (both looks).
7. BRAKE: rounded graphite slab, a brake-disc icon above "BRAKE" in white. GAS: taller, rounded, a thick amber outline,
   a speed-lines icon above "GAS" in white. Same touch areas or larger (thumb size, 44 px minimum everywhere).
8. CLEAR PATH (the driver's ability): a ROUND button above the BRAKE/GAS gap: road icon, the ability name in two lines,
   an amber charge ring (recharge progress as today), an amber ready dot. Other abilities (Locked In, Focus Time) use
   the same round button with their name. JUMP (Thrust, hypercar only) gets the same round style where it does not
   collide (e.g. above GAS); check it on the hypercar.
9. LANDSCAPE 844x390 and DESKTOP 1280x720: the same skin adapted (desktop has no touch pedals: skin the speed card,
   drift chip, map ring and the rail); nothing overlaps in either look.

## Rules and boundaries

- Don't edit car-body.ts, car-shape.ts, car-mats.ts, car-tex.ts, car.ts, car-wheel.ts, cockpit.ts, car-dash.ts,
  Physics.ts (another session's), src/onfoot/people/*, src/game/progress*.ts / src/ui/progress*.tsx (economy lane).
  Keep App.tsx edits minimal (the root attribute, the tbar hiding on Retro phones, the hint).
- Our own icons (simple SVG paths in Icons.tsx), no brand marks. Reduced motion respected. Contrast 4.5:1 for labels.
- Honest copy; no new claims.

## Prove

npx tsc --noEmit (both configs); npm run build (exactly one data-build="owner-test"); npm test -- --only=boot, then
--only=phone, then --only=abilities (one at a time; df -h first, delete old tests/out frames if under 1 GB free).
Add checks (phone group): on Retro the round HANDBRAKE exists, a slide from BRAKE into it sets input.touch.handbrake,
pressing it directly does too, a plain BRAKE tap does not, on BOTH looks (the old lever tab is gone); the top bar on a Retro phone shows Pause (and Auto-drive when offered) but not View/Go to, and the radial
menu still offers Camera and Go to. FRAMES (look at each; put them in tests/out/retrohud/): the same drift moment as
the target at 390x844 DPR 3 on Retro, chase AND seat views; handbrake idle and pulled; CLEAR PATH charging and ready;
the hypercar with JUMP; 844x390; 1280x720 (and the Ultra frames in the ULTRA section). Make a side-by-side
target|ours sheet at 390x844. Log in PROJECT_OC_PROGRESS.md.

## ULTRA SKIN (owner ~7:35 PM PT): the same layout, rendered as machined metal (when NOT retroOn)

OPEN WITH THE READ TOOL: owner/hud-2026-11-23/ultra-hud-layout.webp (the full in-game Ultra HUD at the same drift moment)
and owner/hud-2026-11-23/ultra-hud-parts.webp (the parts sheet, close up). Match them "to the best you can, with the
intricate details", in CSS/SVG only (no bitmaps of the mockup; gradients, repeating gradients, box-shadows, small inline
SVG patterns), in a NEW src/ui/hud-ultra.css scoped under `[data-look="ultra"]`:
- BEZELS: every panel and button has a polished/brushed CHROME rim (light-dark-light banding, a bright top highlight, a
  dark inner groove), rounded; faces are glossy black glass with a soft reflection sweep across the top.
- SPEED CARD: as Retro but chrome-rimmed glass; the gear in an amber-outlined rounded square, amber digit, italic-ish.
- ABS | TCS BAR (NEW, under the speed card): a chrome pill with two labelled toggle switches (ABS, TCS): an amber lit
  track when ON, a dark track when OFF, and a round brushed-steel KNOB with a knurled edge that slides. They are REAL:
  they set the car's existing switches (the Physics object's public `abs` / `tc` flags, set from Game.ts or the car
  layer each frame/at start; do NOT edit Physics.ts), saved in settings (default both ON), and the cockpit display's
  TCS/ABS readouts follow them. One-line honest help on first toggle ("TCS off: the rear can spin up; easier to drift,
  easier to spin"). Ultra only on the HUD (the Retro design has no bar); keyboard users reach them by Tab.
- PAUSE: a square chrome-rimmed button with two brushed-steel bars. (The parts sheet also has a = menu button; the
  in-game mockup shows only Pause: follow the in-game mockup.)
- MAP: the round map in a thick chrome bezel with fine tick marks and the "N" tab in a dark chip.
- DRIFT chip: chrome-rimmed glass; "DRIFT" amber italic, the angle white, the time grey italic, an amber bar.
- STEER: a chrome-rimmed track with a recessed black channel, a rod with tick marks and end caps, and a KNURLED
  steel-roller knob (diamond knurl pattern) with an amber centre band; "◀ STEER ▶" engraved on the top strip.
- HANDBRAKE: a round KNURLED steel ring (fine diamond texture) around a black glass button with the red circled-P icon
  glowing red; the red arc on the ring fills while pulled. Caption "HANDBRAKE" above.
- BRAKE: a chrome-rimmed square pad with a RIBBED black rubber face (horizontal grooves), the disc icon and "BRAKE" in
  light grey. GAS: the same ribbed pad with an AMBER glowing inner rim, the speed-lines icon and "GAS".
- CLEAR PATH: a round black glass gauge in a chrome bezel with fine tick marks round the rim, the amber charge arc on
  the rim, the road icon, the name in two lines, an amber ready dot. JUMP in the same gauge style.
- Contrast 4.5:1 for labels; the metal must still read at a glance on bright daylight scenes (a dark backing behind
  text). Performance: no per-frame style churn (the textures are static CSS; only the bars/arcs/knobs update).

PROVE ADDITIONS: checks that the ABS and TCS toggles change the physics flags and persist (reload), default ON, and the
dash readouts follow; on BOTH looks the round HANDBRAKE works (slide from BRAKE into it, press it; plain BRAKE tap does
not) and the old lever tab is gone. FRAMES: Ultra at 390x844 DPR 3 at the same drift moment (chase + seat), handbrake
idle/pulled, ABS on + TCS off, CLEAR PATH charging/ready, the hypercar with JUMP, 844x390, 1280x720; a side-by-side
sheet target|ours for Ultra (ultra-hud-layout.webp) and for Retro (retro-hud-layout.webp), plus a close-up sheet of our
Ultra parts beside ultra-hud-parts.webp.
