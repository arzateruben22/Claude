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

## 08:18 PT · Exact isolated reconstruction and contact corrections

Repeat with node tools/city-v2/assemble.mjs local-review from the game folder. This creates tests/out/city-v2/local-review. It requires a clean new output name, checks the patch, copies the TS modules, hashes the edits and checks the default switches. The 15th assembly matched the studio copy file for file. In this version the inn has a check-in desk, stone counter, pendant lamps and seascapes at separate depths behind the ground-floor glazing. Guard the two wet-streak fractional powers against interpolated values outside the unit interval. This mathematical guard does not establish what caused the black panels. The separate readback run on the older fourth build started. The warm hotel equivalence, sheet fixture and building tests passed on the 15th reconstruction.

Assembly 14, node tests/city-v2-stream-cost.mjs --before=../../../.. --src=. --idle from its own game directory. The real District consumed a prepared hotel exactly once and matched all six direct hashes. Idle peak 26.578 ms thread CPU, main tile build 403.34 ms against 571.874 ms cold in the same process. This is far over the phone target in this host test. The measured mesh and plate subsets and their limitations are in REPORT.md. Examined all 16 [Retro study views](workshop/thirteenth-retro-study.jpg). Real signs visible on five of the six plates within the four displayed cells. The market fronts grass and the inn has a blank corner. Sol Nuevo has a small overlap at the end of the passage wall. Fix those in the next pass. The first attempt to film the ninth build exceeded 600 s before the menu, with no recorded frames. Retry queued when the earlier checks release CPU and RAM. Original 262 of 384, seven off-station retakes.

NEXT. Finish the 15th optical study, review the shot at the office and the passage, confirm the Retro revisions in a separate build. Check the probe log, recheck the actual game and finish the original camera matrix before applying changes to shipping source. Keep Diamond and wider work on hold until the 300 m block passes.

## 08:26 PT · Count the plates and test the actual overlap

Rebuild using node tools/city-v2/assemble.mjs porch16 on a fresh checkout. From this new copy, node tests/city-v2-stream-cost.mjs --src=. --before=../../../.. --idle --retro-budget passed. The six Retro tile meshes plus 15 new plate quads use 806,352 bytes and 15,304 triangles. This includes the shared corner sign, 6 named frontages and 8 fields of tactile dots. The margin is only 195 B and 190 triangles under the original subset. No general memory or CPU pass is inferred. The hotel now has two Retro canopy faces, the market has a short paved forecourt and simple produce trays, and the doors of the named shops have a rail.

The new cross section caught duplicate planes on both edges of the old motel, both tiers. Ran this test against the 15th isolated copy. Both old ends had 2 surfaces instead of 1. They now meet the inner returns without crossing them. Both geometry and clearance passed on 16. Assembly 14 passed all ten CPU checks. The lean-12 typecheck failed with TS2554 on the earlier lamp housing. Corrected the rotation argument in a36132f0e. The next complete game build is in progress. Vite first reported a missing font in the 15th copy. Restored the game font directory for packaging, added that directory to assemble.mjs and will repeat the build from a clean copy before shipping.

Reviewed all 15 [hotel and passage views](workshop/fourteenth-lobby-study.jpg). The housings are square now. The lobby wall repeats the same artwork and lamps. One green mark seems suspended between a shrub and the hotel forecourt. Ray tests into the two affected pixels returned only the sand slab and original ground, without any inserted opaque geometry there. Check the shrub cards separately. Independent visual pass on existing frames scored geometry 8.4, junction 7.5, form 8.0, depth 6.8, materials 5.8, day 6.2, golden 6.8, night 6.7, wet 6.0, life 4.5, speed readability 6.5 from stills only, frame rate NOT PROVEN. Still below the bar.

NEXT. Vary the interior, add hotel and tyre contact, add small groups to the three main entrances and inspect again. Verify the new Retro visor and signs in study16. Read probe4, control retakes, lobby15-vite and ninth type results. The main control run reached 264/384. No main source changes.

### 31 December 2026, 08:40 Pacific

Reviewed the [wet upright controls](control-review/Wet-Tall.jpg), [16th Retro study](workshop/sixteenth-retro-study.jpg) and [daytime close views](workshop/seventeenth-day.jpg). These last two use the real mesh and local lighting. Neither substitutes for the complete game's cameras. The 17th isolated build varies the hotel reception, grounds the tyres and canopy in the street material, and uses the existing pedestrian batch for visitors at the four entrances. 17 visitors by day, 18 at night. Rain leaves 10 and 11. At full visibility the added 11 cost 1,012 packed bytes and 2,310 triangles. No Retro changes here.

Clean assembly lives17 passed guests, hotel, shade, clear and buildings. Forcing night-only visibility failed the guest test. The first contact check placed the first row from the wrong origin. Corrected the test against the parking transform. Four piers and 24 tyre positions passed with a 10.3 mm maximum tyre offset. Moving one 20 cm by injection produced 202.7 mm and failed. 997 panes across the 24 Ultra buildings. The green shape in front of Miramar is still visible.

The 15th Vite build, single file and phone copy succeeded. 28,245,278 bytes. All 13 fonts are present inline. The four relative font references are inside standalone walking templates. The game leaves out those tags in embed.ts. Its full typecheck is still running. Opening a real phone remains NOT PROVEN. Baseline approach passed. Diagnostic probe4 timed out during startup, so the black car cause remains open. Repeating the probe separately from the official set. 273/384 control pictures, 12 displaced wide shots reshot, tall retakes under way. The owner’s paused mode stays outside the baseline queue with its row visible.

NEXT. Inspect the other two light sets, identify the detached patch at the flower bed, increase the realism of motel rooms and the street-facing roof. Recheck the active control and film logs. Keep the original game intact until Phase A completes.

### 31 December, 08:54 Pacific

Sol Nuevo now has separated courtyard rails, rolled clay ends along the full western eave, frames, latches and reflected warm light on the stucco under its lamps. Reviewed [21 material and geometry views](workshop/eighteenth-motel-study.jpg). The guest, clearance, building, stream and mounting checks passed on rooms18. The final bracket probe tests the supporting masonry instead of the smaller face of the fixture itself. 621 rays at 69 housings measured 7 mm of embed. A deliberately moved lamp failed with a 113 mm gap.

