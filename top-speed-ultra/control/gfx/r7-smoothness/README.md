# Round 7 frame pacing

The two builds use the same traffic seed, camera setups and requested presets. This is headless Chromium on SwiftShader. The shared four-core machine frequently took several seconds per rendered frame. Other work on the host varies. Use these measurements to find stalls, especially within a handoff. They cannot establish a device frame rate or thermal result.

For each checkout, freeze the single-file game and both venues in a new folder. Run from `top-speed-ultra`. Replace `before` with `after` on the revised branch.

```sh
d=tests/out/frozen-before
mkdir -p "$d/game"
npm run build
cp dist/top-speed-ultra.html "$d/game/artifact.html"
npx vite build --config src/onfoot/vite.config.ts
cp -R dist/onfoot "$d/"
npx vite build --config src/onfoot/vite.sportsbar.config.ts
cp -R dist/sportsbar "$d/"
node tests/frame-pacing.mjs "$d" --out=tests/out/r7/before --resume
node tests/vv-title.mjs "$d/game/artifact.html" --direct
node tests/anaheim-park.mjs "$d/game/artifact.html" --staged
node tests/anaheim-park.mjs "$d/game/artifact.html" --staged --wide
```

Run `node tests/frame-report.mjs tests/out/r7/before tests/out/r7/after control/gfx/r7-smoothness` after recording. The charts use a log scale in milliseconds. The CSV shows nearest-rank percentiles, counts of display intervals strictly above 33 and 50 ms, ticks with neither canvas advancing, and estimated WebGL allocations. A missing value means unavailable. Do not compare raw counts without checking each sample's duration and frame count. A switch or transition continues through the end of the action even if it takes more than 60 seconds.

The first walking interval runs from the preceding display callback to the callback that first observes a walking draw. The worst step interval can occur later. Pixel checks and strips run separately to keep readback out of pacing. High corresponds to HD in the standalone venues. The first 375 baseline run preceded additional draw counters, so those cells are blank.

`node tests/drive-pacing.mjs` checks the bytes requested for traffic after first upload, seeded transforms, terrain samples and tile timing. `node tests/venue-warmup.mjs` checks program variants and recovery. The baseline title showed 100% or dismissed its cover one tick too soon at both sizes (7,091 ms at 390, 2,839 ms at 1280). The revised build had zero early ticks and zero uncovered ticks at both sizes. Full-size walking shadows and interior reflections still draw after the driving GPU resources retire.

The 375 and 1440 JPEG strips show consecutive presented frames on the staged Low path. Read left to right. The cyan divider separates the step out from the return. Each direction uses the same saved approach on the two builds. The original street test also walks to the venue between shots. The parked camera continues to move, so these are equivalent paths, not pixel-identical poses. The revised game had 188/188 clear frames, 24 out and 23 back at each venue and width. These strips establish continuity only. The CSV uses a separate moving drive and real-time sampling without pixel readback.

## Build selection

The original is `6a603f29`. Each revised row uses the last frozen build tested for that path. The main game and desktop post effects were recorded before the high-DPR changes. The 393 px venue records include the smaller, shared GPU targets, and the paired venue loops are repeated after explicit cleanup on Drive. No change to antialiasing, preset resolution or shadow size. The two driving loops run in sequence. The second peak includes anything left by the first visit. Use the same order on repeat runs. Timing samples, diagnostic views and the frame strips are independent.

The `phone` regression's 393 px switch peak stayed at 270 MiB in both builds. The venue loop is a separate and more demanding test. The progress log includes a table for both directions, both venues and every tested profile, including increases. `node tests/venue-targets.mjs` compares rendered pixels with and without target sharing and checks that the renderer gets back to the initial texture count after each teardown.

The 81 comparisons finished at 10:18 PT on Dec 16. Each sample ran for at least 60 wall-clock seconds. The CSV names each HTML file by SHA-256. The original uses game `154149eca415ad`, patio `17a13d46c618df` and taproom `d62b96a3d7021d`. The revised drive scenes use `7b6d68bbad41a9`, all 18 return loops use `d259d6b6251338`, and the two venues use `34851d96d64cd2` / `6aa48bd971e7f8` or, for HD and Ultra on the DPR 3 phone, `7cd0a70d5778d1` / `73cfba1358c268`. The timing comparisons isolate PR #45. The combined build has separate functional checks.

The freeway stayed above 169 mph with at least 86 traffic cars. Heat 5 kept five units. Anaheim had 32 traffic cars. Night crowd targets were 60 on the patio and 28 in the taproom. The timing profiles use 375×812, 393×852 and 1440×810. The independent 375 px parking strips use the existing test's 780 px height. Some 60-second tests captured just three display intervals. Read the sample sizes alongside the percentiles. Faster simulated progress changes the sampled road segment, traffic and culling.
