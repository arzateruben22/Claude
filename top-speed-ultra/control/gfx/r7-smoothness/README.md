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
