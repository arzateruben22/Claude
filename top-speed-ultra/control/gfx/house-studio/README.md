# Orangewood Studio on South Dupont Drive

Ultra graphics sold separately. Included with the Founder Edition. These are internal test captures.

21 December 2026 PT · Chromium with SwiftShader · 375 × 780 and 1440 × 810 at DPR 1 · JPEG quality 80.

Compare each `before` frame from frozen build `e07d412a` with panel 01 of the corresponding `after` sheet from `f1324094`. The camera looks right from the hood on link 632 northbound. Panels 02–04 show the new garage, the print editor and the Hubcap Clock mounted on the studio wall. Raw captures land in `tests/out/studio-next/`.

| Drive view | Traffic | Draw calls | Triangles | Textures |
| --- | ---: | ---: | ---: | ---: |
| Retro · day · 375 | 0 → 0 | 63 → 63 | 137005 → 138647 | 37 → 35 |
| Retro · day · 1440 | 0 → 0 | 59 → 59 | 131230 → 132872 | 37 → 35 |
| Ultra · night · 375 | 0 → 0 | 140 → 140 | 459080 → 462360 | 100 → 100 |
| Ultra · night · 1440 | 0 → 0 | 132 → 132 | 430154 → 433434 | 100 → 100 |

Both builds requested Moderate traffic. No cars had spawned at these early poses. The parking runs separately check for live traffic. Texture counts measure objects, not bytes.

Walking samples show draw calls / triangles / textures. The editor includes the print list. The wall includes the first placed print and its new level.

| Preset and width | Garage | Editor | Studio wall |
| --- | ---: | ---: | ---: |
| Retro 375 | 62 / 80410 / 79 | 41 / 45873 / 79 | 42 / 45875 / 80 |
| Retro 1440 | 71 / 97130 / 79 | 41 / 50239 / 79 | 42 / 50241 / 80 |
| Ultra 375 | 209 / 637815 / 129 | 109 / 124031 / 129 | 111 / 124035 / 130 |
| Ultra 1440 | 231 / 689449 / 129 | 109 / 135003 / 129 | 111 / 135007 / 130 |

The final Retro trip at 375 had 189 observed ticks (27 out, 30 back). Ultra at 1440 had 125 observed ticks (27 out, 26 back). Both returned to the same car pose with zero pauses, fades, loading screens, restarts, relocations or taproom stamps. Both sizes passed the 44 px target and text bounds checks in the garage and studio.

The test positions the car once, sets the journey guard, routes to the house and drives to the Park prompt. It uses Get out, the walk controller, stairs, a locked print and an owned print, then the terrace and Drive. Walking uses accelerated simulation between rendered views. These checks establish continuity and placement. They do not measure phone frame pacing.

Run from the game directory with the two frozen `npm run build` outputs.

```sh
node tests/house-journey.mjs path/to/before.html --before
HOUSE_OUT=tests/out/studio-next node tests/house-journey.mjs path/to/after.html
```
