# Sunday pass A: the OC Hypercar from the driver's seat (2026-12-06 PT)

Brief: `owner-refs/briefs/sunday-cars-2026-12-06.md` ("Pass A", "Both passes") and the owner's words in
`owner-refs/briefs/hypercar-hood-seat-2026-12-03.md`. Pictures: `owner-refs/images/hypercar-hood-2026-12-03/`,
`hypercar-seat-2026-12-03/`, `garage-wide-2026-12-03/`. Branch `claude/sunday-hyper`, cut from `claude/pursuit-one` at
`6264ea81`. The OC Hypercar only; the Rovente and the other four cars are pass B's.

**Status: in progress (notes kept current as each change lands).**

## Tools (this folder)

- `frames.mjs`: cars pass 1's `frames.mjs` with the wheel posed (the physics' steering angle held while the world is
  held: `--steer=straight,left,right`, 0.6 rad of wheel each way), Retro Low (`retro`) and Ultra (`ultra`), the seat,
  hood and chase cameras; 390 x 844 at DPR 2, Free Drive on the I-405 North at 40 m/s (90 mph), by day.
- `pair.py`, `sheet.py`: cars pass 1's, writing here.
- Used as they are: cars pass 1's `cost.sh`, cars pass 2's `garage-shoot.mjs`, `src/preview/test-car-geo.ts`
  (`&part=cockpit` for the interior).

## Changes

### 1. The wheel, rebuilt to the owner's render, no hub emblem (item 8)

The owner (2026-12-03): "replicate the new steering wheel reference image as well too, we can take off the sign n the
middle for now and we'll add a new one later" (`hypercar-hood-2026-12-03/01-wheel-reference.webp`).

