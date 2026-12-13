# Anaheim from the road · December 13, 2026 Pacific

These are stationary captures from the single-file game, in headless Chromium with Playwright and SwiftShader. The control is PR #12 at `cb669fe` (web SHA-256 starts with `080032c2ee94`). The first integrated build is `ab4955a` (`c2a9c30280b3`). The last lighting pass is `3ee05d3` (`700ab72aca48`). The two freeway comparisons isolate the tree change in `64317c4` on the same control.

## What is tied to a real place

- **Harbor, Katella and the resort corridor.** The route and lots come from the project's licensed extract. Road 35 corresponds to Disney Way. Its display name remains “Anaheim” under the existing naming decision. The paired masts, banners, palms, glass, landscaping, hotel entries and window lights are original treatments. The banners are decorative, separate from the signal boards.
- **Platinum Triangle.** A single stadium follows the existing footprint across the rolling window, with cantilevered trusses, a lit concourse and floodlights. Four parking boundaries and 25 aisle fragments come from the checked-in Overture data. Seven decorative parking lights are illustrative. See the [rebuild tool](../../../tools/anaheim/ballpark-lots.mjs).
- **South Claudina Way.** The cantina uses building 61 and the existing on-foot venue for its entrance, arcade and pylon. The owner's reference photos informed the black walls, warm courtyard, hedges and roadside setting. The in-game name stays Vega & Vinnie’s.
- **Lot 57.** This is the Golden Road-inspired venue in the game. The street version places the Shed roughly 19 m east of the on-foot position on the mapped warehouse to keep the arrival aisle open. The interiors and on-foot origin are unchanged. The signs and yard are original.
- **Beyond these streets.** Distinct shop, resort and industrial frontages share the same mesh builder. Freeway trees have a warmer top and cooler inner foliage. The Pacific returns to its previous visibility after an inland overlap.

## Matched views

The road camera sits just ahead of the bonnet at 1.65 m. Some views look toward the venue through the side window. The city run uses a fixed seed, clear weather and the clock preset in the filename. Traffic is deliberately cleared for repeatability before each placement. Most of these stills are empty of moving cars. They cannot establish live traffic density. Clouds may change. The [camera log](cameras.csv) records the rendered dimensions, placements, traffic counts and draw costs.