Turning off only the shrubs removed the isolated green spot in front of Miramar. Reused the unused quadrant of the leaf atlas for connected shoots on this block. The original three active cells matched exactly between open and closed game in the browser. At the shader threshold the new cell has a single connected region of 4,429 pixels. An extra detached 16-pixel piece failed. The studio shader compiled, the flower no longer blocks the hotel entrance, and the same camera now shows the stems.

Six Retro cells including signs use 806,352 bytes and 15,304 triangles. Six Ultra cells use 3,440,841 bytes and 58,777 triangles, outside instances. Warm build CPU peaked at 1,009.7 ms here, with heavy contention. No phone speed claim. The open original budget and card diagnostic reruns passed. 284/384 original pictures. Software startup of film B timed out after 600 s. Film C starts upright and rotates the viewport before the first recorded frame, leaving the existing deadline and the full output resolution intact.

NEXT. Centre the check-in room on its own glazing, give the edge-on pendant actual depth, improve the pavement borders, review the planner bypass and trace steadily rising texture counts in the unmodified game. Read parked, ninth, lobby15-types, trialfilmC, probe4b, original-web, before4. Finish control retakes before changing the checkout's game source.

### Owner pause, 31 December 2026, 09:06 Pacific

Saved at the owner's request. No integration, release, merge or changes to the default switches. The live working tree still builds the original game. The reproducible proposal is the assembly, including the glass, entrance and foliage for this first block. Part 2 has not begun. The two separate character branches have their own logs.

The [24 noon portrait shots](control-review/Noon-Tall.jpg) complete the first-pass Ultra controls. At pause 288/384 original shots and 13 of 18 initial retakes existed. Builds 9 and 15 both passed the project typecheck. The 15th phone copy weighs 28,245,278 bytes. Newer work in office19 puts the reception fittings in motel coordinates, replaces the flat pendant with a volumetric opal globe and seats its fittings on the sloping soffit. Verified all 16 projections, stem and cap. A flattened pendant failed at direction 2. Studio views, whole-game verification and visual review of this revision are incomplete. A proposed shortcut for five cells matched output but increased total measured CPU from 1260.890 to 1407.248 ms on a congested host. Held it out.

Original tall Ultra reached 299 page textures against 97 on the driving renderer. A [separate diagnostic](../../tools/city-v2/diagnostic/README.md) reproduced the potential stale count on a synthetic detached canvas. It has not proven what happened on the real route. Original budget limits and instrumentation are unchanged.

Stopped queued camera retakes, the follow-up venue diagnostic and the remaining web batch. The current drive-through command may finish without its parent writing a result, so treat that result as incomplete until confirmed. No automated next phase. Only already-started finite commands were left to finish if the workspace stays available.

NEXT on explicit resumption. Read tests/out/city-v2/{before4,parked,probe4b,trialfilmC,study19,office19-npm}.log and their .rc sidecars before starting any duplicate work. Inspect the saved views and clips. Resume missing before pictures from original/top-speed-ultra.html with camera.mjs --set=before, never --redo. Reaudit with check-stations.mjs --audit=before and a new --list file, then reshoot only the failures in --set=parked from the identical game. Use align.mjs before parked aligned once all originals and retakes are present, verify check-stations and city-v2-budget --before-only against aligned and finish missing original browser checks with the frozen tree. Keep the separate paused mode excluded. Revisit the black daytime paint and per-context totals. Finish the Harbor block before widening the rebuild.

### 1 January 2027, 15:46 Pacific • sidewalk walk and reception

Resumed from the saved control captures. The [golden Retro portrait set](control-review/Golden-Retro-Tall.jpg) contains all 24 original views. The first three need the stopped-car retake because the original camera arrived with steering input. The original game, shipping gate and test limits remain untouched. The isolated phone build 19 packaged successfully at 28,256,673 bytes.

The [18 street studies](workshop/twentieth-harbor.jpg) use the game meshes and fixed studio lights. The new office sign has an opaque enamel field, a thin warm rim and two suspension rods. The wall clock no longer shows through the letters. In the straight view the trim still covered the clock. I moved it further along the back wall for the next build. The 621 lamp rays and 16 pendant directions passed. The existing route test found 18 visitors, including 17 by day and 10 on a rainy day.

I followed the owner's updated direction for the sidewalk figures on this block. They now shorten the first and last steps, swing the opposite arm, bend a knee, plant a flat foot and move forward through both lengths of the path. The existing instanced mesh, uniforms, reduced motion setting and contact shadow remain. The parked poses, umbrellas, other streets and closed game keep their old paths. The review runs in an isolated assembly, before street integration.

The new WebGL2 transform feedback check runs the actual rig on the 3.10 and 7.66 m paths at 120 Hz and samples the resulting motion at 30, 60 and 120 Hz. A first trial scaled the planted foot by velocity, which introduced up to 0.2332 m/s of slip. Removing that second scale reduced the largest measured mid-plant slip in this probe to 0.0034 m/s. The deliberately reversed stride failed at 2.3779 m/s. Sole height reaches 0.089 m in the swing and stays within the floor tolerance on the plant. Contact shadows stay at 4 mm. On the side camera a bent knee crossed the hem. Tapering the skirt and keeping the covered knee within it moved the tested clearance from −9.96 to +9.58 mm. Removing that constraint fails the test. These are vertex measurements on the host. They do not establish phone frame rate.

NEXT. Inspect the corrected side camera, verify the cold assembly checks and the full set of stopped-car controls. Check the local wall planner against the original draw buffers, including wet reflections.

### 1 January 2027, 15:57 Pacific • street buffers and motion review

Reviewed the revised [lobby and street entrances](workshop/reception-and-fronts.jpg), [the original 24 night portrait views in Retro](control-review/Night-Retro-Tall.jpg) and motion at the counter. The clock now fits between the right pier and the window edge. The [7.8 second side comparison](workshop/Harbor-walk.mp4) decoded to 234 frames. I checked the stance and folded return against the grid, including the knee at the problem frame. The material uses the same draw path and attributes. This clip does not measure phone speed.

