# Anaheim Free Drive · 12 December 2026 PT

[View the matched captures](contact-sheet.jpg). The first pair fixes the camera 46 m before the end of I-5 northbound ramp 124. With a 10 m/s cruise for three seconds the original game parked on the ramp. The new game entered Anaheim Way at (−6463.47, −9108.44). The next two pairs compare the initial streetscape with the planted, lit streets at that same position. All widths are CSS pixels.

## Reproduce

Run from the game directory. The build empties `dist/`, so keep a separate copy for each revision.

```sh
node tools/anaheim/drive.mjs
node tests/anaheim-graph.mjs
npm run build
mkdir -p tests/out/anaheim
cp -r dist tests/out/anaheim/canopy
node tests/anaheim.mjs tests/out/anaheim/canopy/top-speed-ultra.html canopy
```

The browser test uses headless Chromium with `--use-angle=swiftshader`. Run it against the frozen original HTML with the tag `before` for the ramp comparison. The raw evidence is under `tests/out/finish/anaheim/`.

## Measurements

The graph test visits each of 17 ramp transfers and three starts. Each pose streams 25 tiles. These maxima cover static geometry only. The phone GPU test separately accounts for textures, moving vehicles and render targets.

| Slice | Geometry bytes | Triangles | Signal approaches |
| --- | ---: | ---: | ---: |
| Streets | 1,048,464 | 9,708 | 0 |
| Signals | 1,076,976 | 9,972 | 259 |
| Traffic | 1,092,096 | 10,112 | 448 |
| Buildings and palms | 4,302,804 | 38,764 | 448 |
| Planted verges and lamp pools | 6,606,498 | 59,518 | 448 |
| Rounded crowns | 6,555,216 | 59,056 | 448 |

The build and both test scripts passed. All three starts reached all ten named corridors in the directed graph. The first Harbor traffic run registered zero red-light stops because driveway connectors split the approaches. After adjacent links were joined, the 90-second run recorded 11 turns, five red-light stops, five restarts and ten parked cars. The mapped length remained 148.77 km.

The browser entered Anaheim Way from ramp 124 and returned to I-5 North via ramp 472 without page or shader errors. In the 375 px Retro Low menu check, each Anaheim start measured at least 157 × 89 px. The original HUD clipped the long Harbor Boulevard road label.

## Limits

The district is flat. Freeway transitions move the car between road layers. The two CA-22 exits transfer to the mapped continuation of The City Drive because the extract ends north of the freeway. Lane counts and signal cycles are estimates. Buildings are generic. Road and building geometry comes from OpenStreetMap contributors via Overture Maps under ODbL.

The integrated phone check confirmed the [abbreviated street sign](../street.webp) fits, with the full name retained as its accessible label.
