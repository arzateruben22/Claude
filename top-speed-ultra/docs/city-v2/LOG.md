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

## 06:35 PT · Second study, instrumented drive and memory probes

I examined all 12 frames in [the second study](workshop/second-light-study.jpg). Cometa now has a clear star and script from the same camera after setting the sign back and removing the palm in the entrance. The inside is now a lit service pass with timber and red booths. Two parasols, waiting guests, parking bays, court paths and flowers are in the existing street and kit batches. The kit is not in the studio renderer. Confirm people, cars and palm crowns separately in the game. Still wrong in this study: a long hedge separates the diner from its corner, room glow is too even, the court ends at bare turf and generic magenta stripes appear in puddles in front of an empty horizon. The third study is in progress with pavement, bench, fixtures, shadow, softer joinery and geographically placed fallback sign reflections. The location switch is completely off on the shipping street gate.

New tests/city-v2-drive.mjs and tests/city-v2-soak.mjs share the actual mobile boot with camera.mjs. Nine drive faults and five growth cases plus a truncated soak were rejected in --self-test, as were the budget counterexamples. Real 60, 120 and 200 mph city runs and a ten-minute soak NOT RUN. The phone packaging tool verified byte equality after stripping the single test flag on the frozen game. This is a control, not the improved game. No shipping page was edited. All actual-geometry results in the previous log entry refer to study 1 only.

NEXT. Review tests/out/city-v2/study3/ and tests/out/city-v2/court-index. Re-run geometry on the fully wired build. The camera log before4.log is still warming, 205/384 remain on disk. Type-check in tests/out/city-v2/workshop is in progress for the first build. All workshop iterations remain isolated until the original set has been proven. Use git apply --check on the patch at the repository root, then apply and copy the staging folder to src/game/anaheim/city-v2. Rebuild after every change to the staged patch. Part 2 remains gated.

## 06:43 PT · Forecourts, four light states and a build correction

Reviewed all 12 [third study](workshop/third-light-study.jpg) and 12 [fourth study](workshop/fourth-light-study.jpg) frames. Same camera, noon, golden, night and wet. The fourth adds the actual kit pedestrians, palms and parked vehicles. The star reads cleanly with the palm moved, the patio has a gathering point, and one guest is very close to the camera on the corner ramp. The large areas of concrete in front of the motel still go almost flat after sunset. These studies have a plain backdrop and fixed lights, no post, traffic, real sky or mirror. They cannot establish the final game scores.

24-model checks passed again. 19,712 / 42,839 triangles, minimum Ultra distances 2.221 m from paving, 4.530 m from a mouth, 1.843 m from a service path, 2.889 m from the checked sight lines. Sign check passed. The isolated build passed type-check but Rollup failed to import a named property from the generated JSON. Changed both consumers to use the default object, rechecked patch application and restarted the isolated build. A new matched original saved at 06:42, 206/384 so far.

NEXT. Check work-build2.log and court-index. Improve the apron lighting in the studio copy, preserve the build for in-game comparison, and continue the untouched capture run in before4.log. Keep the shipping street gate shut.

## 06:52 PT · Single-file study and frame capture

The isolated fourth-study build passed Rollup and the single-file packer. Original 28,157,986 bytes, candidate 28,204,814, difference +46,828 bytes before compression. The separate phone preview adds 46 bytes to opt in to the streets. The release switch is unchanged. The current deliverable is tests/out/city-v2/workshop/tests/out/city-v2/phone/OC-Ultra-Streets.html. Rebuild this checkpoint with the patch and staging files from 28dbbd1e6 in an independent copy. Covered 995 modules. A large chunk warning remains. Candidate type-check is still running. Physical iPhone NOT RUN.

Inspected all 24 original [noon](control-review/Noon.jpg) wide Ultra views. Main problems are the vertical stacked signs and high-rise blocks dominating the Harbor view and the long blank walls on the approach to Diamond. At 06:52, 212/384 total captures. Inspected all nine [fifth study](workshop/fifth-light-study.jpg) frames. A warmer reflected pool at the reception and diner doors helps separate the frontage at night. The motel wings have some black panes with almost no visible glass, and paving weathering is too strong. Reduced the contrast, added pavement joints on the approach and gave unlit panes a sky reflection. Sixth study rendering separately. These studio changes are not in the fourth study build.