Measured the frontage and pack changes on a separate copy of assembly 19. A local wall check lets the planner skip planning only where ordinary walls are replaced by the survey. A possible surviving stall still invokes the full planner. Packing shares matching corners after lighting, while a bitset of panel starts preserves the wet reflections. In nine cells including entry, both sides of the boundary and all six survey tiles, the Ultra triangle attributes, mirror contents and bounds matched. 114,485 vertices fell to 110,036, with all 58,925 triangles retained. The six Ultra buffers went from 3,444,645 to 3,324,522 bytes, saving 120,123 bytes with 5,650 bytes of extra CPU masks. Retro buffers matched byte for byte. Including the added plates, Retro has 195 bytes and 190 triangles to spare on the six-cell comparison. The candidate still needs a full-game peak check.

Two runs per variant, one in each order, measured a median 389.7 to 210.034 ms on the busiest tile and 851.763 to 672.175 ms for all six. The improvement comes from the planner. Packing itself rose from 129.782 to 218.222 ms total. This is CPU work on a loaded cloud host. The 50 ms threshold is still open. Earlier game changes require a second check of the combined assembly against the pre-pack geometry.

The garden test first stopped at Chromium discovery. Pointing it to the locally installed browser made the same check pass for both 20 and 21. The real rig check passed in 21. The original closed-map drive-through failed for 102 and 899, including driver transfer. Its open-map run remains in progress.

NEXT. Check the production build and the sidecar pose audit. Inspect daylight body paint and reflection readbacks in the 24 camera retakes. Finish the original wet and midday portrait sweeps. Check a second close-up pass on the seated diner customers and the prepared tile handoff.

### 1 January 2027, 16:05 Pacific • Cometa booth motion

The original drive-through test passed all six routes with the diagnostic street switch. See [baseline](BASELINE.md). Of the original set, 360 views through the wet sequence are saved. The last group is midday portrait Retro.

Reworked the [Cometa booth close-up](workshop/Cometa-interior.png). The first trial accidentally gave the customers bright arcs over their heads. I reduced the highlight and kept it inside the hairline. The taller diner transoms now show the same room up to the real top of the window. Different hair profiles, sleeve colours, head nods, cup handles, moving steam and pendant cords come from the existing glass calculation. This does not add a draw, vertex, texture or light.

Reviewed the two close views by day and night at two clock times, with and without reduced motion. Both times now give byte-identical images when held. With motion on, the crops had 777, 819, 342 and 360 changed pixels respectively, at least three code levels apart. Passing in an active image for the second held frame failed as expected. The first attempt was blocked by the subprocess sandbox. The rerun with local FFmpeg passed. Both views used 79,497 triangles and 13 calls by day, 79,431 and 12 at night, in the study rig. Whole-game frame and memory costs are unproven.

NEXT. Finish original coverage and verify the held camera positions before applying the assembled design to game sources. Recheck early tile preparation on a second visit and in the integrated geometry.

### 1 January 2027, 16:18 Pacific • control coverage and repeat visits

All 384 original PNGs and sidecars are saved. Reviewed the [last portrait set](control-review/Noon-Retro-Tall.jpg). Preserved the first 21 mismatches and used the validated parked retakes. The finished camera matrix passed 384 of 384 station checks and the before-only budget command. The [baseline table](BASELINE.md) includes the true timings, six counters and links to every measurement. The original browser suite continues on an independent copy of the old code. The source and executable hashes remain separate from every candidate.

The 21 production build passed and its phone copy is 28,260,801 bytes. The first iteration of staged idle preparation shifted too much work into idle ticks, failed to handle repeat entries and sometimes rebuilt the street behind the driver. It was rejected. The updated version packs future sections in small pieces with a four-slot limit. A turn within the approach distance reuses the old typed arrays with a fresh geometry wrapper. The old wrapper still releases its renderer resources. A real jump or a delayed load must retain the fallback.

On a 200 mph CPU simulation with turns at 900.9 m and 694.6 m, assembly 24 matched all 24 sets of geometry, masks, bounds, reflection data, signals and metadata. The reference peaked at 398.13 and 500.62 ms as cells became active, the candidate at 0 and 2.75 ms in the corresponding instrumented calls. The work has moved earlier. The largest idle steps were 89.54 and 134.28 ms. Six samples still exceeded 50 ms versus 19 before. Rendered drive and phone speed checks are still outstanding.

NEXT. Handle the case where the first Harbor module arrives late or graphics quality changes while the window already contains six surveyed tiles. A small-mesh reproduction on assembly 24 showed five holes on the first frame of a one-cell replacement. Check all 25 tiles remain visible after correcting the real stream path. Inspect the newly built game and its actual probe readbacks, then check the latest version with the street suite.

### 1 January 2027, 16:23 Pacific • late entry and the parked sign sheet

The late module reproduction on assembly 24 stayed at zero of six surveyed tiles after six calls. Changing graphics with a one-tile allowance left only 20, 21, 22, 23, 24, then 25 meshes. A denied drawing surface left the sign faces blank until the driver moved.

The district now fills real holes first, swaps a fallback or old tier only within the remaining allowance, and reads the chosen detail before first entry. Stationary plates back off after a denied surface and reuse the existing texture. Leaving or disposing the district cancels the retry. No extra timer.

On assembly 25, `node tests/city-v2-entry.mjs` passed closed, direct, delayed and held entries. The one-at-a-time window held 25 meshes throughout, with 1 through 6 correct replacements. `node tests/city-v2-sheet-retry.mjs` recovered 36 vertices on the fourth draw attempt after three refusals. Both checks use small synthetic inputs to the production classes. They do not verify device graphics. Real survey, junction, sheet and planting checks also passed. The earlier stride21 comparison to walk20 passed both nine-cell geometry comparisons. Ultra used 3,326,442 bytes vs 3,446,565 bytes in the measured cells. Six Retro tile buffers and plates still use 806,352 bytes and 15,304 triangles.

