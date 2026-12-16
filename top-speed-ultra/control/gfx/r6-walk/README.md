# From the seat to the lot and back

In local Anaheim Free Drive, the driver looks through the door, leans out and steps down. The driving camera stays active as the walking venue starts. Both cameras share the eye angle, height and field of view at the step. On the way back, the driving view renders before the walking canvas leaves the screen. The last 200 m of the approach start evaluating the offline venue code.

## Every presented frame

Read each JPEG left to right, top to bottom. The blue line separates exit and return. Empty cells at the end of a row are padding. The original hold repeats the parked image. All four original exits used an extra surface and both before runs failed the new check. The eight new sequences had **zero held, repeated, blank or covered frames** over 264 sampled browser ticks.

| Low, moving approach with traffic | Original held / repeated on exit | New exit / return frames | Proof |
|---|---:|---:|---|
| Diamond Boulevard 375 | 28 / 27 | 46 / 23 | [Before](lot57-375-before.jpg) · [After](lot57-375-after.jpg) |
| Diamond Boulevard 1440 | 28 / 27 | 46 / 23 | [Before](lot57-1440-before.jpg) · [After](lot57-1440-after.jpg) |
| Vega & Vinnie’s 375 | 22 / 21 | 40 / 23 | [Before](stoppage-375-before.jpg) · [After](stoppage-375-after.jpg) |
| Vega & Vinnie’s 1440 | 22 / 21 | 40 / 23 | [Before](stoppage-1440-before.jpg) · [After](stoppage-1440-after.jpg) |

Run `node tests/anaheim-park.mjs <frozen-html>` and repeat with `--wide`. The new check replaces the old requirement for a retained image and sliding overlay. It keeps the real Park, Get out and Drive controls, backing-buffer resize, car pose, other camera choices and context checks. It observes requests for animation frames from both loops and reads the visible canvas in its presenting callback. Zero-frame differences and ticks with no new render fail the test. The four rig tests in `node tests/cabin-step.mjs` include a 900-frame cold start and reduced motion. `node tests/transitions.mjs` passed on each build.

The strips show distinct renders. A synchronous scene build can still delay the next browser tick. In particular the lot paint and shadow change at the step between renderers. The separate shared-world change aligns parking locations. Automatic freeway trips still use their old fades. These are Playwright headless Chromium SwiftShader captures and estimates, with no physical iPhone measurement.

## Moving cost

`node tests/anaheim-moving.mjs` covered both approaches and Harbor with live traffic. 72/72 frames matched, with no change to High calls including probes or the 375 peak. The first Low Harbor pair was replayed on each freeze with explicit steering after the original poses differed by 8 mm. The tables cover the camera change before the follow-up scratch buffer saving. The phone check below includes that saving. Both reflection frustum checks in `tests/anaheim-probe.mjs` passed on each version.

### Driving

Mean draws and triangles per frame, then peak estimated WebGL MiB. A single value means unchanged at the precision shown. Arrows run from base to candidate.

| View | 375 calls | Tris | MiB | 1440 calls | Tris | MiB |
|---|---:|---:|---:|---:|---:|---:|
| Low day | 124.8 | 319,438 | 63.28 | 141.7 | 330,397 | 83.32 |
| Low night | 128.0 | 319,776 | 63.28 | 144.7 | 330,711 | 83.32 |
| High day | 157.7 | 457,896 | 166.82 | 174.7 | 475,943 | 231.86 |
| High night | 161.0 | 459,042 | 166.99 | 176.0 | 470,703 | 231.86 |
| Ultra day | 265.5 | 802,906 | 177.35 | 296.7 | 840,601 | 271.98 |
| Ultra night | 268.8 | 804,167 | 177.55 | 297.8 | 835,759 | 271.98 |

The 393 × 852 DPR 3 GPU budget checks passed 2/2 each time. Initial peak 284.8 MB rose to 291.7 MB on the first walk build. Sharing the temporary reflection filtering buffer brought the two switch peaks to 278.3 and 278.8 MB with 95.4 MB after the final return to Low, the same ending allocation as the baseline. Run `npm test -- --only=phone "--check=GPU memory budget" --phone-seed` with GAME_HTML pointing at each freeze.

The venues group passed 15/15 before and after. A separate combined walk and roster replay passed at both widths, 270 ticks with zero held, covered or repeated frames.

### Reducing peak memory during the step

The final strips above use the combined round build `f108b7b88a04`. The walking page now schedules its first draw at the door pose. It releases the driving buffers before that draw. The sports bar waits until then to bake its first reflection. The updated four rig tests passed, checking release before the first walking frame and only once per trip.

With #39, `node tests/embedded-venue-moving.mjs` measured the step itself at 375 × 812, DPR 1 with High driving and HD walking. Diamond Boulevard dropped from 411.3 to 292.0 MiB, the bar from 448.6 to 295.3 MiB. The returns from Ultra walking to High driving peaked at 296.1 and 276.8 MiB. Both returned with their sky and traffic, zero GL errors and no context loss. Across 24 matched moving frames the walking peaks were 292.7 and 274.8 MiB. The margin is small and does not include driver overhead. These checks do not cover all quality switch transients.