Corrected the drive probe to use the entire production frame loop. The previous direct draw would have passed the car group in place of its world position for traffic and environment updates. Now only the driver supplies speed and steering before each production physics step. Drive and soak detector self-tests PASS. Added continuous capture through tools/city-v2/film.mjs. Syntax checked only. Movies, 60/120/200 mph runs and soak NOT RUN.

NEXT. Inspect study6 and regenerate the patch only for changes that survive review. The paired game views are rendering to hero-game1 with the fourth study HTML. Monitor before4.log, work-build2.log and court-index. Wait for the full before evidence before changing release source. The isolated remaining baseline tests use the original frozen-agents copy.

## 06:56 PT · Sixth study and original Retro controls

Reviewed the 48 original Retro shots at [noon](control-review/Noon-Retro.jpg) and [golden hour](control-review/Golden-Retro.jpg). The road appears uniformly wet in the original sunset Retro view, including the dry-weather setting. A few original menu-to-drive HUD readouts lag the camera location. Keep these images unchanged, use path and pose sidecars to match. Full game: 215/384 original captures, no new candidate frames yet.

Inspected the six [studio views](workshop/sixth-light-study.jpg), and compared the motel at native resolution after dark. There is now a defined central mullion in the closed upper corner pane and the walk is legible under spill light. The far end still needs work where the study tiles meet a different style. Final scores, draw cost and consistency in motion NOT PROVEN. The new shader uses the same program and no new textures in the study. Patch refreshed and git apply --check passed. The existing isolated fourth-study game remains available for A/B review.

NEXT. Check logs before4, hero-game1 and work-build2 in tests/out/city-v2. Rebuild in an independent copy after evaluating the first in-game candidate. No Diamond redesign or rollout beyond Harbor's first model block until the first block is approved by the specified checks.

## 07:01 PT · Night controls, geometry checks and workshop build

I reviewed all 24 wide Retro shots in the original [dry night](control-review/Night-Retro.jpg) and [rain](control-review/Wet-Retro.jpg) sets. Rain changes the wet flag from 0 to 1. The reflection strips are so strong in the dry views that the two conditions read almost identically. The blank building at Diamond 01 and the retail signs on Harbor are particularly conspicuous. Wide Retro peaks across the two night sets are 190 calls, 293,846 triangles and 38 textures. Wide Ultra night peaks are 380 calls, 1,280,544 triangles and 102 textures. Keep these as partial measurements until all 384 positions and conditions are in.

The isolated fourth build passed Vite, single file assembly, the phone page build and game type check. The page with streets open is 28,204,860 bytes. The separate sixth study passed the building, clearance and words checks. All five deliberate defects (blank wall, shallow glazing, lane, driveway and approach view) failed their own checks. Across 24 buildings the smallest measured distance to pavement was 2.221 m and the nearest service path 1.843 m. This is geometry evidence only. The original game remains unchanged.

NEXT. Continue original portrait and fourth candidate captures, check the actual in-car views against their controls, then carry the sixth study into a separate workshop build. Finish the original web and street regression controls before using the budget and proof commands.

## 07:10 PT · Clear nights on Harbor

The original scene sends 85% wetness at full dusk even when the simulated water level is zero. The second isolated workshop now uses the actual surface water over the entire block and the original night treatment beyond 295 m. The 112 m transition is smooth. The change is upstream of the mirror, sign streaks and asphalt so all three see the same water level. The closed street switch returns the original value. Grip and weather are unchanged.

The first standalone test could not resolve the relative street switch in a virtual directory. Bound it to the real switch and reran the staged and workshop versions. Both passed 99,648 sampled states each. A deliberate return to the old night formula failed the dry Harbor check. The patch applies cleanly. Real appearance and frame cost remain unproven.