| Location | Original | Revised |
|---|---|---|
| 1 · Harbor · Retro day | [![Original Harbor · Retro day](before/01-retro-harbor-day.png)](before/01-retro-harbor-day.png) | [![Revised Harbor · Retro day](after/01-retro-harbor-day.png)](after/01-retro-harbor-day.png) |
| 2 · Harbor · Ultra night | [![Original Harbor · Ultra night](before/02-ultra-harbor-night.png)](before/02-ultra-harbor-night.png) | [![Revised Harbor · Ultra night](after/02-ultra-harbor-night.png)](after/02-ultra-harbor-night.png) |
| 3 · Disney Way · Retro night | [![Original Disney Way · Retro night](before/03-retro-resort-night.png)](before/03-retro-resort-night.png) | [![Revised Disney Way · Retro night](after/03-retro-resort-night.png)](after/03-retro-resort-night.png) |
| 4 · Disney Way · Ultra day | [![Original Disney Way · Ultra day](before/04-ultra-resort-day.png)](before/04-ultra-resort-day.png) | [![Revised Disney Way · Ultra day](after/04-ultra-resort-day.png)](after/04-ultra-resort-day.png) |
| 5 · Gene Autry · Retro day | [![Original Gene Autry · Retro day](before/05-retro-platinum-day.png)](before/05-retro-platinum-day.png) | [![Revised Gene Autry · Retro day](after/05-retro-platinum-day.png)](after/05-retro-platinum-day.png) |
| 6 · Claudina · Ultra day | [![Original Claudina · Ultra day](before/06-ultra-claudina-day.png)](before/06-ultra-claudina-day.png) | [![Revised Claudina · Ultra day](after/06-ultra-claudina-day.png)](after/06-ultra-claudina-day.png) |
| 7 · Harbor at 375 px · Retro day | [![Original Harbor at 375 px · Retro day](before/07-retro-harbor-phone-day.png)](before/07-retro-harbor-phone-day.png) | [![Revised Harbor at 375 px · Retro day](after/07-retro-harbor-phone-day.png)](after/07-retro-harbor-phone-day.png) |
| 8 · Lincoln · Ultra day | [![Original Lincoln · Ultra day](before/08-ultra-lincoln-day.png)](before/08-ultra-lincoln-day.png) | [![Revised Lincoln · Ultra day](after/08-ultra-lincoln-day.png)](after/08-ultra-lincoln-day.png) |
| 9 · Cantina · Retro day | [![Original Cantina · Retro day](before/09-retro-cantina-day.png)](before/09-retro-cantina-day.png) | [![Revised Cantina · Retro day](after/09-retro-cantina-day.png)](after/09-retro-cantina-day.png) |
| 10 · Cantina · Ultra night | [![Original Cantina · Ultra night](before/10-ultra-cantina-night.png)](before/10-ultra-cantina-night.png) | [![Revised Cantina · Ultra night](after/10-ultra-cantina-night.png)](after/10-ultra-cantina-night.png) |
| 11 · Lot 57 · Retro night | [![Original Lot 57 · Retro night](before/11-retro-lot-night.png)](before/11-retro-lot-night.png) | [![Revised Lot 57 · Retro night](after/11-retro-lot-night.png)](after/11-retro-lot-night.png) |
| 12 · Lot 57 · Ultra day | [![Original Lot 57 · Ultra day](before/12-ultra-lot-day.png)](before/12-ultra-lot-day.png) | [![Revised Lot 57 · Ultra day](after/12-ultra-lot-day.png)](after/12-ultra-lot-day.png) |
| 13 · Ballpark · Retro night | [![Original Ballpark · Retro night](before/13-retro-ballpark-night.png)](before/13-retro-ballpark-night.png) | [![Revised Ballpark · Retro night](after/13-retro-ballpark-night.png)](after/13-retro-ballpark-night.png) |
| 14 · Ballpark · Ultra day | [![Original Ballpark · Ultra day](before/14-ultra-ballpark-day.png)](before/14-ultra-ballpark-day.png) | [![Revised Ballpark · Ultra day](after/14-ultra-ballpark-day.png)](after/14-ultra-ballpark-day.png) |
| 15 · I-5 South · Retro | [![Original I-5 South · Retro](before/15-retro-i5s.png)](before/15-retro-i5s.png) | [![Revised I-5 South · Retro](after/15-retro-i5s.png)](after/15-retro-i5s.png) |
| 16 · CA-133 North · Ultra | [![Original CA-133 North · Ultra](before/16-ultra-ca133n.png)](before/16-ultra-ca133n.png) | [![Revised CA-133 North · Ultra](after/16-ultra-ca133n.png)](after/16-ultra-ca133n.png) |
| 17 · Stadium from Orangewood · Ultra | [![Original Stadium from Orangewood · Ultra](before/17-ultra-gallery-stadium-day.png)](before/17-ultra-gallery-stadium-day.png) | [![Revised Stadium from Orangewood · Ultra](after/17-ultra-gallery-stadium-day.png)](after/17-ultra-gallery-stadium-day.png) |
| 18 · Lot 57 from Orangewood · Retro | [![Original Lot 57 from Orangewood · Retro](before/18-retro-gallery-yard-day.png)](before/18-retro-gallery-yard-day.png) | [![Revised Lot 57 from Orangewood · Retro](after/18-retro-gallery-yard-day.png)](after/18-retro-gallery-yard-day.png) |
| 19 · Disney Way · Ultra night | [![Original Disney Way · Ultra night](before/19-ultra-resort-night.png)](before/19-ultra-resort-night.png) | [![Revised Disney Way · Ultra night](after/19-ultra-resort-night.png)](after/19-ultra-resort-night.png) |
| 20 · Katella · Retro day | [![Original Katella · Retro day](before/20-retro-gallery-katella-day.png)](before/20-retro-gallery-katella-day.png) | [![Revised Katella · Retro day](after/20-retro-gallery-katella-day.png)](after/20-retro-gallery-katella-day.png) |

## What the comparison showed

A fresh GPT-6.3 Astra reviewer saw the 16 pairs above numbered 01–16 with the build order hidden. The four additional views were kept out of the scoring. The first eight show street readability and character, the next six cover destinations, and the last two show freeway foliage. The following scores are subjective still-image assessments on a 100-point scale.

| Measure | Control | Final |
|---|---:|---:|
| Streets and character · 50% | 58.5 | 71 |
| Destination identity and lighting · 37.5% | 29.5 | 73 |
| Freeway foliage · 12.5% | 60 | 61 |
| **Weighted score** | **47.8** | **70.5** |
| Retro only | 53.4 | 76 |
| Ultra only | 42.3 | 65 |

