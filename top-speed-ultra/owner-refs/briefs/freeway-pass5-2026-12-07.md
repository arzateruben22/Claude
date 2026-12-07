# Brief: freeway graphics pass 5 (queued 2026-12-07 ~6:50 AM PT; started ~8:50 AM PT)

The owner's standing word: "keep rendering freeway graphics and car graphics both outside and inside" (2026-12-07
~12:50 AM PT) and "Keep rendering graphics". Pass 4 (`freeway-pass4-2026-12-06.md`, notes
`control/gfx/freeway-pass4/README.md`) was wrapped up early at ~6:05 AM PT when the owner's hood request came in; its
items 1-3 are merged on `claude/pursuit-one` (merge 56328819). This pass picks up what it left.

Start from `claude/pursuit-one` at 269f77eb or later (preview version 25). Method: `owner-refs/briefs/graphics-passes-2026-12-01.md`. Retro
Low first, then Ultra; phone 390 x 844 and 844 x 390, DPR 2; day, sunset, night. Before/after pairs with each frame's
draw calls and triangles; notes in `control/gfx/freeway-pass5/`.

1. **Verify pass 4's item 4 patch** (`control/gfx/freeway-pass4/pass5-item4-wip.patch`, written, never shot):
   - Retro's headlight pool at night (a grey dithered puff with a hard outline). **Careful:** the car pass
     (`control/gfx/cars-pass-2026-12-07/`, commit d927118e) already softened that pool's outline in `style.ts` after
     the patch was written. Rebase the patch onto it, shoot both, keep whichever reads best, or drop it.
   - Ultra and standard's night sky: black above a navy mountain range that is lighter than the sky. The patch adds a
     glow low in the sky and darkens the range.
2. **Ultra's mountain range by day**: one flat tone.
3. **Pass 4's own "looks worse" list**: the street-lamp glints in the environment map also show on roads with no
   lamps (the road lifts ~8 levels); the oleander's pink flowers darken with its leaves; where two clouds' bases are far
   apart both still show. Fix what is cheap; note the rest.
4. **Pass 3's remaining items** (`control/gfx/freeway-pass3/README.md`, "What is left": what pass 4 did not reach).

Not this pass: the cabins going darker at night now that the ground no longer lights them from below (the headliner,
the wheel's lower rim): that is cockpit work and goes to the car pass's night recheck (item 4 of
`cars-graphics-pass-2026-12-07.md`).

Rules: no new render pass; don't touch car bodies, paint, cockpits, the garage, the menu or the people. Tests:
`--only=boot,render,perf,pursuit` on the start and final builds.
