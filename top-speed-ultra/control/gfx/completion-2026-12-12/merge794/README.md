# CA-73 North merge · December 12, 2026 PT

This is the final approach on ramp 794, downstream of its return crossing at stations 88 and 411. The old road rose so late that the freeway came through the ramp at 914 m. Begin the climb earlier, round the crest at 878 m and follow the projected freeway height from 912 m. The isolated builds compare `d5a68ca` with `21704a1`. Only ramp 794 changes in the baked heights, at 177 stations from 662 to 1014 m. The cut ends, lower loop and junction heights are unchanged.

| View | Before | After |
| --- | --- | --- |
| Looking ahead at 878 m | ![Abrupt climb hides the merge](before-approach.png) | ![The merge is visible beyond the crest](after-approach.png) |
| Looking across at 892 m | ![Ramp climbs sharply beside the freeway](before-profile.png) | ![Ramp and freeway meet on one grade](after-profile.png) |

| Measure | [Before](before.txt) | [After](after.txt) |
| --- | ---: | ---: |
| CA-73 surface intrusions in the ramp lane | 1 at 914 m, 12 cm high | 0 |
| Nearby chunks and triangles checked | 15 / 57,350 | 15 / 57,268 |
| Steepest 10 m grade, final approach | 14.37% | 6.21% |
| Maximum centreline height mismatch from station 912 | 47.70 cm | 0.97 cm |
| Speed at which crest acceleration reaches 1 g | 30.29 m/s | 68.87 m/s |
| End-to-end junction mismatch | 2.58 cm | 2.58 cm |

The new check in `b9b1dd5` failed against the old geometry. It passed against the new one. [Four more checks](profile.txt) run under Node confirmed the minimum 7.68 m separation at 332 return samples, level joins at 1,256 junctions, 139,092 profile samples within limits and baked heights within 0.5 mm of fresh. Both single-file builds completed with the existing Vite large-chunk warning.

[A reverse check](ground.txt) on the last three ramp chunks found no geometry over the CA-73 North lanes within the clearance limit, and no exposed retaining-wall feet. The earlier climb adds 60 m of elevated deck there, increasing the local triangle count from 6,704 to 7,178. The maximum lift above mapped ground falls from 16.29 to 15.82 m.

The frozen browser checks had no page errors, pending road chunks or terrain tiles. Rendered draw calls at the approach, profile and merge cameras went from 349, 373 and 366 to 346, 370 and 366. The corresponding triangle counts decreased by 306, 306 and 126. These are views of the entire visible scene. The local geometry count above includes the full length of each chunk. All frames, including the third view at 914 m, are under `tests/out/merge794/{before,after}-{approach,profile,merge}.png`.

## Reproduce

Save the two builds under `tests/out/merge794/before` and `after` before rebuilding. From the game root, these commands use headless Chromium and SwiftShader. The three cameras and time of day are fixed, in the standard style on Low with no traffic.

```sh
proof=control/gfx/completion-2026-12-12/merge794
out=tests/out/merge794
node "$proof/measure.mjs" "$out/before/top-speed-ultra.html" "$out" before
node "$proof/measure.mjs" "$out/after/top-speed-ultra.html" "$out" after
npm test -- --only=boot --check="CA-73 North ramp 794"
```
