# From the seat to the lot and back

In local Anaheim Free Drive, the driver looks through the door, leans out and steps down. The driving camera stays active as the walking venue starts. Both cameras share the eye angle, height and field of view at the step. On the way back, the driving view renders before the walking canvas leaves the screen. The last 200 m of the approach start evaluating the offline venue code.

## Every presented frame

Read each JPEG left to right, top to bottom. The blue line separates exit and return. Empty cells at the end of a row are padding. The original hold repeats the parked image. All four original exits used an extra surface and both before runs failed the new check. The eight new sequences had **zero held, repeated, blank or covered frames** over 269 sampled browser ticks.

| Low, moving approach with traffic | Original held / repeated on exit | New exit / return frames | Proof |
|---|---:|---:|---|
| Diamond Boulevard 375 | 28 / 27 | 47 / 23 | [Before](lot57-375-before.jpg) · [After](lot57-375-after.jpg) |
| Diamond Boulevard 1440 | 28 / 27 | 47 / 23 | [Before](lot57-1440-before.jpg) · [After](lot57-1440-after.jpg) |
| Vega & Vinnie’s 375 | 22 / 21 | 42 / 23 | [Before](stoppage-375-before.jpg) · [After](stoppage-375-after.jpg) |
| Vega & Vinnie’s 1440 | 22 / 21 | 41 / 23 | [Before](stoppage-1440-before.jpg) · [After](stoppage-1440-after.jpg) |

Run `node tests/anaheim-park.mjs <frozen-html>` and repeat with `--wide`. The new check replaces the old requirement for a retained image and sliding overlay. It keeps the real Park, Get out and Drive controls, backing-buffer resize, car pose, other camera choices and context checks. It observes requests for animation frames from both loops and reads the visible canvas in its presenting callback. Zero-frame differences and ticks with no new render fail the test. The four rig tests in `node tests/cabin-step.mjs` include a 900-frame cold start and reduced motion. `node tests/transitions.mjs` passed on each build.

The strips show distinct renders. A synchronous scene build can still delay the next browser tick. In particular the lot paint and shadow change at the step between renderers. The separate shared-world change aligns parking locations. Automatic freeway trips still use their old fades. These are Playwright headless Chromium SwiftShader captures and estimates, with no physical iPhone measurement.