NEXT. Finish the assembly 25 build and verify all 40 integrated sources against its receipt. The unchanged control suite continues in its own original source tree, separate from the candidate. Finish the float readback and golden hour drive. Resolve the remaining preparation spikes before rating the block. Keep closed by default.

### 1 January 2027, 16:31 Pacific • runtime integration and the paint regression

Moved the staged modules into the actual Anaheim game and applied the integration patch. Compared the resulting files to the full source snapshot for release25. All 40 changed files matched their SHA-256 receipts and all 1,022 files under src matched byte for byte. The street switch and platform file still match the original. The detached assembly script now copies and verifies the current runtime without applying patches. The old split checkout is preserved in revision `51d036f95`. Geometry checks now always exercise all 24 lots and the production finish identities.

Review26 passed the paving, wording, buildings, clearance and motel checks. The 34,489 wall probes per tier found no missing faces. The 590 surveyed sill corners had 12 cm of reveal. The closest low face to the road was 2.045 m away in Retro and 2.221 m away in Ultra. The 621 motel attachment rays found at least 7 mm of embed. Assembly 25 passed survey, junction, entry, panel retry, sheet, garden, stride, loader, repeat drive and stream checks. All 24 simulated handoffs were ready. The 14 slow preparation steps are still a risk. Removing a panel in the earlier pack test triggered the expected mismatch at -54050.

The first paint sample mistakenly read the dim glass of the driver's mirror in camera 05. Moved that sample onto the red hood, without changing either threshold. The six original noon paint samples now contain 64.7 to 96.2 percent red. On the rejected early build, cameras 03, 04, 05 and 06 each produced 100 percent black in the same areas, and all four failed the new check. See `node tests/city-v2-paint.mjs --set=before` and `--set=hero-game1`. For the diagnostic build use `--set=proof21 --probe` once the full 24 views are available.

NEXT. Finish release25-build and release25-qa. Compare the closed street shader with the untouched game and the open shader with release25. Test shorter hotel preparation against the same geometry. Continue the original and integrated Anaheim suites in their separate folders. The 384-view baseline is complete, the full matched after run is NOT RUN.

Assembly 25 completed all 12 selected checks including the Retro and Ultra buffer comparisons. Together with the five on review26, 17 focused checks passed on the runtime sources. All complete rendering, browser, game regression and hardware checks remain separate. The original game source and camera folders are unchanged.

### 1 January 2027, 16:41 Pacific • shader scope and smaller geometry steps

In the normal closed game there is no need to compile the hotel and diner interiors. Moved the surfaces into one gated source. `node tests/city-v2-closed-surface.mjs --closed=tests/out/city-v2/frozen-agents --open=tests/out/city-v2/release25` passed with identical Lambert vertex and fragment code after stripping comments and normalising spacing, and identical uniform names. Closed and open fragment source lengths were 84,130 and 120,103 bytes. Injecting the extra uniform with `--break-gate` failed. This is source coverage. Shader time and device FPS remain unmeasured.

Split the three longest hotel walls by floor. The 22,959 vertices matched in all eight raw comparisons. The largest single emission fell from 8,642 to 2,654 vertices. On the motel, grouping returns in fours helped a little. Grouping by separate west galleries and splitting the three long courtyard fronts by floor worked better. The motel still emits exactly 13,272 vertices. The largest chunk fell from 2,800 to 1,260 and three successive chunks from 6,276 to 2,687. The new motel check rejected a changed index order. Both the direct and split output have the same geometry, lamp data, trim and paint.

On the coast27 assembly, paving detail, customers, shade, the hotel and the motel passed. Against assembly 25 on another 200 mph CPU run, all 24 handoffs were ready with identical output. The reference had five samples over 50 ms and a 168.934 ms peak. The candidate had six and a 138.428 ms peak. North improved. South got worse. Keep the smaller maximum chunk but do not claim a smooth drive. The phone budget is still open.

Independent reflection diagnostics found that a single finite maximum could hide a negative infinite colour channel. Check each channel and the latest cube face even when the filtered result still looks clean. The artificial readback passed nonfinite values, recentering and failure recovery. This instrumentation runs after the screenshot and only with --probe-log. The current proof21 run started on the previous reader. Keep that limitation in mind.

NEXT. Check the two builds, the actual wide captures and the real Harbor drive in tests/out/city-v2. Verify the phone file and run the paint checks. Inspect the worst plates and frame times before scoring Harbor. The original street regression and new Node comparison are still running. Exclude the dropped mode from every action.

### 1 January 2027, 16:45 Pacific • first matched camera

Compared the original and stride21 wide Ultra frame at golden hour at Harbor 01. The position and heading matched exactly. Draws went from 380 to 366, triangles from 1,127,177 to 983,909. No nonfinite pixels appeared in the filtered map. A temporary navigation hint appeared in the new picture. The replacement removed the canyon of vertical signs and the wet sheen from this dry shot. The cross street is dark and the forecourt is still sparse. The first frame of the 36 mph cockpit drive shows the roofline and mirror cut across the diner sign. Look again as the car passes. Nothing in this comparison proves the daylight problem is fixed.

NEXT. Inspect proof21, film21 and release25-build. The open shader equivalence and cumulative direct geometry checks passed. The queued coast27 build uses all 1,023 game files byte-identical to this revision. Continue verification in parallel with the frozen original suite.

### 1 January 2027, 17:06 Pacific • matched comparison and independent review

Release25 passed the TypeScript check and production build, including 1,007 transformed modules. The local phone page with both street overrides is 28,269,506 bytes against the original 28,157,986. This is an interim file. The main release switch stayed closed. Coast27 passed typecheck and is building.

The six golden hour views matched by camera between aligned and proof21. The offline reader uses reduced review copies and retains the PNG sources and camera records separately. Checked the reader at 375 × 667 in both orientations. Reproduce with node tools/city-v2/block-review.mjs --before=aligned --after=proof21 --light=golden. Run the same command for night, wet and noon as those sequences finish. See workshop/harbor-review.md for the independent review and its missing measurements.