An earlier independent review of the same control against the first integrated pass scored 41.9 → 62.3 (Retro 47 → 67, Ultra 37 → 58). The different control marks show why the two reviews cannot isolate the last lighting change. Neither reviewer is a local playtester.

Both reviews saw a stronger sense of place at the cantina, taproom and stadium. Harbor, the resort and Lincoln still need more distinctive frontage to be recognizable unaided. The second reviewer preferred the original Lot 57 sign by day, rated I-5 a visual tie and found Ultra's shadows, vegetation and night exposure less convincing than Retro's stylised look. The [handoff](../../../PROJECT_OC_HANDOFF.md) lists specific places to inspect on a drive.

## Costs and reproducibility

The [37 rolling windows](tiles.csv) count **all** street geometry attributes and index buffers in 25 live tiles. Peak street geometry dropped from 4,785,612 to 3,537,100 bytes at ramp 573, down 26.1%. All 37 windows used fewer bytes. Overall triangle count across these independent samples rose from 1,281,142 to 1,298,950. Twenty samples were cheaper and 17 more expensive, up to +11.1% on 355 and 472. This sum is useful only for comparing the two sweeps. The windows overlap and are never all resident together.

The first and final lighting passes use the same geometry. The Harbor night sample on Ultra illustrates the shader change. Average 8-bit luma in the roadside rectangle (480,150) to (718,221) rose from 11.72 to 25.19. The centre pavement sample from (348,270) to (476,367) held at 158.78 and 158.82. The lane stripe at (346,253) increased from 157 to 168. These are screen samples with Pillow's RGB-to-L conversion, with the upper bounds excluded. See the [intermediate Harbor image](intermediate/02-ultra-harbor-night.png) and [final image](after/02-ultra-harbor-night.png). A brighter sample cannot establish comfortable night driving.

The isolated I-5 South and CA-133 North comparisons held the camera, mesh bytes, draw counts and triangle counts constant. The brightness gap between upper and lower crown samples rose from 44.7 to 56.1 on Retro and 47.3 to 63.1 on Ultra. Foliage silhouettes are unchanged.

### Recreate the city capture

Build each revision in its own checkout with `npm run build`. Copy the two `dist` directories under `tests/out/local/` as `control` and `glass`. The test helper imports the same headless SwiftShader configuration as the older freeway checks. Set `PLAYWRIGHT_BROWSERS_PATH` if using a local browser cache. Run from the game root, using the test harness in the latest revision.

```sh
m=control/gfx/local-2026-12-13
d=control/gfx/finish-2026-12-13
u=tests/out/local
mkdir -p "$u" tests/out/finish
for tag in before final
do
  game="$u/control/top-speed-ultra.html"
  if [ "$tag" = final ]
  then
    game="$u/glass/top-speed-ultra.html"
  fi
  for quality in retro ultra
  do
    node "$m/drive.mjs" "$game" "$tag" "$quality" > "$u/$tag-$quality.log"
    node "$m/drive.mjs" "$game" "$tag" "$quality" gallery > "$u/$tag-gallery-$quality.log"
  done
done
node "$d/tiles.mjs" > "$u/tiles-final.log"
python3 "$m/viewer.py"
node "$m/check-viewer.mjs"
```

For the fresh geometry comparison, run `node control/gfx/finish-2026-12-13/tiles.mjs` from the **control checkout** and save its CSV at `tests/out/finish/tiles-final.csv` in the test checkout. Run `python3 "$m/compare.py"` there to validate identical poses, dimensions, presets, active tiles and traffic counts. The optional `node "$m/freeway.mjs" before "$game" retro ultra` helper reproduces the two freeway cameras with the chosen game build.

### Compare High draws

Run these with the rest of the browser work stopped. The timed calls draw a held scene and read back a pixel to wait for the GPU. Warm up twice, then alternate which page draws first. The game renders in headless software at 844 × 390. This measures relative drawing cost on this host. It does not model real iOS frame delivery or thermal behaviour.

```sh
old="$u/control/top-speed-ultra.html"
new="$u/glass/top-speed-ultra.html"
CAPTURE_DIR="$u/high-ramp" node "$d/approach.mjs" "$old" before high "$new" > "$u/high-ramp.log"
node "$m/drive.mjs" "$old" high-city high 'harbor-day|resort-day|platinum-day|cantina-day|ballpark-day|lot-night' "$new" > "$u/high-city.log"
```
