# Freeway crossings and ramp heights · December 12, 2026 PT

Each pair shows the old view **on the left** and the fix **on the right**. The survey uses
headless Chromium with SwiftShader, a phone viewport of 844 × 390 at DPR 1, Standard Low,
clear daylight, 60° vertical field of view and no moving traffic. The cameras follow the same
map station and heading, including the corrected road height. The overhead and side views
are inspection cameras. These are scaled copies of the game canvas without menus or HUD.

## I-405 North at 18.834 km and I-5 North at 58.596 km

The wall across the lower ramp disappears. The crossing stays open where the barrier back
would meet pavement. Either side of the crossing, the back now reaches farther down to the
terrain. The two views cost the same 280 and 250 draws respectively on both builds.

![Lower ramp at I-405 North before and after](405-edge.jpg)
![View from below I-5 North before and after](5-crossing.jpg)

## CA-241 toll lanes

The map sampled the hillside above the road. Ramp 743 used to gain more than a metre of
height per metre of road. The first view is 111 m down that ramp. The next two look along the
adjacent carriageways. Tall hillside cuts remain beside the road.

![Ramp 743 from behind before and after](241-ramp.jpg)
![Southbound, path 17 at 3,300 m](241-south.jpg)
![Northbound, path 16 at 34,485 m](241-north.jpg)

Ramp 638 follows the height of its opposite lane through the bend. The transitions return
to the mapped height away from the bend.

![View from path 765 at 2,950 m toward ramp 638](241-638.jpg)

| Ramp | Reference path | Largest height difference, m | Steepest 10 m grade |
| --- | --- | ---: | ---: |
| 743 | 17 | 86.13 → 0.034 | 106.61% → 6.14% |
| 188 | 16 | 44.31 → 0.043 | 53.04% → 5.67% |
| 638, 600–1,550 m | 765 | 23.66 → 2.30 | 7.68% → 7.88% |

The measurement projects each sample to the adjacent road and compares both heights at
that point. These numbers describe the vertical separation between lanes. They do not measure
distance above terrain. The boot test checks the separation and grade on the baked map.

## CA-91 West at the eastern map boundary

The start wall now reaches the ground and covers the exposed pier caps. The box still
uses the same material. Both frames used 237 draws and 226,957 triangles.

![CA-91 West looking into the map from behind the start](91-west.jpg)

## Repeat the comparison

Freeze a build in a separate directory after each `npm run build`. The next build empties
`dist/`. Run the commands from the game directory. Substitute the paths of the two saved builds.

```sh
d=control/gfx/freeway-polish-2026-12-12
p=tests/out/polish
node "$d/compare.mjs" "$p/base/top-speed-ultra.html" "$p/drive/top-speed-ultra.html" low
node "$d/compare.mjs" "$p/base/top-speed-ultra.html" "$p/drive/top-speed-ultra.html" high
```

The script writes PNGs under `tests/out/polish/`. The seven review pairs here isolate the
wall change (`3f7c801`), ramp profiles (`64ba7fd`) and bridge support (`6667775`) against
`7c442a3`. The High run compares the two mainline views, alternating draw order between
the builds after two warm-up draws per view. Reading one pixel waits for the GPU to finish.
The printed arrays give eight times in milliseconds per build, before then after. They
measure a held view with no physics or streaming. A real iPhone driving run is still needed
to judge frame pacing on hardware.

## Barrier survey

[Starting scan](backs-before.json) and [final scan](backs-final.json) use the December 7
[terrain scan](../freeway-clean-edges-2026-12-07/scripts/backs.mjs) with all 9,144 chunks.
The script groups feet up to 12 m apart into a run, so lengths include short gaps.
The scripts used for these captures held the animation loop during the scan.

| Frozen build | Exposed samples / all feet | Runs | Length | On mainlines | Road triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Base | 1,675 / 1,112,952 | 473 | 3,676 m | 1,718 m | 26,206,720 |
| Crossing walls only | 1,474 / 1,112,952 | 455 | 3,116 m | 1,282 m | 26,206,720 |
| Final | 1,286 / 1,113,841 | 446 | 2,746 m | 1,274 m | 26,197,366 |

On 743 and 188, 320 and 42 m respectively fell to zero. Ramp 221 went from 22 to 26 m.
The view through the crossing is now clear. Filling straight across that opening would close it again.

## Menu pictures at run start

Run `node control/gfx/freeway-polish-2026-12-12/showroom.mjs tests/out/polish/menu/top-speed-ultra.html`
from the game directory. This test starts a drive with a car picture in progress and at least one more
in the queue. It checks that starting drops the queue, the active stage is released exactly once and
the menu can render and cache the missing picture when asked again. The number already queued varies with
the time it takes to open the menu.
