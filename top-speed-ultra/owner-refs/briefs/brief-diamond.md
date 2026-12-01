# DIAMOND BOULEVARD: Lot 57 renamed, the inside from the owner's photos, three seamless exits, the side patio and the back yard

THE OWNER (2026-11-16, Pacific): interior photos "Here's the inside of golden road that should have 3 different exits /
entrances - 1 back exit that leads to the outside patios, 1 in front by the main streets and the side ones to the left of
the beer tap selection" (9:50 PM); "The image for the exit to the left of beer station" (9:55 PM); "Photos for the benches
by the exit to the left of beer station" (10 PM); "Benches for outside including the exit to go to the car and back"
(10:05 PM); "The new name for this will be called 'Diamond Boulevard' instead of lot 57" (10:10 PM).

Read first: PROJECT_OC_ON_FOOT.md (Lot 57: the Shed 28 x 52 m at x -5148..-5120, z -8394..-8342, the bar along the WEST
wall, the yard EAST via roll-up doors, East Orangewood Ave NORTH, the lot south with aisles from Dupont; the identity
rules), src/onfoot/lot57/* and src/onfoot/main.ts, PROJECT_OC_STYLE_GUIDE.md.

## The references (open every one with the Read tool first)

top-speed-ultra/owner-refs/images/lot57-inside-2026-11-16/:
- bar-tapwall.jpg, hall-wide.jpg, hall-murals.jpg, side-exit-rollups.jpg: OUR design source for the INSIDE (AI renders made
  for the owner, with the "DIAMOND BOULEVARD" sign): teal and deep-blue walls; a long wood-top bar with a dark herringbone
  bar front and mint metal stools; a stainless tap wall of about 40 plain coloured handles under a lit board of tap cards
  (our own drink names); 4 TVs; brass/copper warehouse pendants; exposed wood trusses with skylights and silver spiral
  ducts; a citrus/sunburst geometric mural wall; long reclaimed-wood tables, multicolour metal chairs and high-tops;
  polished concrete; a yellow steel column; a stainless kitchen double door right of the tap wall; the gold
  "DIAMOND BOULEVARD" sign with a gold diamond glyph on deep blue.
- side-patio-benches.jpg and back-yard-benches.jpg: REAL PHOTOS OF A REAL BUSINESS. Use ONLY the generic layout (see
  below). NEVER its logo, name, sign text, wave mural, or its colours as a set (its sky-blue sails/umbrellas and yellow
  posts): use Diamond Boulevard's own palette.

## Build

1. THE RENAME: "Diamond Boulevard" everywhere players see the venue (Go To, HUD, World Map, the pylon at Orangewood and
   Dupont, the A-frame signs, the standalone page's title and copy, docs with a note at the top of PROJECT_OC_ON_FOOT.md;
   history entries stay as written). Internal ids, files, modules and saved keys stay `lot57`; old saves map; one
   display-name constant; tests updated. The sign: gold capitals and a gold diamond glyph on deep blue. Note in the docs
   that the name must be searched before release (no real OC taproom/brewery of that name).
2. THE INSIDE of the Shed from the four interior renders, on Low (cheap), HD and Ultra (the bar's S4 quality bar as the
   reference): everything listed above, the tap wall and bar along the WEST wall as today, the murals on the long walls,
   the trusses/skylights/ducts/pendants, the TVs showing the game's own content (no real sports broadcasts or league marks:
   generic stadium-like footage of our own or the game's leaderboard as today), our own tap-card names, no real brands.
3. THREE SEAMLESS EXITS (walk through with no fade, no load, no teleport, no camera pop, no black/blank frame; the
   inside/outside visibility switch invisible; exposure eased):
   - FRONT: a door on the NORTH face onto the Orangewood sidewalk and the main gate.
   - SIDE: TWO GLASS-PANEL ROLL-UP GARAGE DOORS (aluminium frames, many lites) on the wall LEFT of the tap wall as seen
     from the room (the SOUTH wall near its west end; check against the layout), open by default, onto the SIDE PATIO.
   - BACK: to the BACK YARD (the existing east roll-ups plus a back door) and from it through a gate to the parking lot.
4. THE SIDE PATIO (layout from side-patio-benches.jpg): a broad concrete walk along the building, rows of plain wooden
   picnic tables with attached benches on artificial turf under a long flat steel shade canopy on posts (wood slats
   underneath), tilting square market umbrellas (our palette), swagged string lights building-to-canopy, fan palms, a low
   wood-slat fence; condiment caddies; our own A-frame sign ("Welcome to Diamond Boulevard · seat yourself").
5. THE BACK YARD AND THE WALK TO THE CAR (layout from back-yard-benches.jpg): a wide brick/paver walkway along the building
   with painted floor arrows toward the lot and back; a large field of light-wood picnic tables on turf; big triangular
   shade sails on tall steel posts (our colours), string lights between posts, market umbrellas and patio heaters; palms
   and planting along a slat/corrugated fence; a gate to the lot. Walking from the back exit across the yard to your car and
   back is continuous; the "Car" button walks this path (tap again to skip). Keep the yard's existing lawn games and food
   trucks where they fit (or move them sensibly and say so).
6. CROWD AND SEATS: the new tables, benches, stools and high-tops become seats/spots of the existing kinds (bench, picnic,
   stool, hightop) so sitting, ordering and joining keep working; crowd counts within the venue's budgets.
7. WEBGL CONTEXT RESTORE: register the venue's GPU-drawn targets through the game's `game.onContextRestored(fn)` when
   embedded (PROJECT_OC_TECHNICAL_NOTES.md, Rendering; no second webglcontextrestored listener) and one handler on the
   standalone page; a check that forces a loss/restore inside the venue and verifies a non-black frame.

## Do not edit

src/onfoot/people/* internals, src/preview/hands*, Physics.ts, the sports bar's files (another lane).

## Prove

npx tsc --noEmit (both configs); npm run build (one owner-test mark); npm test -- --only=boot,venues,venues-trips and the
Lot 57 groups; the standalone build (npx vite build --config src/onfoot/vite.config.ts); NEW checks: the display name
everywhere and no "Lot 57" left in player-facing text, old saves mapped, the three exits walkable both ways with no black
or blank frame and no camera jump, the Car button's walk via the back yard, seats usable at the new tables, the context
restore. FRAMES beside each reference (side-by-sides), day and night, at 1280x720 and the phone (390x844 phone viewport
copy, DPR 3): the bar and tap wall, the wide hall, the mural wall, the side roll-ups from inside, the side patio, the back
yard; 10-frame strips through each exit. Log in PROJECT_OC_PROGRESS.md and PROJECT_OC_ON_FOOT.md.
