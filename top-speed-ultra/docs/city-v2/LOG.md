# City v2 work log

## 2026-12-30 PT · Start at 55addddc679ca500d1060b7f3c93c81a285117d2

- Branch `codex/city-v2` from `claude/pursuit-one`, game folder only. No merge. Read both OC-Ultra briefs in owner-refs/briefs/ and the four PNGs in owner-refs/images/chatgpt-city-pack-2026-12-29/. These are architectural references only. The shipping street gate must remain closed. Full Overdrive workstreams start only after the first Harbor block passes review.
- No game changes. The initial sandbox blocked esbuild's child process. Re-ran npm ci with subprocess access, installed 76 packages. Node 24.22.1, TypeScript project check passed. Build log in tests/out/city-v2/baseline/build.log. No iPhone or physical GPU present.
- On the original game the closed-street test passed. The same three suites (graph, routes, driveways) that failed with closures passed with only globalThis.__allStreets set before import. Retain both results. Other suites still in progress.
- Next: keep the clean production file at tests/out/city-v2/original/top-speed-ultra.html, capture both streets with tools/city-v2/camera.mjs and complete the baseline. First crossroad is South Harbor and West Orangewood, chosen for a folded-roof diner lot and a neighboring courtyard building outside the excluded resort area.

## 30 December 2026 PT, 22:17 · Baseline build locked

- Source and game archived locally before any renderer edits. Game SHA-256 ff7665c77980ea4b9710e11e791528b227d8a4298344efca8afb6b82999ddbf1, Node 24.22.1. Clean install, project typecheck and npm run build PASS. Paths under tests/out/city-v2 are ignored. The production entry at original/top-speed-ultra.html refers to its companion files in original/. Keep the directory together.
- See BASELINE.md for the running results and tests. All five prior failures reproduced, all five passed when retested with the full-town flag. This does not erase the V&V launch mirror overflow. The untouched phone-budget script printed no page errors. Retro model 90.8 MiB menu, 94.9 MiB Pursuit. Physical iPhone performance NOT PROVEN.
- All 24 stations checked against the base graph. Three initially invalid Lot 57 lane numbers corrected to the right-hand lane on link 880. Run node tools/city-v2/camera.mjs --set=before --game=tests/out/city-v2/original/top-speed-ultra.html from this folder. Use installed Playwright Chromium or set CITY_CHROME to a headless Chromium launcher. Local Mesa uses /workspace/glchrome with LP_NUM_THREADS=3. Open streets only via addInitScript. Software frame samples include blocking GL readback. One PNG and JSON per view. Check the time, HUD and pose visually. Never mix builds. Re-run interrupted jobs with the same command. The first process predates the lane correction and will stop at Diamond 05.
- node tests/city-v2-budget.mjs --self-test rejected all invalid fixtures. With the real set still empty the budget validator correctly failed on missing coverage, which is not a memory comparison. Complete the set, then use --before-only and tools/city-v2/proof.mjs --before. Keep all 384 full-resolution originals.
- The source copy for concurrent test jobs is frozen-agents/. Survey and architecture workers use isolated offline drafts. No change to the game. Next inspect the first two real phone images, finish capture and check partial results in baseline/{plain,open}. Review Harbor control points and the 24 outlines at West Orangewood before integration. Do not start the second project until this whole first block is reviewed.

## 30 December 2026 PT, 22:29 · Survey and dry geometry checks

The first two full resolution phone frames show the original game and verified the capture framing. Nine wide golden-hour Ultra views have completed so far. The second job is still warming. Capture and test jobs use the original build and frozen source. No game renderer imports the survey or the staged buildings yet.

Survey sources, confidence, four ramp checks, missing height coverage and the candidate comparison are in SURVEY.md and SOURCES.md. The proposed integration is tools/city-v2/survey-integration/harbor.patch. Apply from the repository root only after the before set is proven. The diner and motel need in-game lighting review. The first detached sign supports and overflowing lettering are corrected in the staging model. See tests/city-v2-buildings.mjs and tests/city-v2-clear.mjs with --staging. The offline geometry review cannot assess signs against the road, game color, shadows, traffic or performance.

Next check both logs, run the resumable capture for missing views, verify --before-only and inspect the originals. Continue the other 22 footprints in staging. Check driveway 3760 through lot 2545, road 3777 at corner zero of 5637 and road 3803 beside 2541. No work on the rest of Part 2 before this block.

## 22:47 PT · First 24 golden-hour views, original CPU results

Proof ran on the 24 original camera positions, 24/384 captures completed at that point. The full sheets under tests/out/city-v2/first-24 show the same 12 views on each street in Ultra, wide, golden. I inspected both sheets. Harbor fronts are swamped by bright high towers, large window panels, saturated reflections and generic shop boxes. The first four Diamond views have some sharply lit commercial detail but the scale, long blank stretches on the other side, oversized signs and over-dark car silhouettes break the coastal brief. The Lot 57 approach can trigger the existing valet prompt on the reference HUD. The sample does not prove full coverage. The corrected lane on Diamond 05 through 07 worked. Night capture has started.

