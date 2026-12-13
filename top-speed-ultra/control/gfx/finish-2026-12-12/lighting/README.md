# Freeway lighting and instruments

[Compare the captures](lighting.jpg) at full size. Rows 1–5 compare Ultra builds `3a35f99` and `bd58656` at the same camera pose, hour, clear weather, traffic seed and lamp levels. Portrait row 6 and phone textures in row 8 use `3a35f99` and `9353385`. Row 7 isolates the hand clearance change from `bd58656` to `9353385`.

## Isolated checks

Six production builds passed. Headless Chromium with SwiftShader passed five Ultra pairs, a Retro Low pair and instrument checks at both texture resolutions. The phone and high textures reported 175 mph, TCS off and a left turn in 350 ft. Unchanged readings triggered no redraw.

| Ultra measurement | Before | After |
| --- | ---: | ---: |
| Largest probe face, calls | 169 | 171 |
| Largest probe face, triangles | 208,732 | 209,480 |
| Materials using the probe | 25 | 32 |
| I-405 day chase, calls | 1,066 | 1,067 |
| Adjacent lane detail correlation | 0.580 | 0.432 |

The correlation averages the two neighbouring lane pairs in rows 298–345 of the first capture, filtering out fine grain and broad tyre paths. Lower correlation means less repeated detail. The day chase reflected 15 cars and 16 crowns. The night views used seven lamp projections. Each Ultra view added one main draw and 80–194 triangles. The Ultra buffers total 30,676 bytes at capacity. Retro Low stayed at 388 calls, adding 66 triangles and no probe or projected shadows.

## Reproduction

Run `npm run build` at each revision and copy `dist/` aside after each build. Set `BEFORE` and `AFTER` to the frozen HTML files for `3a35f99` and `bd58656`. From the game directory run

```sh
d=control/gfx/lighting-2026-12-12
node "$d/views.mjs" "$BEFORE" before ultra
node "$d/views.mjs" "$AFTER" after ultra
node "$d/dash.mjs" 3a35f99 9353385
```

For the Retro pair repeat the cabin view with `low cabin`, `landscape: false`, `dpr: 2` and `style: 'retro'`. For row 7, set `topMph: 175`, `dest: 'Dana Point'`, `nextMi: 0.07` and test both turns. The digits, arrow and unit now clear the thumbs with the wheel straight. Both row 7 builds rendered 388 calls and 1,224,547 triangles at this pose. Archived PNGs and logs are in `tests/out/finish/visuals/`.

The projected vehicle silhouettes approximate shadows on the road. Fixed scenery retains the existing sun map. A turned wheel can still mask the instruments. The right paddle has a dotted edge. SwiftShader cannot establish device frame time.