NEXT. Compare the same game cameras from the untouched original, fourth candidate (hero-game1) and new weeknight build (refine.log). Continue the portrait sweep in before4.log. It has reached Harbor 02 at night. The 24 wide dry and rainy controls are under control-review.

## 07:27 PT · In-game comparison and camera correction

Reviewed the original [24 golden portrait views](control-review/Golden-Tall.jpg) plus four wide pairs in the actual game. The [westbound trial](workshop/Orangewood-trial.jpg) shows the stock build above and the fourth workshop below. This comparison had the same physical pose and heading. It used 361 then 356 calls, 952,574 then 856,006 triangles, and 189.3 then 191.8 MB modeled GPU. Programs stayed at 191 and textures at 101. There is too much repeated equipment in the windows. Beyond the lot the old towers are visible. The dry road still looks rained on in this trial. Ultra graphics sold separately.

At Harbor 01 both cars moved after placement, finishing 4.6 cm apart. The check correctly rejected the comparison. The menu leaves the eased accelerator above zero even after clearing held keys. The camera now settles the released pedals before simulating the car and rejects any position error over 1 cm on either axis or direction error over .001 radians. The existing proof tolerance is unchanged. The original game itself has no camera changes.

NEXT. Review parked.log in tests/out/city-v2. This is a clean second run of the 18 flagged cases in the first 227 measured poses. Keep both originals and retakes. Run node tools/city-v2/check-stations.mjs --audit=before --list=tests/out/city-v2/pose2.json as the original job continues. Use camera.mjs with --set=parked --game=tests/out/city-v2/original/top-speed-ultra.html --list=tests/out/city-v2/pose2.json for any further cases. Audit and assemble the clean originals before the final comparisons. Keep web and regression controls separate.

## 07:31 PT · Comparable captures

Harbor 06 looked down the divided street past both signs. At the same parked position the fourth study used 322 calls and 817,640 triangles against the original 325 and 910,114. The GPU model grew from 189.5 to 192.0 MB. Both used 101 textures and 191 programs. First six golden views reviewed. Towers are still visible beyond the new frontage and the clear road had a wet sheen. Neither this trial nor the studio views count as final proof.

Added an independent selector that reads the graph, checks the original game hash across all 384 frames, verifies PNG integrity and accepts only failed poses from the second pass. It refuses to replace good measurements or compare different games. node tests/city-v2-alignment.mjs passed all 15 valid and invalid selection cases. Full matrix NOT RUN yet. The sixth isolated build passed Vite and produced the 28,207,525 byte phone page. Physical device NOT RUN.

NEXT. After the full control and any parked retakes, run node tools/city-v2/align.mjs before parked aligned from the original graph. Verify with node tools/city-v2/check-stations.mjs --audit=aligned then node tests/city-v2-budget.mjs --before-only --before-dir=tests/out/city-v2/aligned. Retain both input folders. Review study7 and prepare a fresh independent build with the approach, dining room and pavement details.

## 07:32 PT · Diner and motel close views

The [seventh pass](workshop/seventh-light-study.jpg) keeps the counters aligned in metres across the Cometa glass, separates the back wall, light rail and booths by depth and preserves a single street material. The first approach buffer also suppresses artificial towers, neon bands, gates and billboards from the next visible block around the survey. Verified the new patch applies to the unedited source. No shipping files changed. Ten isolated golden and night captures inspected. This is studio lighting with the street shader, not a review of the final game.

Problems. At night the two standing guests block the close camera. The seated silhouettes lack visible necks. The office portico hides part of the painted sign. The background parking spots still carry the old square wheel cars. The wider skyline needs review in the real game. The preview has no store or mode changes.

NEXT. Keep the street patch in sync with the isolated test source. Make the window figures a continuous profile, separate the office interior, and fit the sign between the supports. Address the cars on the entry apron and test the paving detail against this build.

## 07:38 PT · Paving and entry court

