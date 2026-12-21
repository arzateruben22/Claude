# Vega & Vinnie’s parking court · 21 December 2026 PT

## Ranked audit on the frozen e07d412a build

1. At the back door, an unmarked asphalt expanse fills almost half of the phone. Wheelchair signs disappear when viewed from the entrance. The three nearest blue bays read as one blue patch.
2. At 21:00 on Saturday, amber circles float over blacktop. The nearest parked cars are dark blue shapes in front of the brighter concrete. The shop fronts and poles give little indication of a path to the bar.
3. The aisle view uses plain parked shells. Windows lack pillars, wheels have no hubs, and there is no approach cue connecting the car view to the back door.

## What to look for

Open the matching `before` and `after` sheets for each width and preset. The top row looks out from the back door. The bottom row shows the drive down Claudina Court. Day is on the left and night on the right. Low on foot pairs with Retro Low behind the wheel. Each plate is JPEG quality 80, with wide frames reduced to fit.

- Follow the ivory crossing edged in amber to the three accessible bays. The signs now read from both sides. Asphalt repairs break up the wide foreground on foot.
- Look for the teal parking blades and their warm and cool edge strips. The lamp heads and pavement pools now carry a little of the street light onto parked cars at night. Retro retains stepped shading.
- Check the pillars, hubs, plates and headlamp lenses on the driving shells. The additional approach mesh has 450 triangles, reuses a district material and leaves High alone. No new textures, light passes or car models.

The crossing and parking blades come from one layout in metres. The parking court keeps its smaller footprint and both doors. The surrounding shops, pedestrians and approach geometry still use the existing district and venue renderers.

## Reproduction

Freeze `npm run build` and `npx vite build --config src/onfoot/vite.sportsbar.config.ts` separately. For each version, set `tag` to `before` or `after`, and `game` and `bar` to the corresponding frozen HTML paths.

```sh
node tests/vv-court.mjs --view=walk --html="$bar" --tag="$tag"
node tests/vv-court.mjs --view=drive --html="$game" --tag="$tag"
node tests/vv-court.mjs --view=walk --html="$bar" --tag="$tag" --times=sunset --q=low,hd,ultra --widths=393
node tests/vv-court.mjs --view=step --html="$game" --tag="$tag"
node tests/vv-court.mjs --view=step --q=ultra --html="$game" --tag="$tag"
node tests/vv-court.mjs --view=step --q=ultra --step375 --html="$game" --tag="$tag"
node tests/phone-budget.mjs "$game" --graphics=retro
```

## Cost

Frozen builds, same camera positions in Playwright Chromium with SwiftShader. Court stills at DPR 1 include the current crowd and traffic. These are frame samples. GPU MiB estimates are resident at capture because a resize would carry a wider frame's peak into the next phone view. The phone checks below use separate contexts. The historic 375 handoff runs at DPR 1 and the 393 checks at DPR 3. None of these are hardware readings.

| View | Preset | Time | Width | Calls | Triangles | GPU MiB |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| walk | low | day | 375 | 81 → 82 | 110,644 → 111,026 | 83.4 → 83.4 |
| walk | low | day | 1440 | 113 → 114 | 177,459 → 164,393 | 108.6 → 107.5 |
| walk | low | night | 375 | 80 → 81 | 129,503 → 129,885 | 90.6 → 90.6 |
| walk | low | night | 1440 | 112 → 113 | 183,253 → 183,635 | 110.3 → 110.3 |
| walk | ultra | day | 375 | 314 → 316 | 1,061,160 → 1,061,204 | 268.5 → 268.4 |
| walk | ultra | day | 1440 | 383 → 385 | 1,397,070 → 1,397,306 | 363.9 → 363.9 |
| walk | ultra | night | 375 | 321 → 323 | 932,440 → 932,484 | 271.1 → 271.1 |
| walk | ultra | night | 1440 | 380 → 382 | 1,284,308 → 1,284,352 | 365.9 → 365.9 |
| drive | retro | day | 375 | 127 → 128 | 267,102 → 267,552 | 70.4 → 70.5 |
| drive | retro | day | 1440 | 145 → 146 | 327,357 → 357,107 | 90.9 → 90.9 |
| drive | retro | night | 375 | 131 → 132 | 338,584 → 339,034 | 71.4 → 71.4 |
| drive | retro | night | 1440 | 149 → 150 | 357,787 → 358,237 | 91.1 → 91.1 |
| drive | ultra | day | 375 | 230 → 232 | 596,460 → 597,360 | 237.4 → 236.5 |
| drive | ultra | day | 1440 | 262 → 264 | 687,888 → 688,788 | 323.3 → 323.4 |
| drive | ultra | night | 375 | 236 → 238 | 692,067 → 692,967 | 239.7 → 239.7 |
| drive | ultra | night | 1440 | 268 → 270 | 742,439 → 743,339 | 325.6 → 325.6 |
| walk | low | sunset | 393 | 81 → 82 | 113,392 → 113,774 | 84.3 → 84.3 |
| walk | hd | sunset | 393 | 171 → 172 | 487,234 → 487,412 | 202.8 → 202.8 |
| walk | ultra | sunset | 393 | 319 → 321 | 1,158,802 → 1,158,846 | 273.9 → 273.9 |

