# Chad at the start of Part 4

The reference revision is `55addddc679ca500d1060b7f3c93c81a285117d2` on `claude/pursuit-one`. This record covers the original figure. It makes no claim about a finished replacement, an iPhone frame rate or pixel equality for the rest of the cast.

## Original figure

`node tools/chad/review.mjs --original` captured the existing `castPerson('chad')` through `buildPerson`, phone quality, level 0, after its face atlas loaded. The neutral studio freezes the idle pose, uses a 24° vertical field of view and disables alpha-to-coverage for the stills. The software renderer was Chromium with SwiftShader. Each frame drew **39,430 triangles in one call** for the complete figure, including the portrait crops.

The local output is in `tests/out/chad/before/`. The nine portraits at 480 × 560 include the crown view. Four full views at 464 × 870 leave space around both hands. The sheets `heads.png` and `body.png` join the camera frames without resizing. The saved `index.html` and `capture.json` preserve the renderer and camera records. Use `node tools/chad/review.mjs --original --reuse` for the archived page. These study portraits normalize head size for inspection using 400 mm for the original and 243 mm for a candidate. A final before and after comparison needs a common distance and framing.

## Results on the original code

Node v24.22.1. The three direct checks used unmodified copies of the test entry points under `tests/out/chad/base/run` with links to the project sources. This kept their output in `tests/out/chad/base`. At capture and test time no existing source or test files differed from the reference. The isolated new head module was outside those import trees. Other completed results below are from the motion worktree on the same revision using the indicated commands. Its logs are in `tests/out/motion/base`. No second run is implied.

| Check | Exit | Observation |
| --- | --- | --- |
| cabin-step | 0 | All 32 CPU camera and door checks passed. |
| chad-fans --only=core | 0 | All 26 rules passed. No venue rendering in this subset. |
| luna-cases, as shipped | 1 | Node failed to resolve the extensionless `../platform` import in `src/ultra/bridge.ts` before assertions. |
| luna-cases, switch on and off, motion worktree | 1 each | Same import failure in each run. |
| luna-markup, motion worktree | 1 | Off passed. On expected `26 · 170 cm Locked`. The page used 5 feet 7 inches with different lock placement. |
| luna-figure, motion worktree | 0 | All 30 checks passed. The two steering rigs reported 22,926 and 22,844 triangles for Chad's arms, two calls each. |
| onfoot-motion, motion worktree | 0 | 42/42 dances, 14/14 turns. Worst supporting foot travel 0.00 cm, peak vertical hip speed 1.83 m/s. |

No result is claimed here for any other command below. The motion worktree was still running the full seated skirt test at this checkpoint. Its default cast performance run does not explicitly select Chad.

## Limits and conflicts

| Per visible figure | Part 4 triangles | Part 4 calls | Existing cast maximum triangles / calls | Existing Chad phone path |
| --- | ---: | ---: | ---: | ---: |
| Ultra near | 45,000 | 4 | 90,000 / 24 | 1 call |
| Retro near | 15,000 | 2 | 90,000 / 24 | 1 call |
| Middle | 12,000 | unspecified | 14,000 / 2 | 1 call |
| Far | 2,500 | 1 | 2,500 / 1 | 1 call |

The original 39,430 is 5,570 below the new Ultra near cap and 24,430 above the proposed Retro near cap if carried over unchanged. Level 0 in the original studio is the existing phone path. The labels in this table do not establish which level a particular scene selected.

