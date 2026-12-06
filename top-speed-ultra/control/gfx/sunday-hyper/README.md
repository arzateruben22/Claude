# Sunday pass A: the OC Hypercar from the driver's seat (2026-12-06 PT)

Brief: `owner-refs/briefs/sunday-cars-2026-12-06.md` ("Pass A", "Both passes") and the owner's words in
`owner-refs/briefs/hypercar-hood-seat-2026-12-03.md`. Pictures: `owner-refs/images/hypercar-hood-2026-12-03/`,
`hypercar-seat-2026-12-03/`, `garage-wide-2026-12-03/`. Branch `claude/sunday-hyper`, cut from `claude/pursuit-one` at
`6264ea81`. The OC Hypercar only; the Rovente and the other four cars are pass B's.

**Status: in progress (notes kept current as each change lands).**

## Tools (this folder)

- `frames.mjs`: cars pass 1's `frames.mjs` with the wheel posed (the physics' steering angle held while the world is
  held: `--steer=straight,left,right`, 0.6 rad of wheel each way), Retro Low (`retro`) and Ultra (`ultra`), the seat,
  hood and chase cameras; 390 x 844 at DPR 2, Free Drive on the I-405 North at 40 m/s, by day.

## Checks on the starting build (`6264ea81`, frozen copy)

(filled in below as they run)

## Changes

### 3. The cluster's speed digits at speed (item 6, second half)

- **What the owner's picture shows** (`hypercar-seat-2026-12-03/seat-retro-steering-left.webp`, at about 190 mph): the
  speed reads "19" and a white block, and the display's fixed parts (the MPH under the speed, the arc's ticks and
  numerals) are gone while the live ones (kW, TCS and ABS, the bars, the road's name) are there. The display
  (`src/preview/car-dash.ts` `hyperDash`) redrew by laying a base drawn once at load (its own canvas) over the last frame
  and drawing the live text on it. With that base blank, nothing clears: every speed shown piles on the last and the
  changing digits fill to a white block, which is the owner's picture. A browser can drop a 2D canvas's pixels (a lost and
  restored context, under memory pressure); this was not reproduced on a phone here, only simulated (below).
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

## Tried and dropped

## Left