A new regression appeared on review26. The unchanged open anaheim-frontage check found 20 or more missing walls. The original passed open. The rendering pass had removed some walls after the frontage plan had already exposed them to other consumers. The candidate now makes this decision in the shared plan. Its open frontage check passed with 15,482 slots on 121 streets. The first rerun lacked the original test in its snapshot. Copied the unchanged test and ran it there.

NEXT. Inspect the new driveway and skyline studies against the earlier frames. Verify the 35 mph post is outside the driveway, record the original grid sign and forecourt checks plus the injected faults, then commit only the tested files. The existing baseline browser tests, new Node comparison, real camera, film and phone build are still running.

### 1 January 2027, 17:10 Pacific • two open driveways and lower approaches

The [three paired studies](workshop/driveways.jpg) use the street mesh and fixed study lights. Top is the previous surface. Bottom is the corrected surface. These are inspection crops at reduced size. The first new attempt exposed a post embedded in the driveway and a diagonal grass seam. The second aligned two expansion joints to the actual flared ramp, carried the ground slabs to the diner and moved the sign. The sign is visible from its unpainted reverse in the right view.

- Entrances 3780 and 1457 reuse three quads each. Heights and flare are estimates. The lip is 90 mm outside the road in each case. New lengths are 15.96 m and 12.63 m. End centres are within 2 mm of the mapped axes. The north terrace edge came back 28 cm, clearing a 13.8 cm overlap.
- For open link 13 keep the 38 m route station. Set the physical post 9 m farther along the sidewalk. Use the physical position for the setback, tile ownership, traffic sign mesh and roadside prop spacing. The original street and speed remain. An independent CPU check of the same trim and mounting location across six cells tested 1,524 triangles between 5.5 cm and 2.7 m high and eight nearby records. Minimum raised surface clearances were 13.48 and 86.96 cm. Sampled walking envelopes cleared the aprons by 1.796 and 10.854 m. Dynamic traffic is untested.
- Physical mounting and driveway test passed on both switches and both detail levels. There are 829 posts on each map. One moved on the open street, zero on the closed street. Restoring the obstructing post and burying the lip each failed the test. The original open grid sign test passed with 193 posted limits. The original forecourt test first failed to launch with its offline tools missing from the snapshot. Copied the untouched tools and it passed with 58,478 probes. The clearance check passed both detail levels. The six Retro buffers plus sign allowance measured 806,352 bytes and 15,304 triangles before the trim and post adjustment. Those two adjustments replace coordinates only.
- The new sightline check passed. The three tested high commercial walls fell from 42.8, 43.2 and 35.2 m to 7.6, 8.0 and 8.4 m. Across those cells 223 elevated sign pieces disappeared. Forty-one sampled rail tops no longer glow. Both unrelated approach streets retained 15 lit rails. An injected tall wall failed the check. This covers the synthetic walls, not every roof. The coat of paint on distant shops and the actual moving transition need a fresh game view.
- The second offline reader passed all six night comparisons and its phone layout checks. The proof21 camera and film21 captures predate the driveway and sightline revision. Their timings use software rendering.

NEXT. Finish the verge31 production build and check the phone output. Inspect both directions in the longer sightline study, all four remaining driveway night views and the new rain and noon proof. Keep the wet bodywork check open until all 24 game images arrive. Compare the active baseline and review26 runs. Recheck the palm base, interior light and life at Cometa and Sol Nuevo. Never pass off software timings as phone performance.

### 1 January 2027, 17:18 Pacific • sightline study

The [longer view](workshop/harbor-sightline.jpg) uses the same lighting, camera and expanded inspection range for both rows. The distant elevated shops and glowing rail are gone in the lower row. The two fixed golden views each saved 9,692 triangles with no change in calls. Coast27 completed production packaging and the test page at 28,269,859 bytes. Verge31 remains under test. The near light has a separate fault. A dark rectangle appeared at the two driveway joins in the first night study. A candidate carrying existing light across the tile boundary improved the four views. Next compare the copied positions to their actual building lamps before adopting it.

A second forward preparation experiment reduced peak intervals on this machine, but southbound intervals above 50 ms went from 17 to 23 and p95 from 95.82 to 123.70 ms. Rejected the patch. Preserve the current scheduling and audit earlier work on cell -53049 before attempting more changes.

### 1 January 2027, 17:22 Pacific • continuous night paving

The [four night studies](workshop/driveway-night.jpg) showed the drive crossed the boundary between the terrain batch and the lit businesses. The upper row lost the building's light at that boundary. The lower row includes the existing lamp falloff at the ramp vertices, with no extra reflection source or shader. The four views had identical counts across versions at 13 calls each. The pictures are Ultra studies with fixed lighting.

The first position check caught two nonexistent tunnel lamps on Retro, which omits those fixtures. Restricted that light to Ultra. Every copied location now matches a source fitting within 2 mm in the real building generator. An injected 40 cm offset failed. The six Retro cells including signs still use 806,352 bytes and 15,304 triangles, with 195 bytes and 190 triangles of headroom. The extended camera study passed both cases in the city-v2-apron check. The six wet view pairs are ready, decoded and checked at both phone sizes. The existing reflection probe can still be finishing its previous cycle during a weather change. Do not claim the filtered reflection has settled based on finite values alone.

NEXT. Check the spill33 build, which matched 1,023 current source files on assembly. Verify proof21 body paint and reflection data once the six noon images are available in proof21. Inspect the matched views in all four light settings and compare the guarded palm study. Preserve the original tests and continue the pending runs.

### 1 January 2027, 17:33 Pacific • six positions in four lighting conditions

Replayed the previous daylight failure with stride21. All six sampled bodies read as red, from 64.0% to 96.2% in the individual patches. Black pixels in the same patches ranged from 0.0% to 6.5%. The paint test and all 24 reflection readbacks passed. Six rows in [the matched readings](workshop/harbor-24.csv) still carry a previous reflection key. Treat those as transitional. All four comparison pages passed both simulated screen sizes, with all images decoding and paired controls working offline.

