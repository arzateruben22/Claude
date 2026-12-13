# Window seats and the patio high-top · 13 December 2026

The window shelf rises through Jas’s fingers at rest. The tall rigs hit the underside of the patio table as they slide onto a stool. These views use the cast skins and animator in the animation studio. The studio draws simple blocks at the venue dimensions so both sides of the contact are visible.

| Studio frame | Original at `e64bc86` | Revised |
| --- | --- | --- |
| Jas seated at the window, 118 | [Before](before-window-jas-cruz-118.png) | [After](after-window-jas-cruz-118.png) |
| Chad lowering his hands at the window, 105 | [Before](before-window-chad-105.png) | [After](after-window-chad-105.png) |
| Marcus stepping onto a patio stool, 79 | [Before](before-patio-marcus-bell-79.png) | [After](after-patio-marcus-bell-79.png) |
| Marcus seated on the patio, 118 | [Before](before-patio-marcus-bell-118.png) | [After](after-patio-marcus-bell-118.png) |

The elbow pulls back during the step. Once seated, each guest lowers their forearms according to height. The four patio stools moved 12 cm out. Lifting the oak slab, trim and drink positions by 5 cm leaves clearance for the tallest knees. Moving the stools 21 cm alone blocked paths to the high-top and table 3 at some grid offsets. The final layout retained the 80 cm square top and reached all 99 stand points and the service point at all 25 offsets, within 0.57 m. The stool count, meshes and materials are unchanged.

## Measurements

The before probe on the frozen rigs measured 20.00 mm of penetration into the window shelf and 37.50 mm into the 75 mm slab and trim on the patio. The revised maximum was 0.00 mm at both. The metric is the greatest depth of a sampled skin vertex inside the solid. The continuous angled window strip also covers the approach near the ends of the two shelf runs. The rig check samples a full sway period there. The other seats use the standard short sit and stand cycle.

These checks cover unoccupied furniture and the seven cast bodies at 30 and 60 Hz. They do not exercise neighbours, raised cups, serving or cheering gestures. Hands may hover slightly above the wood, especially while turning. The studio uses a fixed light and three cameras relative to the stool. The stool cushion is a rectangular proxy in these views. The separate contact test uses the round seat.

## Reproduction

Run from the game directory. Use the same Chromium build for both captures. Save the studio at `e64bc86` first, then rebuild at the revision with `after-studio` as the output path. From the revision, pass each saved directory to the script.

```sh
STUDIO_OUT="$PWD/tests/out/return/before-studio" node_modules/.bin/vite build --config control/gfx/onfoot-animation-2026-12-07/scripts/vite.studio.config.ts
STUDIO_OUT="$PWD/tests/out/return/after-studio" node_modules/.bin/vite build --config control/gfx/onfoot-animation-2026-12-07/scripts/vite.studio.config.ts
node control/gfx/return-2026-12-13/furniture/shots.mjs tests/out/return/before-studio before
node control/gfx/return-2026-12-13/furniture/shots.mjs tests/out/return/after-studio after
node tests/onfoot-furniture.mjs
python3 tools/anaheim/sportsbar_zones.py
```

The grid check uses Shapely 2. The capture script writes all 11 views per version to `tests/out/return/` using headless Chromium with SwiftShader.