[Close road study](workshop/paving-day.jpg) and [fourteen studio views](workshop/eighth-light-study.jpg). The catch basins, covers, valves, stop shading and reflective lenses share the existing road shader, with no new texture. The dedicated test passed 9 drains, 6 manholes, 3 small covers, 175 markers and 4 stops. The geometry is an estimate. Maximum placement error against generated mesh 46 mm, minimum projected stripe margin 25 mm. The deliberately displaced inlet failed. Two grates outside the close-ups moved after the images and passed the CPU check again. The Retro drain crop matched the original byte for byte in the isolated paving test. Neither a shader compile time on this host nor a one-tile draw count predicts physical phone cost.

The motel office legend clears the pier. The booths now have connected guest profiles and mugs. New cars on the first parking rows have tapered bodies and ten-sided tires. Retro keeps its original low-cost kit. The full staged building, clearance and sign checks passed. Ultra has 44,255 triangles in these 24 models, Retro 19,712, 44 glazed door leaves each. Both cleared 15 service paths and 21 sight rays. 170,271 Ultra road probes with 2.221 m minimum paved clearance. Two remaining close flaws are detached flower tips and hub discs that read flat. Contacts are too light at noon. Shader and mesh stability in the full game NOT PROVEN.

Original plain anaheim-budget FAILED with “Did not start in Anaheim” on the frozen build. Open-street diagnostic started. No budget verdict follows from a failed start.

NEXT. Tighten the flowers and parked car detailing. Reduce the GPU buffer growth by joining coplanar piers, retaining the richer south and east hotel frontage. Add an on-approach loader for the architecture. Retest the cuts and clearance. Continue monitoring the untouched matrix, parked retakes and original web suites.

## 07:45 PT · Loading and geometry

[Original night portrait cameras](control-review/Night-Tall.jpg). All 24 viewed. A large sign crossing the road, patches of black in painted lanes and the view through the passenger window are especially worth verifying at the same poses. No edited game image used. Ultra graphics sold separately.

[Ninth study](workshop/ninth-light-study.jpg). Fifteen views at noon, golden hour and night. The flower petals now share points with the leaves. Parked cars have flush pulls, mirrors, five-spoke wheels and dark sills. The hotel gets its more expensive balconies on the two street elevations. Piers between adjacent windows use a single face. On the isolated assembled game sources the wall check now counts 40,341 Ultra triangles, 18,056 Retro and 44 glazed door leaves in each. Staged eighth study had 44,255 and 19,712. All 34,489 wall probes per tier passed. Clearance and lettering passed again, nearest service path clearance 1.843 m. This does not prove an improvement in whole-frame GPU cost.

HarborLoader defers the building generator until the player enters a 1,050 m approach, allowing for the 663 m maximum streaming reach into a lot. It uses the project’s own lazy import mechanism. Direct starts use the pre-existing preparation step. Motion never waits on the import. Simulated closed, near, far and failed import checks passed. The single-file page still contains the compressed source of dynamic chunks. It evaluates them on demand. A physical phone, load latency at speed, final district tests and memory are NOT PROVEN.

Problems. Noon still shows generic shelving in the diner and reception. The market side needs its identity and the hotel corner needs a grounded entrance. Original plain web and the open diagnostic are separate. The WebGL checks continue in the software renderer.
NEXT. Reuse one continuous dining room at all times, integrate the shade fixture checks, review the market stand and entry details, repeat the full geometry tests. Retain and review every failed camera report. The command for assembling the complete original set is in the 07:31 entry.

## 07:54 PT · Cold approach and camera instrumentation

First original retake at Harbor 01 golden Ultra wide passed the camera's 10 mm gate. The earlier Z was −8380.0319 m. The new Z is −8378.5708 m. Keep the earlier PNG and metadata. Six night pairs from the first trial were reviewed. On some switches the road label and compass still showed the previous street. Three 60 Hz frame ticks are shorter than one 10 Hz navigation tick. Use the game's navNow on the next camera and drive runs, before timing. Stamp the HUD label from the DOM and check it against the placed path. Script syntax passed. The already active capture processes predate this HUD correction. Review their labels separately.