Read the 24 Harbor pictures as six distinct places repeated at golden hour, dry night, rain and noon. These are earlier than the driveway, road sign, stacked shop and cross-boundary lighting edits. Noon now separates the car and street in 03, but 04 still draws the eye to a flat trunk and a sharp square opening. In 03 at night the office and lit stair are visible and the far rooms disappear. A small patch of nearly blue roadway survives near the diner. Check the shop lighting, palm and road from both sides in the next game replay. Keep the film and the host preparation runs separate from device performance.

### 1 January 2027, 17:52 Pacific • motel drive at a shallow angle

The [first pair of studies and the revision below](workshop/motel-returns.jpg) use identical fixed inspection lights. The entrance used to read as a solid dark panel from an angle. The wall now has a warm upper finish receiving both overhead lamps, a narrow ochre stripe and a teal lower band. The two drive surfaces follow the original survey. The first attempt drew the angled return three times in the middle, making mottled triangles that were clear in the street view. I reversed the order of the lighting samples on the opposite wall.

The original geometry check guarded only the straight wall. The added section test in city-v2-motel-steps caught three hits instead of one at x = -7845.38 m, y = 1.438 m in that first revision. It now finds exactly one surface at all 310 locations. The motel, split, building and apron checks passed. Reviewed three night angles and a golden approach. This adds 48 vertices and 24 triangles in Ultra and zero in Retro. The views still required 13 calls in the three night studies and 14 in golden light. These are street material studies with the rear of a road sign visible, separate from the game proof.

Verge31 and spill33 finished typecheck, production build, single-file packaging and the owner test copy. The 28,271,440-byte spill33 phone page includes the new driveway lighting but predates this wall. The game switches are unchanged. The original grid drive finished its 24 numerical runs and has not returned from the first traffic capture. Review26 passed the original neon2 and neon3 checks. The full sweep, street film and physical performance remain pending.

NEXT. Review the photographed palm replacement at street level, preserve the wet mirror and Retro checks and rebuild with the approved changes. Keep the fresh production replay, sightline, 200 mph drive, soak and device checks open. Do not widen the survey based on isolated studies alone.

### 1 January 2027, 17:59 Pacific • 37 Harbor palms

Compared the [road approaches](workshop/harbor-palms.jpg) and [curb views](workshop/palm-curb.jpg) at golden hour, noon and night. The original upper rows show a dark square bed and flat, wide shaft at Cometa. The lower rows use a smaller radial bed, flared root and shared shaft vertices. These are fixed street lighting studies. Their comparison includes the previous motel walls on both sides. Golden hour and noon stayed at 14 draws, night at 13, with ten programs. The noon rings are still too regular and the golden trunk picks up a floor band near the roofline.

Compared the actual integrated source to 1ca40ef82 with city-v2-palms. All 37 ordinary Ultra trunks retained their crowns and all 222 shaft reflection panels. Removing panel bits failed on tile -53049. The six survey cells use 3,885 fewer upload bytes and 518 more triangles. All seven Retro cells, including the boundary control, matched byte for byte. The closed Ultra control also matched. The six-tile cost test with the original source, warm-up and Retro budget passed. It measured 3,324,633 B and 59,515 triangles for Ultra. Retro with plates stayed at 806,352 B and 15,304 triangles. Peak idle CPU interval was 26.301 ms in that fixture. This is separate from game frame times.

NEXT. Inspect the bark projection repair under the same studio lights, then check the new production build. Complete the film. Keep game capture, physical speed, the rest of the streets and the larger second brief open.

### 1 January 2027, 18:09 Pacific • trunk lighting

[Same 37 palms, two lighting passes](workshop/harbor-grain.jpg). The top row is the rounded shaft, the bottom row removes the false floor line and aligns the grain. The strongest noon stripe measured 29.60 before and 5.96 after at the pavement camera. The chase-view seam at night fell from 7.62 to 0.22. One small triangle of projected shadow is still visible near the base in daylight. Counts match across the two passes, with 14 draws in daylight, 13 at night and ten programs in both. These measurements come from a fixed studio, separate from game timings.

Ran the integrated palms check against the earlier walls snapshot. All six shader fragments match byte for byte with streets closed. The Retro and closed controls matched and the open Ultra geometry delta remained -3,885 bytes and +518 triangles. Started a fresh build of the branch with the new lighting.

NEXT. Verify the full film and production build. Keep live driving and physical phone checks open along with the rest of the survey.

### 1 January 2027, 18:23 Pacific • Harbor in motion

Completed the original golden-hour run on the comparison build. The [clip](workshop/Harbor-golden.mp4) and [manifest](workshop/harbor-drive.json) cover 80.402 m in 600 simulation steps. The car stayed within 3.84 cm of the lane path. No contacts, wall collisions or route errors. Peak calls reached 356 and triangles reached 1,142,046 in this cockpit run. The film has 150 unique images at 2556 by 1180, including one row of padding. Verified frame count, dimensions and 5.00 s duration with FFprobe. Reviewed every tenth frame. The rear-view mirror blocks the sign briefly. A vehicle appears in the left lane toward the end and the right-hand hydrant passes close to the lower edge. No obvious missing tiles in the samples. Software rendering took over two hours, so the playback tells us nothing about device frame rate.

The production build through the first palm change passed and produced a 28,272,932 byte open-streets test copy. The new bark lighting build is separate. The ongoing repeat suite reproduced the baseline closed-state curb failure in anaheim-side-streets and label exception in anaheim-stubs. The open-state side-streets check passed.

NEXT. Check the later build, inspect the counter study and repeat open and closed tests on the final source. Keep the Diamond night film, the remaining street survey and the device trials open.

### 1 January 2027, 18:36 Pacific • Cometa side window

Compared the [entrance at walking height](workshop/cometa-side.jpg) and the [close and distant views](workshop/cometa-hatch.jpg) at the same locations. The east end had a green rectangle opening onto turf. It now has a recessed service window, a shelf, a canopy and a proper paved approach. The small door window still has a thick dark band at noon and a purple reflection at night. The appearance checks use the isolated street scene. The hatch and hatchwalk views are available in street-study.