The Retro day sample at 1440 includes 27 → 32 live traffic vehicles, so the additional 29,750 triangles include a changed traffic population. The three other Retro comparisons isolate the expected extra draw call and 450 triangles. Ultra draws the same 450 triangles twice, adding two calls and 900 rendered triangles. The Low walk uses one additional call and the Ultra walk two. Culling and crowd changes account for variation between these frame counts and the static trim cost.

`node tests/vv-court-geometry.mjs` passed 2/2 on the new mesh, including the 18 crossing strips, 48 lit sign faces and release on a quality change. `node tests/venue-batches.mjs` passed 7/7 on each build. The production game, standalone bar and `npx tsc --noEmit -p tsconfig.game.json` built or checked successfully.

## Phone and lot checks

At 393 × 852, DPR 3 requested, Retro Low chose a 786 × 1704 drawing buffer. `tests/phone-budget.mjs` reported no page errors in either build. The rotating menu sampled 104.2 → 102.3 MiB peak. Pursuit stayed at 130 → 130 MiB peak, 94.8 → 94.8 MiB resident, 377 → 377 draw calls and 802k → 807k triangles. The rotating menu and live Pursuit traffic vary between runs.

At the actual court the handoff probe resets the peak, parks, waits for the staged venue, gets out, and takes six walking samples. The estimate includes both renderers during overlap.

| View | Parked MiB | On foot MiB | Peak MiB |
| --- | ---: | ---: | ---: |
| Retro Low 393 DPR 3 | 120 → 120 | 136.7 → 136.7 | 136.7 → 136.7 |
| Ultra 393 DPR 3 | 248.1 → 248.1 | 372.5 → 372.5 | 375.6 → 375.6 |
| Ultra 375 DPR 1 | 207.3 → 207.4 | 271.4 → 271.4 | 274.5 → 274.5 |

Both 375 Ultra steps passed. The unrounded peak decreased by 35,870 bytes, from 287,862,713 to 287,826,843.

Both Ultra handoffs at 393 DPR 3 fail the unchanged 296 MiB assertion by 79.6 MiB. The historical 296.1 MiB reference was 375 × 812 at DPR 1. The earlier 393 DPR 3 V&V walk was also above that threshold at 372.1 MiB (see `PROJECT_OC_HANDOFF.md`). The extra lot detail leaves the 393 step peak unchanged to one decimal place. The Ultra memory issue remains open.

## Focused regression

- `node tests/sportsbar-s4.mjs --only=budgets --presets=low,hd --page="$bar"` passed 5/16 before and 5/16 after. Low TV was 123 → 123 pass calls against 118, overhead 123 → 124 in landscape and 122 → 123 in portrait. Low patio reported 34 of 36 live guests in both. The seven HD views reported 67 of 70 in both. The suite checks guest count before drawing cost.
- Across the Low rows the largest full frame was 124 → 125 calls, with a maximum of 168,273 → 168,495 triangles. Both remain under 150 calls and 250,000 triangles. At the stall the Low and HD frames held at 122 and 222 calls respectively. At the patio Low went 78 → 79 and HD 147 → 148. The source tests and caps are unchanged.
- `BAR_HTML="$bar" node tests/sportsbar.mjs --only=cars` passed 3/3 both times. The same 18 parked cars kept their model, colour and transform through the HD to Ultra switch.

The original drive probe moved from Harbor and sampled after just 0.25 s. It correctly failed on zero live cars in both builds. The corrected fixture simulates 1.8 s at the court for two 0.85 s local traffic seeding windows. Every driving sample still requires positive calls, triangles and traffic. The test for the walk requires a nonempty parked fleet.

All 16 day and night comparisons passed. Each of the four sheet pairs shows four comparisons. Three additional 393-wide evening checks passed on each build. The sunset fixture uses Saturday 17:45, when the lot was already dark, with 34 parked cars on each preset.

The old game and bar are frozen from `e07d412a`. The after frames use `93abf83b`. The subsequent integration moved the trim hook below the approach check within the same stream tick so the house branch can merge. It left the mesh and venue rendering unchanged.
