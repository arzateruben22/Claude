# Getting out and back in on Anaheim streets

The parked view stays opaque until the walking renderer draws. The cockpit moves aside, then moves back on return. Reduced motion uses an immediate handoff. The screen reader still announces the venue. A normal return reuses the drawing buffer and preserves the chosen camera. This is a moving boundary between two views. It still holds the last parked frame during construction. Automatic freeway trips retain their existing fades.

Rebuild the single-file game separately at 075dfd95 and here. Run `node tests/anaheim-park.mjs path/to/top-speed-ultra.html` with and without `--wide` against each frozen file. Low, daytime, touch, Free Drive, actual Park and Drive controls. The test watches CSS animations, the blackout layer and canvas resizes. It compares the presented pixels with the parked frame, checks the position and verifies non-cockpit view selection.

All four original visits resumed at the parked pose, but each had one blackout, one opacity fade, a visible caption and two buffer dimension writes. Both baseline runs failed the new blackout assertion. With the change all four counts were zero on every visit. The two opaque crossings were present every time, and hood, chase, free and cinematic all resumed with the selected view. The loading frame matched the parked pixels exactly. Mean absolute RGB error on the last return frame against that visit's parked view was 0.0247 and 0.0285 out of 255 at 375, 0.0227 and 0.0306 at 1440 (taproom then sports bar). Both poses stayed within 0.02 of the parked coordinates and heading. JPEG pairs show the same parking approach and camera. Live taps can shift the stop by about half a metre between builds.

1a stays at 5/8. The parked frame can still be held for the entire venue startup, and the two cameras still draw different scenes.

## Moving Free Drive

Chromium SwiftShader software estimates, DPR 1. Use the round's `tests/anaheim-moving.mjs` harness on both builds. All 72 frames matched, 32 traffic cars, Harbor and both venue approaches. Calls and triangles include reflections and are means over six frames per cell. Peak GPU allocation is in MiB. All values held before and after.

| Preset | 375 calls | Triangles | Peak | 1440 calls | Triangles | Peak |
|---|---:|---:|---:|---:|---:|---:|
| Low day | 125.7 | 319,770 | 63.28 | 142.7 | 330,512 | 83.32 |
| Low night | 129.0 | 320,132 | 63.28 | 145.7 | 330,826 | 83.32 |
| High day | 159.8 | 474,570 | 166.82 | 176.0 | 489,590 | 231.96 |
| High night | 162.2 | 473,129 | 166.99 | 177.8 | 486,076 | 232.05 |
| Ultra day | 268.0 | 806,308 | 177.35 | 298.7 | 841,792 | 272.07 |
| Ultra night | 270.3 | 804,983 | 177.55 | 300.3 | 838,677 | 272.17 |