- **Files.** `src/preview/cockpit.ts` (the hypercar's materials and its branch of the wheel), `src/preview/wheel-sport.ts`
  (the luxury wheel's functions, which only the hypercar builds: `addSportHub` `plain`, `addSportCentre` emblem
  `'plain'`, `addSportSpokes` upper `'silver'`, `hornMat`, the hypercar's right pad).
- **What, against the render:**
  - the rim's carbon a blue-grey twill (the tint from steel to a blue, the weft's tows lighter: 0x86a9e6, split 0.26);
  - the 12 o'clock marker 32 mm (25 before), light blue;
  - the end caps gloss white (polished silver before), 12.5 mm (9 before), still on the carbon's side, clear of the hands;
  - no lights on the rim at rest: the shift lights are hidden until lit (a dead front: the lens fully clear while dark,
    opaque while lit; drawn every frame either way, so no shader compiles mid-drive);
  - brushed silver upper spokes from the hub's upper flank up into the rim under each hand (where the brushed paddles
    behind the wheel showed through before), behind the gloss arm's face;
  - the bottom spoke dark grey satin (gloss black before) with its two light lines in a V (kept);
  - the hub a plain gloss-black cushion, pillowed, in a slim gloss frame with a dark parting line, and only the render's
    small horn mark low on it: the blade emblem, the chrome bezel, the hub's stitching and the ice light under the hub
    are off;
  - the switch panels as the render's: the left pad's direction arrows (kept), the right pad's phone / voice / menu
    (voice now a speech bubble, a microphone before), the knobs ringed in lit ice blue (the accent's material, which lit
    the strip under the hub before), the toggles (kept). The left knob still shows the handling profile and the right
    one the Thrust tank (the render's "100"): the game's own readouts.
- **Check changed.** `tests/regression.mjs` `steering wheel: each car's parts by name...`: the hypercar's hub is no longer
  asked for its stitching (`wheel-hub-stitch`): the render's hub has none. Every other part it names is still there (the
  badge is the horn mark, with its picture; the accent the knobs' rings, still #7cc8ff; the insert the bottom spoke).
- **Pairs** (`before-` / `after-`, the seat, 390 x 844 at DPR 2, by day; the starting build and this change alone):
  `wheel-seat-retro-straight`, `-retro-left`, `-retro-right`, `wheel-seat-ultra-straight`, `-ultra-left`,
  `-ultra-right`.

### 2. The white line along the rim's bottom turning left (item 6, first half)

The owner (`hypercar-seat-2026-12-03/seat-retro-steering-left.webp`): "fix the white line when serving left at the
bottom of the steering wheel".

- **Found** (from the seat on Retro Low, the wheel turned left 0.6 rad, parts and shader terms switched off one at a
  time in the game: scratch `diag/line-retro`): with the end caps hidden the line stays; with the rim carbon's hard
  specular spot off it goes, and the white streak on the top's carbon with it. It is Retro's hard sun spot
  (`render/style.ts` draws one on a material whose clear coat is over 0.3; the rim carbon's is 0.55): on a round tube a
  thin bright line along it wherever the tube faces the sun's half-angle, and the flat bottom turned left lies along it.
  Not a cap, a seam or the sleeve.
- **File.** `src/preview/cockpit.ts`: the rim's flat bottom is its own material (`carbonLow`, the rim carbon with its
  clear coat at 0.3), so Retro draws no spot on it and Ultra a calmer sheen there, as the render's satin bottom; the
  top keeps its gloss (the render shows a highlight there). Nothing in `style.ts` changes.
- **Measured** (Retro Low, the 780 x 1688 frame, near-white pixels (all channels over 200) in the box x 300-720,
  y 1150-1500, the right sleeve included): turned left 25,918 (change 1's build) to 22,271; straight 5,163 and turned
  right 2,596 on both.
- **Pairs** (change 1's build and this change): `line-seat-retro-left` (the fix), `-retro-right`, `-retro-straight`,
  `line-seat-ultra-left`, `-ultra-right`, `-ultra-straight` (Ultra had no white line; the bottom's sheen is calmer).

### 3. The cluster's speed digits at speed (item 6, second half)

- **What the owner's picture shows** (the same screenshot, at about 190 mph): the speed reads "19" and a white block,
  and the display's fixed parts (the MPH under the speed, the arc's ticks and numerals) are gone while the live ones
  (kW, TCS and ABS, the bars, the road's name) are there. The display (`src/preview/car-dash.ts` `hyperDash`) redrew by
  laying a base drawn once at load (its own canvas) over the last frame and drawing the live text on it. With that base
  blank, nothing clears: every speed shown piles on the last and the changing digits fill to a white block, the owner's
  picture. A browser can drop a 2D canvas's pixels (a lost and restored context, under memory pressure); that was not
  reproduced on a phone here, only simulated (below), so the cause on his iPhone is the likely one, not a measured one.
- **File.** `src/preview/car-dash.ts` `hyperDash`: the OC Hypercar's display (the ice palette) draws its base into the
  frame itself on every redraw (no cached canvas), so each redraw starts from the whole face. The Rovente's red display
  (the same painter) keeps its cached base: pass A changes the hypercar only (see "Left").
- **Check (new, `tests/regression.mjs`, render group):** `the OC Hypercar's cluster digits read the speed (64 and 190
  mph, after a climb through the speeds; again with its cached canvases blank)`. The car held, its speed set and the
  frame loop left to feed the cockpit; the figure is read from the display canvas's pixels (`clusterSpeedInPage`: each
  glyph matched against the ten digits drawn in the same font) after a climb of 52 to 64 and 178 to 190 mph, then the
  same with every canvas the display copies from read as blank (`drawImage` into the display's canvas draws nothing).
  Start build: the plain readings pass, the blank-cache ones fail (`with its cached canvases blank, 64 mph read as "?"
  (match 0.13, shown 64); with its cached canvases blank, 190 mph read as "?" (match 0.1, shown 190)`: one merged
  blob). This change: `64 mph read "64" (0.97/1), 190 mph read "190" (0.93/1/1), blank cache 64 mph read "64" (0.97/1),
  blank cache 190 mph read "190" (0.93/1/1)`.
- **Pairs** (the starting build and this change, Retro Low, the seat at 190 mph after a climb, with the display's cached
  canvases blank as above): `cluster-seat-190-blank-cache` (the owner's "19" and block, reproduced, and fixed),
  `cluster-canvas-190-blank-cache` (the display's canvas itself); `cluster-seat-190` (plain, the same on both).

## Tried and dropped

## Left
