# Brief: Sunday's car work (2026-12-06), two passes in parallel

The owner's words and pictures: `owner-refs/DECISIONS.md` (the entries of 2026-12-03) and
`owner-refs/images/{garage-wide-2026-12-03,rovente-2026-12-03,hypercar-seat-2026-12-03,hypercar-hood-2026-12-03}/`.
The list: `PROJECT_OC_HANDOFF.md` "Sunday 2026-12-06". Starting point: `claude/pursuit-one` 0f00a1d or later (the preview
link's twelfth version: cars passes 1-2 merged). Earlier notes: `control/gfx/cars-pass1/README.md`,
`control/gfx/cars-pass2/README.md` (tools, hashes, method). Our own brands; no real car's shapes; never invent results.

## Pass A: the OC Hypercar from the driver's seat (items 6, 7, 8)
1. **The wheel, rebuilt to the owner's render** (`hypercar-hood-2026-12-03/01-wheel-reference.webp`; the section "The
   wheel" of `owner-refs/briefs/hypercar-hood-seat-2026-12-03.md`): carbon on the rim's top and flat bottom, the
   light-blue marker, white end caps, black leather grips with blue stitching, brushed silver upper spokes, the dark
   bottom spoke with its two light lines in a V, a plain gloss-black hub with **no emblem** (the owner sends a new one
   later), the switch panels as in the render.
2. **The white line** along the rim's bottom left when the wheel turns left (`hypercar-seat-2026-12-03/`): find what it
   is (an end cap, a seam, the sleeve behind) and fix it, turning both ways, Retro and Ultra.
3. **The cluster's speed digits garbled at speed** (the "19" and a broken block in the same picture): fix the redraw so
   the digits always read the speed; add a check that reads the cluster's digits against the speed at a 2- and a
   3-digit speed.
4. **The hood from the seat**, to the owner's written direction (`owner-refs/briefs/hypercar-hood-seat-2026-12-03.md`,
   verbatim there): the silhouette first, then one recessed vent inside each fender, then the paint; the outside hood
   kept as the garage shows it.
Proof: seat pairs beside the owner's pictures on Retro Low and Ultra (straight, turned left, turned right; by day),
outside pairs showing the hood unchanged or better, costs, the other cars' geometry hashes unchanged.

## Pass B: the Rovente, then every other car as HD as the hypercar (items 4, 5, 7 for the Rovente, 2)
1. **The Rovente from the seat** (`rovente-2026-12-03/01-seat-hand-dash.webp`): the left hand pushed into the wheel and
   dash: every finger and the palm clear of every surface at the wheel's rest and turned both ways (the suite's hands
   check measures the rim only: widen it to the dash and the column); the digital dashboard wholly in view and not cut by
   the body or the wheel.
2. **The Rovente's tail** (`rovente-2026-12-03/02-chase-rear.webp`): a metal mesh rear grille and the detail of an
   exotic hypercar's rear (our own design; keep the front and rear from the owner's sheet and its chevron lamps):
   chase pairs by day and night.
3. **The Rovente's hood from the seat**, on the principle of the hypercar's direction (a clean, shallow band beyond the
   windscreen base, its own shapes from the owner's sheet, the lane markings clear).
4. **Then the Rossini GT, Folata, Tempesta and Vela E up toward the OC Hypercar's finish** ("make sure all the other cars
   are as HD as possible"; the hypercar in `garage-wide-2026-12-03/01-oc-hypercar-wide.webp` is the bar): on the garage
   display (the cabin black through the glass on the stage, the Vela E's thin lamps) and in the game; rank and fix from
   the top, within `src/preview/spec.ts`'s budgets.
Proof: as pass A, plus garage-stage pairs at phone size for each car changed.

## Both passes
- Pass A changes the OC Hypercar only; pass B never changes it. Both edit shared files (`car-body.ts`, `car-shape.ts`,
  `cockpit.ts`): keep each change inside the car's own branch of the code (its own case, shape keys or functions), don't
  reformat or move shared code, so the two merge cleanly.
- `Game.drawStage`, `src/ui/*` and `src/game/render/style.ts` are not to be changed (a per-material flag there only if a
  change can't be made otherwise, said in the report).
- Checks on the start and final builds: `tsc` on both configs; `GAME_HTML=<copy> node tests/regression.mjs
  --only=boot,render,scarlatta,store-founders,progression`; `--only=phone '--check=garage|Founder Edition card|steering wheel|forearms'`.
  Known: `sleeves from the seat on a phone` fails (not to chase); `Retro seat view, every car ... ray probe` failed once
  in a group run and passed alone twice: if it fails, rerun it alone and report both.
