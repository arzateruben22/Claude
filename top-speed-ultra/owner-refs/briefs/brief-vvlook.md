# V&V LOOK: the sports bar becomes "Vega & Vinnie’s": the rename, the outside from the owner's 13 photos, the patio sized to the inside, and a seamless walk out to the lot

THE OWNER (2026-11-16, Pacific): "the new name for stoppage time will be called "Vega & Vinnie’s"" (5:50 PM); "Here is
the front of Vega and vinnies to use going off accurate representation of Lopez and lefty's" (5:55 PM); parking-lot,
strip-corner, front/street and patio photos (6:10-6:25 PM); "Bar inside size should be about 3-4x as much as the patio"
(6:25 PM); "make sure the bar exit goes to the parking lot accurately and seamlessly" (6:40 PM).

Read first: PROJECT_OC_SPORTS_BAR.md (the venue's whole design: building 61's frame, the door at frame (3.6, 8.2), the
patio u 2-24 x v -5.5-0 = 121 m², inside 505 m², the lot, aisles 415/416, the substation across Claudina Way, the
visibility states inside/outside/overhead, S4's look), PROJECT_OC_STYLE_GUIDE.md, src/onfoot/venues/sportsbar/*.

## The 13 references (open EVERY one with the Read tool first; they govern the look)

top-speed-ultra/owner-refs/images/vega-vinnies/:
- front-entrance.jpg: black facade, script "Vega & Vinnie's" + "SPORTS BAR & CANTINA", covered front patio with string
  lights and heaters, stone-veneer base, glass door, accessible-entrance sign, an angel-wings mural, a hedge wall with
  "WINES COLD BEER", a terracotta planter, red bollards, a chalkboard sign.
- front-pylon-sign.jpg (older pylon with a menu board: SPORTS CANTINA, COLD BEER, KITCHEN, LIVE SPORTS, HAPPY HOUR,
  POOL · DARTS, PATIO), front-pylon-street.jpg and front-pylon-substation.jpg (THE CURRENT PYLON at the lot's street
  edge: a cream shield "Vega & Vinnie's / SPORTS CANTINA", a "<- OPEN" board and a dark blank panel on two stone pillars
  in a hedge with wheel stops; use this layout, the menu list may go on the blank panel; across the street the
  substation behind a block wall lined with tall Italian cypresses, a yellow painted curb), front-exit-street.jpg (the
  lot exit with painted exit arrows, sidewalk, chain-link fence with pines and palms, the I-5 overpass behind),
  front-street-bend.jpg (the curving street, double yellow lines, painted median, fire hydrant, street lights,
  cypresses, the overpass and an overhead sign).
- lot-centre-walkway.jpg (a raised concrete walkway down the middle of the lot to the unit, striped stalls with curb
  stops, three blue ADA stalls, hedges with red flowers, tall fan palms, power lines, a hotel tower behind; the unit is
  the dark end of a tan stucco strip with arched storefronts, wall lamps and rooftop HVAC), lot-street-edge.jpg (hedges,
  a stone-block low wall with birds of paradise, palms, a utility pole, backflow pipes), lot-strip-mall.jpg (the dark end
  unit with its script sign, black awnings, glass door, TVs inside, terracotta planters, corten planter boxes,
  "PARKING FOR CUSTOMERS ONLY" and blue "ACCESS ->" signs), lot-strip-corner.jpg (cream/tan stucco with brown trim,
  arched storefronts with stone-veneer pier bases, tenant sign bands, a wooden utility pole with a transformer and an LED
  street light, a parking-rules sign, ADA stalls, hedges with red tips).
- patio-night-1..3.png: the covered patio at night: a dark textured ceiling on black steel posts and beams, warm
  Edison-bulb string lights in swags, two pyramid glass-tube flame heaters on wood-topped black planter pedestals and a
  stainless mushroom heater, black horizontal-slat planter walls topped with lit shrubs, round butcher-block tables on
  black pedestal bases with black perforated-mesh bistro chairs, a tall wood high-top with black stools, stained
  concrete floor.

BRAND RULES: the mural shows a real team's logo (the LA Angels' haloed A and "the ANGELS Play"): do NOT reproduce it;
keep a wings mural with our own wording, no team name or logo. Other tenants get OUR own fictional names (generic
"NUTRITION & WELLNESS"-style bands are fine). Parked cars stay our own fictional models, no real badges. Vega &
Vinnie's is our own venue name (the owner's), not a real business's branding: nothing copied from any real business's
logo or signage beyond the general look the owner asked for.

## Build

1. THE RENAME, everywhere players see it: "Vega & Vinnie’s" (typographic apostrophe in display text): the Go To list
   and HUD destination, World Map labels, menu/venue cards, the in-venue signage and HUD title, toasts, the standalone
   page's <title> and copy, the store/cosmetics text if any, the docs (PROJECT_OC_SPORTS_BAR.md gets a note at the top;
   history entries stay as written). Internal ids, file names, module names and saved-data keys stay `sportsbar`
   (unchanged); a save that names the old venue maps to the new name. Tests updated to the new display name. One
   constant for the display name, used everywhere (`brand.ts` or `venues.ts`).
