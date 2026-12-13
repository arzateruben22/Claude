# Sitting down and getting up · 13 December 2026

## Matched camera checks

The frozen game starts at `2fdea01`. The existing animation studio draws Jas from the same three cameras in fixed light. Each pair uses 12 idle frames followed by a 60 Hz sit, stand requested at frame 120. The stool has a round seat in the venues. The studio uses simple boxes at the same centre, height and width. The numbers below use the round profile. These are motion studies with a clear view of the legs, separate from the live venue tests.

| Scene | Before | After |
| --- | --- | --- |
| Stool at frame 54 | [Mount](before-stool-54.png) | [Step up](after-stool-54.png) |
| Stool at frame 118 | [Hanging feet](before-stool-118.png) | [Feet on the plate](after-stool-118.png) |
| High-top at frame 54 | [Tuck](high-before-hightop-54.png) | [Clear the edge](high-after-hightop-54.png) |
| High-top at frame 118 | [Hands at the edge](high-before-hightop-118.png) | [Over the tabletop](high-after-hightop-118.png) |
| Patio high-top at frame 50 | [Before the tighter tuck](patio-before-hightop-50.png) | [Arm clears slab](patio-after-hightop-50.png) |
| Bench at frame 44 | [Entry](slat-before-bench-44.png) | [First shoe on the slats](slat-bench-44.png) |
| Bench at frame 70 | [Entry](slat-before-bench-70.png) | [Second shoe on the slats](slat-bench-70.png) |
| Bench at frame 118 | [Seated](before-bench-118.png) | [Feet on the rail](slat-bench-118.png) |

Reproduce in the game directory. Run the commands on each revision and give the studio a different output folder each time. Use the copy of `shots.mjs` from this change on the baseline too.

```sh
npm run build
mkdir -p tests/out/followup
tag=after
cp -r dist "tests/out/followup/$tag-build"
STUDIO_OUT="$PWD/tests/out/followup/$tag-studio" npx vite build --config control/gfx/onfoot-animation-2026-12-07/scripts/vite.studio.config.ts
node control/gfx/followup-2026-12-13/furniture/shots.mjs "tests/out/followup/$tag-studio" "$tag"
npx vite build --config src/onfoot/vite.sportsbar.config.ts
npx vite build --config src/onfoot/vite.config.ts
```

Use `tag=before` on the baseline. The full comparison set lives under `tests/out/followup/{before,after}-{stool,bench}-{32,54,118,150}.png`. The stool comparison uses the second frozen build at `d7c79b3`. For the bench use `slat-before` on `2fdea01` and `slat` on `fe36a83` to include frames 44 and 70. The separate high-top hand comparison uses `high-before` at `d7c79b3` and `high-after` at `0ea12a1`, with the Lot 57 tabletop shown as 24 narrow strips. Use the tags `patio-before` on the frozen `fe36a83` studio and `patio-after` on `11038fd` to compare the square patio top. The studio uses the same camera for each pair. Playwright runs headless Chromium with `--use-angle=swiftshader`.

## What the geometry checks measure

On the baseline at 60 Hz, the seven seated bodies left 18–73 mm under their shoes on a bench. At the bar they hung 373–425 mm above the floor. The old crossbar topped out at 312 mm. Peak overlap during entry and exit reached 35 mm for the stool and 20 mm for the bench, halfway through the thickness of each solid seat.

`node tests/onfoot-furniture.mjs` runs the production animator and the rigid skins for all seven bodies at 30 and 60 Hz. It measures both soles over the actual supports and checks the cushion throughout entry and exit. It also checks the counter by the straight stool, the top above both benches, the camera at three headings, and reduced motion. Each value is the largest sampled depth or absolute error in millimetres.

| Fixture | Cycles | Sole gap | Thigh gap | Seat overlap | Support overlap | Counter or top overlap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vega & Vinnie’s bar stool | 14 | 0.00 | 9.14 | 1.48 | 0.00 | 0.00 |
| Lot 57 high-top | 14 | 0.00 | 9.14 | 0.96 | 0.00 | 0.00 |
| Interior high-top | 14 | 0.00 | 9.14 | 1.48 | 0.00 | 0.00 for arms and hands |
| Patio high-top | 14 | 0.00 | 9.14 | 1.48 | 0.00 | 0.00 for arms and hands |
| Yard bench | 14 | 0.00 | 8.49 | 6.91 | 0.00 | 0.00 |
| Truck picnic bench | 14 | 0.00 | 8.49 | 6.92 | 0.00 | 0.00 |

The studio uses one of seven moving block figures. The numeric checks cover all seven on straight approaches. The tests sample vertices, so contact between two triangle interiors can go undetected. Adjacent guests, oblique approaches, drinks, cheering overlays, knee clearance at the narrow patio high-top, lawn chair backs and bistro chairs need further review. Background impostors use separate poses.

An extra run on the Lot 57 straight bar placed the feet 55 cm behind the seat at the start and used a 1.08 m counter, 47 cm beyond the centre of the seat. All 14 cycles cleared the counter. Separately, an oblique approach to a window stool showed up to 20 mm of hand overlap with the ledge in a simplified model. That ledge is closer than the bar and needs a distinct reach.

At `d7c79b3` the added round-table regression caught 25.00 mm of overlap during the animation. The same 25 mm peak was present on the original Lot 57 high-top at 60 Hz. High-top sitters now fold their elbows early and extend their hands above the surface as they settle. The bar counter retains its own pose.