- **Draw call conflict.** `tests/chad-look.mjs:230` requires exactly one call at all three phone levels on the original `buildPerson` route. A second call would fail there even though Part 4 allows up to four near in Ultra and two in Retro. The generic caps come from `tests/regression.mjs:11854`. Retaining the old fallback can keep its assertions green without exercising a replacement. Measure the replacement separately.
- The take 4 checks also require a 2048 × 1536 shared atlas, two UV mouth states ending closed, no earrings, a left watch, and a level 1 crowd version below 70% of his own triangles. The introductory comments about ear studs are obsolete. A legacy lens must be wider than 80 mm, shorter than 60 mm and wider than 1.6 times its height. The pair's frame spans over 60% and under 100% of head width. These dimensions can conflict with an adult-scale head. The screen check requires at least 70% dark pixels in each eye area at 1 m and 4 m.
- The older block head limits of 9,088 / 2,444 / 300 triangles and left forearm upper limits of 2,100 / 516 / 36 apply to the crowd and staff variants. The driving watch adds at most 3,000 triangles. The driving arms must remain at two calls. The menu portrait must be 320 × 400.
- Part 4 also caps textures at 16 MB Ultra and 5 MB Retro, the on-demand download at 5 MB, and bones, cloth and hair together at 1 ms per frame. Release textures when out of view. These measurements are outstanding.
- `chad-fans` allows Lot 57 at 150 calls / 250,000 triangles on Low and 350 / 700,000 on HD. Vega allows 150 / 250,000 on Low and 294 / 880,000 on HD. The emote needs 4 to 7 arrivals within 1.1 to 2.4 m and 25°, at most 0.3 foot slide and 3 flashes per second, and return within 0.5 m or to the original seat.
- `onfoot-motion` requires supporting foot drift below 10 mm and floor gap below 5 mm. Turn hip speed must stay below 2 m/s. `walk-light` permits 0.2° altitude and 0.5° azimuth difference, 0.02 daylight and city glow difference, 8 brightness and 14 sky difference, with no extra non-guest programs.
- `getout-doors` caps the first-person step at 1.8 s and chase or third person at 2.4 s. The eye limit is 3.5 m/s, 9 m/s in chase, 240°/s turn and 30°/s field of view. The swap limits are 5 cm, 2°, 1° field of view, 15 brightness and 9 mean absolute pixel difference. Butterfly doors take 0.9 / 0.7 s to open / close and swing doors 0.5 / 0.45 s with 0.15 s tolerance. `getout-arms` allows 1 cm length change and 2 cm shoulder drift. `door-card` requires zero stale materials retained and zero shared materials released. `rovente-doors` uses the exterior limit of 60 calls and 300,000 triangles.

## Reproduction commands

Run from `top-speed-ultra` on the revision being checked, in a disposable checkout for scripts that write review files. The first block corresponds to reported results. Set the Playwright browser path for the machine in use.

```sh
export GOMAXPROCS=1 LP_NUM_THREADS=1
nice -n 15 node tests/cabin-step.mjs
nice -n 15 node tests/chad-fans.mjs --only=core
nice -n 15 node --experimental-strip-types --no-warnings --test tests/luna-cases.mjs
LUNA_SWITCH=on node --import ./tests/luna-on.mjs --experimental-strip-types --no-warnings --test tests/luna-cases.mjs
LUNA_SWITCH=off node --import ./tests/luna-on.mjs --experimental-strip-types --no-warnings --test tests/luna-cases.mjs
nice -n 12 node --experimental-strip-types --no-warnings tests/luna-markup.mjs
nice -n 12 node --experimental-strip-types --no-warnings tests/luna-figure.mjs
STUDIO_OUT="$PWD/tests/out/studio" node node_modules/vite/bin/vite.js build --config control/gfx/onfoot-animation-2026-12-07/scripts/vite.studio.config.ts
nice -n 12 node --experimental-strip-types --no-warnings tests/onfoot-motion.mjs
```

Remaining commands include capture tools and measurements. The cast performance run should be isolated on the same machine for each revision. The lock and LOD scripts produce visual and timing evidence. A successful exit alone cannot establish identical pixels or smoothness.

```sh
npm run build
npx vite build --config src/onfoot/vite.config.ts
npx vite build --config src/onfoot/vite.sportsbar.config.ts
node tests/chad-look.mjs
node tests/chad-fans.mjs
node tests/cast-lock.mjs --profile=phone --character=chad --density=none --tag=chad
node tests/cast-perf.mjs --profile=phone --seconds=120 --character=chad --tag=chad
node tests/cast-lod-cost.mjs --pairs=2 --quality=phone --hour=13 --frames=20
node tests/luna-seated-skirt.mjs
node tests/luna-build.mjs tests/out/on
node tests/luna-build.mjs tests/out/off --off
on="$PWD/tests/out/on/dist/top-speed-ultra.html"
off="$PWD/tests/out/off/dist/top-speed-ultra.html"
LUNA_HTML="$on" LUNA_OFF_HTML="$off" node --experimental-strip-types --no-warnings tests/luna-menu.mjs
GAME_HTML="$on" node --experimental-strip-types --no-warnings tests/luna-game-shoot.mjs --out=tests/out/luna/game
GAME_HTML="$on" node tests/luna-memory.mjs --quality=ultra
GAME_HTML="$on" node tests/luna-memory.mjs --quality=low
node tests/walk-light.mjs
node tests/getout-doors.mjs
node --experimental-strip-types --no-warnings tests/getout-abort.mjs
node tests/getout-arms.mjs --who=chad,luna
node tests/getout-settings.mjs
node tests/door-card.mjs
node tests/rovente-doors.mjs
node tests/getout-stills.mjs
```