2. THE OUTSIDE from the references, on Low (cheap), HD and Ultra (S4's quality bar): the black facade, script sign and
   "SPORTS BAR & CANTINA", the covered front, stone-veneer base, glass door, the wings mural (our wording), the hedge wall,
   planters, bollards, chalkboard; the strip around it (tan stucco, arches, brown trim, stone piers, wall lamps, rooftop
   HVAC, our tenant bands); the lot (the raised centre walkway, stalls and curb stops, ADA stalls and signs, hedges,
   palms, poles and power lines, the parking signs); the pylon at the street edge (current layout); across Claudina Way
   the substation's block wall with cypresses and the yellow curb; the street (double yellow, median, hydrant, lights)
   and the I-5 overpass in view, all where the slice data puts them (do not move mapped things to match a photo; place
   the photos' details on the mapped geometry).
3. THE PATIO: the owner's rule: the inside is 3-4x the patio. Today inside 505 m² (wholly inside building 61; never
   grow it past the mapped building) and patio 121 m² (4.2x, just over). Set the patio to 126-168 m², aiming ~140 m²
   (3.6x), lengthening along u before deepening along v, keeping its walkable passages and its clearances to aisle 416 and
   the driveway (seg 418); if the clearances block it, report the largest that fits. Furnish it from patio-night-1..3
   (round butcher-block tables, mesh bistro chairs, the high-top, two flame heaters with a flicker glow on HD/Ultra and
   the mushroom heater, slat planter walls with lit shrubs, Edison string lights in swags, the dark ceiling on black
   posts). ADD a check that prints both areas and asserts insideArea / patioArea is within [3, 4].
4. THE SEAMLESS EXIT (the owner's 6:40 PM ask): the front door opens onto the front walk, kerb ramp, centre walkway and
   stalls exactly where the references and the data put them. Walking from the host stand out the door to your car is
   one continuous walk: no fade, no load, no teleport, no camera pop and no blank or black frame at the threshold (the
   inside/outside visibility switch must stay invisible), the third-person camera stays clean through the doorway,
   exposure eases between inside and outside. The top-left "Car" button WALKS you out to your car on a path (tap again
   to skip), instead of jumping. CONTRACT with the LAST MILE lane (running in parallel on the game side): do NOT move
   the door, def.parking.stalls or site.yourStall (they come from the slice data); LAST MILE reads them from the venue
   def.

## Do not edit

src/game/Game.ts's drive()/Go To/arrival code and the world street code (LAST MILE owns them), src/onfoot/people/*,
src/preview/hands*, Physics.ts.

## Prove

npx tsc --noEmit (both configs); npm run build (exactly one owner-test mark); npm test -- --only=boot,venues,
venues-trips; node tests/sportsbar.mjs and tests/sportsbar-s4.mjs groups; the standalone build
(npx vite build --config src/onfoot/vite.sportsbar.config.ts); NEW checks: the display name everywhere, no "Stoppage
Time" left in player-facing text, old saves mapped, the patio ratio within [3, 4] with both areas printed, the walk from
the host stand to the car with no black or empty frame and no camera jump (frame-time and visibility-state log), the
Car button walks. FRAMES, each beside the matching reference (a side-by-side per reference), day and night where the
photo is night, at 1280x720 and the phone (390x844 phone viewport copy, DPR 3): the front, the pylon, the lot walkway,
the strip corner, the exit and street, the substation wall, the patio at night (3 views); a 10-frame strip host stand ->
door -> walk -> car door. Log in PROJECT_OC_PROGRESS.md and PROJECT_OC_SPORTS_BAR.md.

## Added 2026-11-16 ~9:40 PM PT (from the main-game session)

The sports bar's renderer (with its own PMREM environment) has no WebGL context-restore handler. When the venue runs inside
the game, register through the game's `game.onContextRestored(fn)` hook (see PROJECT_OC_TECHNICAL_NOTES.md, Rendering; do
not add a second webglcontextrestored listener in the embedded case) and rebuild the venue's GPU-drawn targets (its PMREM
map and any render targets) there; on the standalone page, add one restore handler for its own renderer. Add a check that
forces a context loss/restore (WEBGL_lose_context) inside the venue and verifies the scene is not black afterwards.

## UPDATE 2026-11-22 ("MAXIMUM OVERDRIVE")
Worktree /home/user/Claude/tsu-vv/top-speed-ultra, branch claude/vv-look, from 5e16ab4 (live v24: Retro Low is now the
default look; graphics will soon be only Retro Low | Ultra). Other lanes running now: claude/economy adds a venue
passport and a Vega & Vinnie's membership/marketer job in NEW files (src/game/progress*.ts, src/ui/progress*.tsx) and
claude/menu rebuilds App.tsx's menu/Settings: keep your App.tsx edits minimal (names only) and stay in the venue code.
Disk is tight: df -h before suites; delete your old tests/out frames if under 1 GB free.
