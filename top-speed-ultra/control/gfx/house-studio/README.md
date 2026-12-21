# Orangewood Studio on South Dupont Drive

21 December 2026 PT · Chromium with SwiftShader · 375 × 780 and 1440 × 810 at DPR 1 · JPEG quality 80.

Compare each `before` frame from frozen build `e07d412a` with panel 01 of the corresponding `after` sheet. The camera looks right from the hood on link 632 northbound. Panels 02–04 show the new garage, the print editor and the Hubcap Clock mounted on the studio wall. Raw captures land in `tests/out/house-studio/`.

| Drive view | Traffic | Draw calls | Triangles | Textures |
| --- | ---: | ---: | ---: | ---: |
| Retro · day · 375 | 0 → 0 | 63 → 63 | 137005 → 138651 | 37 → 37 |
| Retro · day · 1440 | 0 → 0 | 59 → 59 | 131230 → 132876 | 37 → 37 |
| Ultra · night · 375 | 0 → 0 | 140 → 140 | 459080 → 462368 | 100 → 100 |
| Ultra · night · 1440 | 0 → 20 | 132 → 165 | 430154 → 550866 | 100 → 100 |

Both builds requested Moderate traffic. These are individual frame counts. Traffic spawned at different times, so comparisons with different vehicle counts cannot isolate the house cost. Texture counts do not measure GPU bytes.

The final Retro trip at 375 had 189 observed ticks (26 out, 31 back). Ultra at 1440 had 143 observed ticks (24 out, 25 back). Both returned to the same car pose with zero pauses, fades, loading screens, restarts, relocations or taproom stamps. Both sizes passed the 44 px target and text bounds checks in the garage and studio.

The test positions the car once, sets the journey guard, routes to the house and drives to the Park prompt. It uses Get out, the walk controller, stairs, a locked print and an owned print, then the terrace and Drive. Walking uses accelerated simulation between rendered views. These checks establish continuity and placement. They do not measure phone frame pacing.

Run from the game directory with the two frozen `npm run build` outputs.

```sh
node tests/house-journey.mjs path/to/before.html --before
node tests/house-journey.mjs path/to/after.html --quality=ultra
node tests/house-journey.mjs path/to/after.html --quality=low
```
