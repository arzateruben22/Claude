# Ultra graphics, the second leap: the plan (December 27, 2026)

Brief: `ultra-graphics-fable-2026-12-27.md`. The owner's standard, the same day (~2:25 PM PT): "as realistic as it possibly
can with no shortcuts of the objective or lower quality than what maximum graphics can offer - separately also make sure the
game doesn't lag when using ultra graphics" (`owner-refs/DECISIONS.md`).

## What the "before" pictures say (v116, `tools/ultra-views.mjs`, 393 x 852 at 3x, the phone's caps on)
From the seat, upright, the screen is: 13 % roof behind the top bar, 31 % windscreen, 56 % dash, wheel and cabin.
1. **The whole picture is drawn at 590 x 1278 and stretched to 1179 x 2556.** Stair-steps on the pillar, the wheel rim, the
   wires and the gantry; the gauges' numbers are soft; lane lines and far cars are a pixel wide before the stretch. It is on
   100 % of the screen in every view, and it is what "not really HD" is.
2. **The cabin is lit like a model**: one flat black below the dash, a flat orange dash top, no shadow that moves, nothing of
   leather, stitching or carbon up close. 56 % of the screen.
3. **Light without life outside**: one exposure from open road to under a bridge, shade one even fill, the same tone at noon
   and in rain; the concrete is one pale sheet in the chase view.
4. Paint, glass and the wet freeway mirror nothing in particular (Harbor at night already does: approved, untouched).
5. Air: no depth by day, no glow round the freeway's lamps at night, nothing under a bridge.

## The structure
One frame, in this order, all inside today's memory:
`scene (jittered, no MSAA, depth as a texture) -> AO from that same depth -> bloom -> grade and film curve -> temporal
reconstruction up to the screen's buffer -> sharpen, grain -> screen`.
- **Temporal reconstruction replaces MSAA** (`src/game/render/temporal.ts`). The scene keeps today's cost (1.5x on the phone)
  and is rebuilt over time into a 2x buffer: 1.78 times the pixels the owner sees now, calmer than MSAA on what shaders and
  thin things do. Motion is exact without a second draw: the world from depth and the last camera; the player's car and cabin
  as one rigid box; the nearest traffic as boxes; whatever is left is held by a clamp to the new frame (no ghosts).
- **It pays for itself**: no 2x MSAA target (about -15 MB), and the AO stops drawing the near scene a second time (it reads
  the main depth; about -6 MB and several hundred draw calls a frame). 3x on the phone needs about 30 MB more; the sun map's
  colour copy (16 MB) is the first place to find it, as a later step.
- The governor's resolution rung lowers the scene, never the screen's buffer, so a step no longer clears the canvas.

## The steps, by share of the owner's screen for the cost
1. **The picture itself** (100 %): temporal reconstruction as above. New checks: how much a still picture crawls, how long a
   ghost lasts behind a passing car, no smear on lane lines and gauges.
2. **The cabin** (56 %): the sun's shadow moving across dash, wheel and seats (the pillars', the roof's), leather grain,
   stitching and carbon as close detail, the dash in the windscreen by the sun's angle, contact shade under the wheel. Not the
   hands and arms until v117 is merged.
3. **Light with life** (the rest, and the cabin again): exposure that adapts (bridge, night, neon), a film curve and a grade
   by the hour, sky and ground bounce per place, contact shadows.
4. **The houses and buildings beside the road** (owner, ~3:20 PM PT: "Even the outskirts houses need real life improvements
   impersonating realistic houses"): real proportions, windows and doors with depth, eaves, roofs with form, yards, fences and
   driveways, and the sun's light and shade on them; a skyline with form behind.
5. One reflection system for paint, glass and the wet freeway. 6. Air: sunlit haze with depth, shafts under a bridge, glow
   round lamps. 7. Close detail: the road just ahead, barriers, walls.
Three finished beat six begun: 1, 2 and 3 first, each built, reviewed once, repaired once, tested, pushed.

## Proof for each
The eight views before and after in `control/gfx/ultra-graphics-fable-2026-12-27/`, a clip where motion is the point, the
numbers (memory by the model, draw calls, triangles, passes), the brief's tests, and a private test page for the owner's
iPhone: the only judge of speed.