40 original Node checks finished. See BASELINE.md for the 24 immediate passes, the 15 that failed on the closed map and passed when reopened, and the nested Node retry. grid-drive and web queue are separate. No change to the shipped game, no pass declared for the whole suite. Continue on the immutable build. In-flight process excludes the already complete first 16. Resume the whole --set=before job if it stops.

## 23:18 PT · Continued control captures

The frozen page has 69 of the intended 384 original PNG captures at this checkpoint. The latest recorded one is Diamond 09, wet, Ultra wide. The first 24 wide golden references are in the review sheets. The others still need review. GPU time is shared with the character and motion work. No new street renderer is enabled. Diner and motel studies are still off the live path.

NEXT. Complete and inspect the matched baseline sets. Resume the hero block before any expansion to the remaining streets or Part 2. Keep these control cameras separate from new renders.

## 23:23 PT · Second and third groups

Reviewed 24 clear night and 24 rainy night previews in the Ultra wide sheets. All 48 sidecars report the intended night, weather and wetness values. In each sheet Harbor is on the left and Diamond on the right, ordered 01 to 12 per half. Harbor 01 and 11 have strong long cyan and magenta road reflections even on the clear setting. Diamond 07–09 expose a broad wall, empty stretches and a venue prompt. Both streets rely heavily on bright vertical accents and tall background silhouettes. This is evidence of the original appearance. The matched rainy set adds a windshield effect, but the clear and wet road contrast is weak at contact sheet scale. The overview sheets are not a full-resolution defect inspection.

NEXT. Complete the remaining original camera combinations and inspect the hero block at street height. Keep the owner's Southern California silhouette and low storefronts as the direction for the redesign.

## 31 December 2026 PT, 06:26 · Harbor model fit and light study 1

The immutable before job resumed at 205/384 shots, tall Ultra, via CITY_CHROME=/workspace/glchrome LP_NUM_THREADS=1 node tools/city-v2/camera.mjs --set=before --game=tests/out/city-v2/original/top-speed-ultra.html. Session-local transcript in tests/out/city-v2/before4.log. Prior wide images used Mesa llvmpipe too, with a higher thread allowance. Timing on this shared CPU cannot establish phone speed. No new baseline capture claimed here. The source game stays separate from the workshop. The original page plus its dependent files remain frozen.

In a disposable copy in tests/out/city-v2/workshop, with the staged candidate patch and models, the three issues from first geometry review were fixed. A party wall shared by 3868 and 3883 now has no window trim breaking through. Two Retro roof caps were low at the inner edge. Overhanging trim interfered with 3769. The source corners by 3777 and 3803 left less than half a service lane. Kept the source measurements and moved the two fitted returns, documenting the offsets in SURVEY.md. The passage above 3760 is open below 3.62 m.

- node tools/city-v2/survey.mjs and tests/city-v2-{survey,junctions}.mjs passed against this sandbox. Peak centre deviation 0.393 m across 11,064 samples, fitted corner error up to 1 m, 12 published lidar measurements, four ramp markers, 12 directed movements. No continuous independent kerb survey.
- Staged buildings and clear checks PASS on the 24 models in each tier. 17,981 / 40,371 triangles, 807 / 1,022 panes, 590 measured Ultra sill corners at 12 cm. Minimum pavement margin 2.221 m, mouth 4.53 m, service 1.843 m, sight ray 2.889 m. Test checks for words passed for ten Harbor legends. Injected misspelling and age-restricted term both rejected. The custom Cometa script still needs visual review.
- Inspected [20 lighting diagnostics](workshop/first-light-study.jpg), noon, golden, night, wet from left to right. These load the actual tile shader and geometry under studio light. No game sky, kit foliage, traffic, mirror or HUD. Wrong retail shelves in the diner, trees blocking the sign, bare courts, too much repetition on the inn, saturated generic wet streaks. Unacceptable as final art. End-to-end visuals, speed and formal score NOT PROVEN. No claim that the block is done.

NEXT. Inspect study2 in tests/out/city-v2 and check the candidate build log work-build1.log. The patch applies from repo root with git apply top-speed-ultra/tools/city-v2/survey-integration/harbor.patch. Copy tools/city-v2/staging/*.ts into src/game/anaheim/city-v2 for the study. The next workshop revision is isolated under tests/out/city-v2/studio-src. Run node tools/city-v2/street-study.mjs --src=tests/out/city-v2/workshop --out=study1 there or omit --src after integration. Finish and verify all original captures before putting the tested model in the game. Keep the street switch closed. No Part 2 work until the first block passes its gate.