The integrated pickup test passed 270 samples. Blocking the opening and shortening the shelf both failed as expected. The building suite checked 34,489 wall probes per tier, 271 style pairs, and 590 Ultra sill corners. The clearance suite passed 177,880 Ultra and 76,164 Retro road points plus 15 service paths and 21 approach rays per tier. The revised tile retains all 3,908 wet panels and its 12,808 triangles. Compared directly to the grain study the revision saves 216 upload bytes. The six closed shaders and the closed and Retro controls were unchanged. The total open delta from wall38, including the palms, is -4,101 bytes and +518 triangles.

The preceding full build with the new tree lighting passed. Its owner copy with streets open is 28,273,665 bytes. The new pickup build and some original test repeats are still running. With streets open, the former side-streets, stubs and tapers checks passed. With streets closed, all three checks failed.

NEXT. Check the completed production build and review this corner in motion. The second street, the rest of the survey, high-speed trials, soak and physical phone remain outstanding.

### 1 January 2027, 18:45 Pacific • original road checks

The [40-command repeat](workshop/node-comparison.csv) on the review26 snapshot ended with 25 passes at defaults, 14 more on the open retry and one new failure on the open streets. The original closed game already failed the same 15 cases at defaults. See [the baseline](BASELINE.md) for command details and the original child-process exception.

The open frontage regression was corrected at 393d03835. I repeated the unchanged open check on 94b5dd88b. It passed with 13,364 mirror faces and 15,482 slots. None of the 3,798 checked sight lines were blocked by a frontage. The source manifest for counter46 matched all 1,023 recorded hashes in the checkout. Ten earlier source entries changed since review26, so only the open frontage repeat applies to this later revision.

NEXT. Record the counter46 production build and phone file. Complete the remaining on-road views, both sets of browser tests, the other city blocks and the hardware checks. The original grid-drive browser run is still on the first low traffic capture.

### 1 January 2027, 18:49 Pacific • latest playable Harbor

The isolated counter46 run from the 94b5dd88b sources finished the game TypeScript check, Vite build and single-file packaging. Vite transformed 1,008 modules and reported the large-chunk warning. The game HTML digest is 86be9faba3ea039b74052bd4517525fafbf300d30ed14317a18caf4a21aa8dc9. The separate 28,275,993-byte test page digest is c00db7bf28bbbf1a994ea6ba1d5ce13772ba2ffd609d45f58ca9d70a1e001cf7. The helper verified that removing the temporary street switch restored the original page exactly. This is a private development copy. The shipped closures are unchanged.

NEXT. Evaluate the independent hero review, the outstanding street tests and the unfinished survey. Budget and image results on the earlier drive do not transfer to this build. The motion and driver branches are independent.

### 2 January 2027, 01:07 Pacific • Cometa pickup, service52

The [counter46 comparison](workshop/cometa-service-comparison.jpg), [four rounds](workshop/cometa-pickup-review.jpg) and [eight final views](workshop/cometa-service-light.jpg) show the actual game street under fixed lights. The visor light and noon shade worked in lamp49 but left an empty counter. Guest50 moved a visitor without increasing the crowd. Serve51 added an attendant and a scored apron, but the two people looked away from each other. I stopped the superseded type check (143). Serve52 turns the visitor towards the serving window and reverses the server's profile. The earlier independent [block scores and new local checks](workshop/service52.md) stay provisional. The repeated glass stripe, empty long court, sparse intersection signals, wet verge and rendering costs prevent sign-off.

The service, guest, pickup and closed-surface checks passed. The comparison used 270 wall probes, caught four guest faults and both window faults, and matched the closed shader against counter46. The first FFmpeg readback was blocked by the sandbox. A permitted rerun compared the archived frames and rejected the identical-frame control. The exact-name filter on the initial counter46 rerun selected no frames because the script matches camera plus light. Rendering the two correct views in the same bundle succeeded. Both sets produced 13 draws and 84,338 triangles by night and 14 draws and 84,404 triangles at noon. Before the final gaze edit the wider wall, clearance, word and palm checks passed on the preceding revision. Those checks do not prove a phone budget.

The [corridor test](workshop/corridor52.txt) ran on the service52 snapshot. All 12 legs and 90,282 continuity checks passed. All 1,020 active geometries were released and no standby geometry remained. Eleven planted faults were caught. The host had 84 stream ticks above 50 ms of thread CPU time. Ten coincided with surveyed Retro arrivals. No measured Ultra arrival there was over 50 ms. The run used a warm map and no renderer. The budget and phone soak remain NOT PROVEN.

The [first Diamond site survey](DIAMOND.md) compares two source rings with game boxes. The largest sampled misses are 5.77 m and 3.23 m. Regenerating the overlay and running `node tools/city-v2/diamond-front.mjs --check` agreed. The swapped site was rejected. No runtime expansion beyond the existing Harbor area.

The isolated service52 assembly matched 1,023 source hashes. The game TypeScript check, production build, single-file packaging and separate street test page passed at 01:14 Pacific. Vite reported its large-chunk warning. The HTML digest is 42a6e6aa471b7629638786a7d370e17439cdab12d1f00a3cabbeaf82882e8ec0. The 28,279,255-byte private street test page has digest 97aa73c3c91fcc2b33760a906b3868407b031592305862017204377ad177a9c6. The shipping switch is unchanged.

NEXT. Compare Harbor 04 at dry night and in rain. Run `node tools/city-v2/camera.mjs --set=service52-04 --game=tests/out/city-v2/service52/dist/top-speed-ultra.html --match='^harbor-04-(night|wet)-ultra-wide$' --frames=6 --probe-log` from top-speed-ultra. This pair is queued. Confirm the reflection key before attributing the bright pink patch to paving. Check the pending ground mask with the same pair, then the high-speed render, soak and physical device. The production results and those gates are NOT PROVEN.

### 2 January 2027, 01:16 Pacific • reflection material and rejected streaming trial

