# Ultra in a moving car

The normal pass uses the shadow map already drawn for the driver's view. Ambient occlusion and its denoiser store one half-float per pixel where supported. The occlusion blend now runs during the HDR copy, and grading runs in the output shader before saturation and tone mapping. Ultra retains native resolution, 4× scene MSAA, 4096² desktop shadows, the 2400 m draw setting, bloom, moving grain and reflections.

## How to repeat

Freeze each single-file game separately with `npm run build` and copy `dist/` aside. With `B` and `A` pointing at the before and after copies of `top-speed-ultra.html`, run the following from this folder's project root.

```sh
node tests/anaheim-moving.mjs "$B" wide-base --wide
node tests/anaheim-moving.mjs "$A" wide-updated wide-base --wide
node tests/anaheim-moving.mjs "$B" mobile-base
node tests/anaheim-moving.mjs "$A" mobile-updated mobile-base
node --experimental-strip-types tests/ultra-post.mjs
```

The desktop run drives Harbor Boulevard with moderate traffic, seed 7, adaptive quality off and a deterministic 100 ms simulation step. Each width includes a warm-up per lighting setup, then three day and four night frames. The test checks camera and traffic motion and matches the inputs between builds. Timing ends at a WebGL pixel read. Browser process CPU time includes SwiftShader worker time, which can exceed elapsed time on multiple cores. The machine shared four cores with other tests. These are short software estimates. They cannot establish sustained frame rate, battery life or thermal limits on real hardware.

## Native resolution, day and night

All six comparisons passed. Each frame dropped 27 draws and 143,955 triangles. The largest average channel error between corresponding JPEGs was 0.123 on a 0–255 scale. The first 1440 day capture was repeated on the frozen base with the explicit steering seed after detecting menu steering in the first phone sample. The original baseline, separate repeat and unchanged remaining samples are retained in the local logs.

| Ultra view | Draws | Triangles | Peak MiB | Process CPU s/frame | Elapsed s/frame | CPU saved |
|---|---:|---:|---:|---:|---:|---:|
| ultra 1440 day | 379.0 → 352.0 | 1049465 → 905510 | 401.20 → 387.85 | 19.54 → 18.15 | 27.26 → 21.89 | 7.1% |
| ultra 1440 night | 371.8 → 344.8 | 1020428 → 876473 | 401.23 → 387.88 | 21.88 → 22.19 | 37.16 → 24.92 | -1.4% |
| ultra 1440 both | 374.9 → 347.9 | 1032872 → 888917 | 401.23 → 387.88 | 20.87 → 20.46 | 32.92 → 23.62 | 2.0% |
| ultra 1920 day | 366.7 → 339.7 | 1015082 → 871127 | 525.24 → 501.51 | 28.96 → 27.46 | 34.95 → 25.65 | 5.2% |
| ultra 1920 night | 375.3 → 348.3 | 1030585 → 886630 | 525.24 → 501.51 | 32.16 → 34.75 | 45.95 → 29.20 | -8.1% |
| ultra 1920 both | 371.6 → 344.6 | 1023941 → 879986 | 525.24 → 501.51 | 30.79 → 31.63 | 41.24 → 27.68 | -2.7% |
| ultra 2560 day | 369.3 → 342.3 | 1031979 → 888024 | 745.53 → 703.34 | 51.82 → 48.45 | 63.75 → 34.40 | 6.5% |
| ultra 2560 night | 375.5 → 348.5 | 1031921 → 887966 | 745.69 → 703.50 | 58.09 → 56.95 | 51.72 → 46.14 | 2.0% |
| ultra 2560 both | 372.9 → 345.9 | 1031946 → 887991 | 745.69 → 703.50 | 55.41 → 53.31 | 56.88 → 41.11 | 3.8% |

The extra time on the CPU at 1920 night (+8.1%) brought the 1920 average up 2.7%. At 1440 night it rose 1.4%. Wall time fell in all six short runs. Competing browser jobs changed between runs, so the magnitude of the speedup and sustained frame rate remain unverified.

| Harbor Boulevard | Before | After |
|---|---|---|
| 1440 day | [View](1440-day-before.jpg) | [View](1440-day-after.jpg) |
| 1920 night | [View](1920-night-before.jpg) | [View](1920-night-after.jpg) |
| 2560 day | [View](2560-day-before.jpg) | [View](2560-day-after.jpg) |
| 2560 night | [View](2560-night-before.jpg) | [View](2560-night-after.jpg) |

## Phone and desktop cross-check

The separate 375 and 1440 Free Drive run matched all 72 traffic frames on the two approaches and Harbor. High draw calls stayed flat on every sample including reflections. Peak 375 allocation fell by 3,654,000 bytes. The two GPU budget checks passed on both the baseline and the combined round build at 393 × 852, DPR 3. Peak across two switches fell from 284.8 to 270 MB, ending at the same 95.4 MB. This combined estimate includes #38’s filter scratch reuse. It covers driving only.

### Driving

Mean draws and triangles per frame, then peak estimated WebGL MiB. A single value means unchanged at the precision shown. Arrows run from base to candidate.

| View | 375 calls | Tris | MiB | 1440 calls | Tris | MiB |
|---|---:|---:|---:|---:|---:|---:|
| Low day | 124.7 | 319,414 | 63.28 | 141.7 | 330,397 | 83.32 |
| Low night | 128.0 | 319,776 | 63.28 | 144.7 | 330,711 | 83.32 |
| High day | 157.7 | 457,896 | 166.82 | 174.7 | 475,943 | 231.86 |
| High night | 161.0 | 459,042 | 166.99 | 176.0 | 470,703 | 231.86 |
| Ultra day | 265.5 → 237.2 | 802,906 → 657,414 | 177.35 → 173.87 | 296.7 → 268.3 | 840,601 → 695,108 | 271.98 → 258.63 |
| Ultra night | 268.8 → 240.5 | 804,167 → 658,675 | 177.55 → 174.07 | 297.8 → 269.5 | 835,759 → 690,267 | 271.98 → 258.63 |