Run node tests/city-v2-stream-cost.mjs --before=. --src=tests/out/city-v2/assembled10 to reproduce the six-tile probe. The assembled10 source is the tenth trial before the gallery change. This CPU fixture does not build unrelated tiles. Checked two directions. The closed tile hashes matched. All six were released and removed from the five measured collections after exit. The original peak uploaded mesh size was 806,547 bytes. Open Ultra used 3,310,248 and Retro 1,851,924. The six Retro tiles cost 1,045,377 extra bytes. That is a failure to improve. Application peak memory and the ten minute soak still need full-game evidence. The most expensive central cell took 183.6 ms and 124.3 ms CPU in the two Ultra passes on this host. Preloading lead was 641 and 382 m. No phone or real-drive time is inferred from this.

NEXT. Tackle Retro before widening the survey. The big cells still generate too many walls, trims and letter strokes. Check the market and passage with the new study and keep testing the warm approach. Recheck the actual game, including the same label, at every published station.

## 07:55 PT · Consistent day glass and the entrance court

The [tenth study](workshop/tenth-light-study.jpg) has 24 views across noon, golden hour and night. Reviewed all. Cometa's occupants and counter persist at noon. Sol Nuevo keeps the reception silhouette. The market gets a citrus panel, cooler and angled produce stand. Its frontage was on bare grass in this pass. The shop apron now continues to the public walk. A leaf seen end-on made some flowers appear detached, so the crowns now have crossed stems. The latest gallery changes extend the walk along the room frontage and across the opening, space the lower rail and uprights apart and place lights under the drive-through. These last gallery changes still need a fresh render and full cut check. The Miramar Inn now has a separate chamfered entry canopy on the visible corner. The next studio job waits on free memory.

The combined shade placement check passed all 6 palm contacts, 2 signs, 4 beds, 3 diner feet and 2 motel gallery spans. Worst palm origin error 0.5 mm. Closed shader source empty. A moved fixture failed in a separate negative run. No iPhone timing verdict. Checked the integration patch against a fresh copy, then compared every edited file to the studio source using cmp. The assembled10 layout with the market and Miramar passed the building checks at 42,122 Ultra and 18,056 Retro triangles and cleared 15 service paths and 21 approach sight lines. The 174,761 Ultra road probes stayed 2.221 m from the nearest pavement. These numbers precede the latest gallery edits.

NEXT. Confirm study11, including the corner terrace and the market pad. Run an additional --match='passage|gallery|steps|lot' capture. Recheck the full assembled game, with the Retro changes in a new assembly. Keep the controls job on the original hash. No shipping gates opened.

## 08:06 PT · Retro geometry, service clearance and 24 trial views

Retro now uses separate lightweight walls on the 22 supporting lots, broad panes, a small court at Sol Nuevo and a clean folded roof at Cometa. Both versions retain the tested entries and setbacks. The initial Retro visor on 2544 failed the service path test for lane 3769 at 1.558 m. Shortening that specific lip restored 1.843 m. Clean assembled12 passed the building, clearance and six-cell stream probes. 24 buildings cost 4,002 Retro triangles and 42,238 Ultra, including the forecourts. Closest to the paved road was 2.045 m Retro and 2.221 Ultra. Before-open 806,547 bytes and 15,494 triangles. Retro 1,001,934 and 18,714. Ultra 3,317,208 and 56,950. Closed hashes equal. Retro still costs 195,387 extra mesh bytes. These are six tile buffers and exclude instances, other draws and the rest of the world. The closed CPU peak itself ranged from 347 to 640 ms here. Device and high-speed streaming performance NOT PROVEN.

The fourth trial finished 24 wide Ultra game shots. Reviewed six wet and six noon pairs to complete the set. Wet reflections pick up both businesses, but distant neon remains and the dry pass is too wet. Noon failed. From Harbor 03 to 06 the trial car paint went completely black after switching out of rain. The original comparison retained red paint. No reported context loss. Hold these as failed evidence. Do not publish as final pairs. New diagnostic needed on the latest version with reflection state recorded. The market now has the short walk and the agave blooms have stems in study11. First golden Harbor camera drive started on ninth/dist/top-speed-ultra.html. NOT PROVEN.