A [controlled WebGL test](workshop/reflections54.md) reproduced the camera 04 fault on the ground mesh. The old shader treated straw-coloured ground as reflective asphalt. Both sampled soil patches reflected a uniform red test signal, with 186.18 and 180.33 mean red-code changes. Wet53 suppressed the soil mirror, but missed the opposite face winding on the walk. I stopped that superseded type check (143). Wet54 checks both orientations. Soil measured 0 and 0, the sidewalk fell from 180.52 to 76.42, and the lane held at 234.98. All dry controls stayed at zero. The street closure check against service52 passed. Only the HarborSurface source differs between the two 1,023-file receipts. The shader change uses no new pass or texture.

The [outer-ring trial](workshop/slices58.txt) split a background tile across up to four ticks. Both runs passed 90,282 checks and released 1,020 active geometries. CPU outliers above 50 ms fell from 84 to 77, but elapsed outliers rose from 243 to 439. The fourth call could still run long and the outer edge appeared later. The trial was rejected. District.ts is unchanged. These host diagnostics do not establish a frame rate.

At 01:27 Pacific the wet54 TypeScript check, production build, single-file packaging and test page passed. Vite transformed 1,008 modules and warned about large chunks. The game HTML is 28,280,206 bytes, 997 more than service52. SHA-256 is 713cb180baa80d98910f708c9be3c1f0c1fbf2881b5f44b4cfd9fcda07314659. The separate 28,280,252-byte private test file at `tests/out/city-v2/wet54/tests/out/city-v2/phone/OC-Ultra-Streets.html` has digest 3179e0e273f8720e0e93680b34586dc8fb89b19c105c44906304bdba45bea0c6. No change to shipping access.

NEXT. Both camera 04 pairs are running under `tests/out/city-v2/{service52-04,wet54-04}`. Check each adjacent .log and .rc file. If interrupted, rerun the matching commands in [the reflection study](workshop/reflections54.md) without overwriting completed views. Then run `node tools/city-v2/verge-review.mjs service52-04 wet54-04 --self-test` and inspect both unmodified pairs. A stale rain key invalidates that comparison. Until visual review the result in the production renderer is NOT PROVEN. The speed, memory soak and physical phone gates remain open.

## 2 January, 01:40 Pacific. Building heights near Harbor

The first private Harbor query now gathers the surroundings for the nearest-wall calculation from existing map cells. It no longer constructs every long road in advance. [Comparison and timings](workshop/grid55.txt) cover the closed switch, the original far start, both query orders, 1,535 roads, a deliberate error and all 340 ordered geometry records at 200 mph. The geometry records match. The first 123 lookups fell from 284 to 23 ms of median thread time in isolation. Full corridor peaks still exceed 50 ms. Some runs regressed under concurrent load. This does not clear the block or the speed gate.

NEXT. Check the isolated grid55 build result and repeat the paired corridor test on an idle host. Inspect the two production camera runs above. Keep both streets closed.

### 2 January, 01:59 Pacific • grid55 and camera 04

The isolated grid55 TypeScript check, production build and single-file packaging passed with Vite's large-chunk warning. The [download](workshop/OC-Ultra-Streets.zip) includes a single private street test page. The archive and the extracted page passed the checks in [phone55](workshop/phone55.md). The shipping switch is unchanged. Camera 04 uses the two earlier assemblies to isolate only the change to HarborSurface.

### 2 January, 02:02 Pacific • camera 04 production review

The two full game runs completed. The [unmodified source images and logs](workshop/rain54/) and [comparison](workshop/rain54/comparison.jpg) preserve the original wet patch and its correction. Warm pixels in the fixed verge sample fell from 50.12% to zero. Near the lamp the change was 35.19% to zero. The lane retained its reflection. Both rain captures took 353 draws, 782,912 triangles and an estimated 193 MiB peak GPU memory. The pole base and curb still look too bright.

Both strict comparisons failed. Each car probe still had the previous clear-night key after six settle frames. The vehicle probe does not supply the street's planar light mirror. The wet positions differed by 0.116 mm, failing exact equality. The [diagnostic](workshop/reflections54.md) distinguishes individual ground samples, the controlled WebGL soil check and the failed full-frame match. No car reflection or phone claim. No threshold changes.

NEXT. Before certifying whole frames, repeat both camera 04 captures after a complete new car reflection cycle. Check the actual station and key. Correct the excessive glow under the lamp and curb if it persists. Complete the idle-host grid55 corridor comparison, rendered speed runs, ten-minute memory soak and physical phone review. The first block is still under review. Do not expand runtime architecture yet.

### 2 January, 02:28 Pacific • camera 04 repeat

The [23-frame review](workshop/rain55/README.md) passed for all four frames and all three deliberate faults. The car registered the correct rain or clear scene. The wet grass no longer reflects the diner. The earlier six-frame check remains documented. No game timing or comparison limits changed.

NEXT. Address the curb hotspot, profile the remaining speed spikes on the open corridor and repeat the rendered drives. Physical device performance, the ten-minute soak, collision coverage and the rest of the street survey remain open. Keep the runtime override private.

### 2 January, 02:40 Pacific • wall clearance and the full corridor

I repeated the twelve routes with the street renderers off. The first grid55 northbound runs peaked at the same tile. Profiling there suggested the distance check in frontage planning. I compared bounded queries with the full calculation. [Evidence, limitations and results](workshop/walls56/README.md). Queries matched in 181 cells and the isolated loop ran faster. All twelve routes on the experimental build passed continuity and release. Total ticks over 50 ms increased from 12 to 33. The experiment stays in tools and tests only. The street sources and downloadable ZIP are identical to the accepted grid55 checkpoint. No release flags changed.

The restored production build passed TypeScript, Vite and single-file packaging. The generated standalone HTML matched the private archive byte for byte after extraction. Both hashes matched [the earlier build](workshop/phone55.md).

NEXT. Profile the entire 200 mph north and south route including cold neighbour planning and allocation pauses. Preserve the 50 ms check. Review the curb hotspot at Harbor camera 04, then recheck rendered speed, collisions, the ten-minute soak and physical device behaviour before expanding to Diamond. Retain the existing street flags and the release hold.