The first patio check included only the 15 mm trim on the underside of the table. Adding the 60 mm slab above it exposed an 18.83 mm overlap with the right forearm during entry. A tighter elbow alone still left 3.94 mm. Drawing the upper arm back during the step and then easing it forward gave 0.00 mm across all 14 patio cycles. The test now includes the entire tabletop.

The bench [before](before-bench-54.png) and [first trial](after-bench-54.png) revealed a gap in support during the hop. The final trajectory plants each foot on the seat boards before transferring to the rail. The test requires at least 100 ms of contact for each shoe on the way in and out.

The first stool trial kept the hands raised after entry. Lowering them straight away swept the fingertips through the counter. The final pose tucks the hands during the move and lowers them as the sitter settles. An early narrow support missed the flat part of a shoe. Widening it fixed contact. The seats, paths and walk-grid obstacles stay in place. The communal tabletop loses 52.5 mm of overhang on either side, and the picnic tabletop loses 20 mm per side for knee clearance.

The supports share the existing steel and timber batches. Each stool replaces an eight-triangle tube with a twelve-triangle plate. Each bench rail adds ten triangles, with the underside below ground omitted. There are 44 stools and 32 rails at Lot 57, a total of 496 additional static triangles before culling. The bar has 49 stools including its patio and window seats, adding 196 static triangles. No materials or textures were added.

## Checks

- `node tests/onfoot-furniture.mjs` passed all 84 cycles and the camera and reduced motion checks.
- `node tests/onfoot-booths.mjs` passed the occupancy and glide checks, all 28 cycles and bar clearance. The ordinary standing idle pose at the counter showed 42.26 mm intrusion and the waiting pose 0.00 mm. Maximum cushion depth was 4.29 mm. Sole error and table overlap rounded to 0.00 mm.
- `node tests/onfoot-directions.mjs` passed 21 of 21. `node tests/onfoot-walkers.mjs` passed all 10 cases.
- `node tests/sportsbar-sim.mjs` passed all 32 checks.
- `npm run build`, the studio build and both standalone venue builds passed. This branch's single-file game went from 13,547,002 bytes to 13,550,518 at `11038fd`.
- `node tests/sportsbar.mjs --only=seats` passed 3 of 3 checks before the changes, after the stool change, on the combined stool and bench build and on the final patio build. All 89 seats were reachable.
- `npm run typecheck` passed on the combined stool and bench build, after the first high-top adjustment and on the final patio build.

## Lot 57 on a phone

`node tests/onfoot.mjs --only=actions-phone` uses Chromium touch at 390 × 844, Low, Saturday at 21:00. The original `2fdea01` and the intermediate builds `d7c79b3` and `0ea12a1` each passed four of six checks. Boot, sitting down and standing, ordering and picking up a drink, and the truck and window sightlines passed. Two checks failed on each run.

1. At Join, the replies were on screen while the caption was below the opacity threshold. On the original build the hidden question occupied 195 × 87 px, and the first reply was 73.75 px tall.
2. That failure stopped the joined scene from being sampled. The graphics check requires two views. It saw only the drink view, at 76 draw calls and 154,988 triangles before, 76 and 155,804 after adding the furniture. Both measurements were below the 150 call and 250,000 triangle limits.

The [original seated view](phone-seat-before.png) and [updated view](phone-seat-after.png) use table 7, seat 95. The camera follows the new step, so its position can differ during the transition. The action button measures 76 px. Startup in the same scene rose from 221,564 to 222,380 submitted triangles, with 111 draw calls in both runs. The GPU can draw a mesh more than once per frame. Physical phone frame time, memory, heat and energy still need measurement.

### Question timing

The question previously faded in over 250 ms while the replies were immediately active. In `80a5dd9`, a question with active replies appears immediately. Other captions keep the existing fade.

Run `node control/gfx/followup-2026-12-13/furniture/caption.mjs dist/onfoot/index.html` after the standalone Lot 57 build. This isolates the real caption and reply markup and CSS from the venue renderer. It starts a question and checks computed opacity as soon as the replies are active, on the next two animation frames and after settling. It returns a failure if a question is ever hidden during those samples.

| Build | Replies become active | Next frame | Following frame | Settled |
| --- | --- | --- | --- | --- |
| `fe36a83` | 0% | 0% at 86 ms | 0% at 100 ms | 100% at 702 ms |
| `80a5dd9` | 100% | 100% at 85 ms | 100% at 99 ms | 100% at 701 ms |
| `11038fd` | 100% | 100% at 98 ms | 100% at 104 ms | 100% at 705 ms |

The complete touch run on `80a5dd9` passed **6 of 6**, including [Join](phone-joined.png), Reply and Leave. The replies measured 56 px high. The drink view submitted 76 draw calls and 155,804 triangles, and the joined view submitted 79 and 187,270. Both fit the Low limits. The final patio adjustment at `11038fd` changed the arm trajectory. Its standalone caption check is included in the table above.

Run `node tests/onfoot.mjs --only=actions-phone --suffix=-caption` for the same touch checks after rebuilding the standalone page. The original run wrote `tests/out/followup/reference/tests/out/onfoot/`. The fixed run used `tests/out/followup/caption-check/tests/out/onfoot/`, including `onfoot-390x844-act-joined-caption.png`, `onfoot-390x844-act-reply-caption.png` and `onfoot-390x844-act-left-caption.png`. Both isolated runners used the unchanged `tests/onfoot.mjs`.