NEXT. Add an equivalence test and divide hotel generation across idle approach ticks. Check the full Retro palette and its geometry costs. Review the rest of study11 and repeat the passage. Investigate the black car before accepting a full-game after. Original controls and the off-axis retakes continue separately. Do not apply the staged patch in the shipping tree until the controls are complete.

## 08:09 PT · Approach work and lobby inspection

Clean assembly 13 matches the isolated game patch. The 32-edge Miramar shell now builds the roof, each wall, then the court over 34 idle Ultra stream ticks when approaching the six survey cells. No per-frame scene mutation. A direct relocation can consume a partially built shell. Test node tests/city-v2-hotel.mjs --src=tests/out/city-v2/assembled13 passed. Compared unrounded batches, lamps, offsets after existing geometry, packed normals and other attributes, trim and full indices at 1, 7, 33, 34 and 43 ticks. Tested exit, consumption, two different graphs and quality downgrade. Cold direct 11,329 triangles took 37.89 ms thread CPU. Fully prepared append took 11.91 and 14.21 ms. One partial finish took 51.39 ms here. The 50 ms driving target is NOT PROVEN. Added --idle to the six-tile diagnostic to measure real District consumption in the next assembly.

[All 18 entry studies](workshop/eleventh-entry-study.jpg) reviewed. Contact at the market and the new stems are better. The corner sign is legible from the crossing. The hotel still uses the original shop shelves in its central doors. Give the ground floor its own check-in area and a quieter lounge before final acceptance. The 12th clearance, buildings, stream cost, words, junctions, shade, paving detail and loader checks all passed. The thin signage alternative measured 803,112 bytes and 15,250 triangles including six signs and eight fields of tactile dots in isolation. Test on a combined assembly next. No street gate changes.

NEXT. Integrate the Retro panels into the isolated workshop, including StreetLights in the optical test. Check full tiles against both assembly 12 and the control with the real District queue. Review the hotel and passage changes, plus a separate reflection diagnosis on the game. Before controls and the first trial film still running.

## 08:13 PT · Retro road buffers and through-drive inspection

The six cells share only identical post-bake road and fine-strip vertices. Exact agreement includes packed normals, lamp bytes, colour, skin, paving and XYZ. Leave all upright faces consecutive for Shine. Retro uses the existing palm crowns on these six cells and uses the existing StreetLights sheet for six signs and the eight fields of tactile dots. The sheet guard passed against five speed values, a deliberately conflicting future layout, bounds, all six names and all 20 dots per pad. Isolated sheet cost on first use is a 696 by 76 temporary paint and one refresh of the existing texture. There is no additional persistent texture. The six new tile meshes in assembly 14 total 801,432 B before the 1,680 B of signs and fields. A full game memory comparison is still outstanding. The optical study now includes the same lights, labels and signal faces as the game.

[The 12 passage views](workshop/twelfth-passage-study.jpg) confirm the gallery slab now ends at the opening. One lamp housing crossed its own diffuser. Its colour had filled the missing rotation argument in the box call. Added a zero rotation and an assertion in the common building geometry fixture. Check the correction in a fresh study. The 13th assembly clearance and building checks had passed even with this visible error. Its earlier sixth-study production build and game typecheck both passed, but predated these lamps.

Added an opt-in --probe-log to the camera. A probe cycle takes seven three-frame stops, so the last filter step lands on Noon 03 in the short trial. The live camera was spanning four rainy placements and two daylight placements in this cube. The diagnosis now reads the actual float targets after capture and records nonfinite texels. Use only a separate diagnostic directory. The recorded baselines are untouched.

NEXT. Verify the combined idle-stream test, study13 Retro labels, the new housing and the Miramar room. Compare the readback on the unmodified trial. Keep the match to the original controls and record the real shader, CPU and device gaps. Nothing in the released game changed.
