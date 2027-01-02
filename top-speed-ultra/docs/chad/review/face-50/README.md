# Chad on the terrace

![Chad with and without sunglasses in the Ink view](Chad.jpg)

[Watch the six-second turn in sunset lighting](Chad.mp4) · [Open the small JPEG](Chad.jpg)

[Same light and camera](comparison.png) · [Sunset](rooftop.png) · [Sunglasses](rooftop-frames.png) · [Other angles](angles.jpg) · [Phone](phone.png)

In the comparison the previous mesh from 024c08cf7 is on the left. The revision is on the right. Both columns are identical crops from the neutral studio. The two sunset pictures use the latest face, a camera closer to the drawing's angle and a warm light behind his right ear. The offline viewer also offers an optional Ink treatment. Only the revised model, materials and card go into the game.

## What changed

I used the distance and tilt between the eyes to compare the features in the owner's latest illustration with the previous front render. I moved the forelock farther over his right eyebrow, widened the hair at both temples, adjusted the taper of the jaw, and extended the asymmetric smile. I also adjusted the brow arches, upper lids, grey-blue irises, sockets, sides of the nose, ears and beard density.

1. The first render established the new curves and exposed gaps at the temples. Some strands looked like rigid hooks. The initial sunset light put bright spots on the nose.
2. Added a continuous layer under the moving hair and adjusted the rim light. I turned the ears partly forward so the folds read from a portrait angle. The beard shadow was still too solid around the mouth.
3. Changed the distribution and direction of the individual stubble marks. Reallocated geometry under the crown for finer surface strands. The profile showed a long loose tip behind the ear.
4. Tucked the ends back around the ear, filled the middle of the fringe and changed the tilt slightly to line up the eyes. Captured both frames and bare eyes, including a neutral comparison. The face is still driven by the same speech and mood controls.

## Visual check

The hair part is on his left. He still reads as Chad, with a strong jaw, a small smile, a bent forelock and the original thick frames. The angled ends of the beard marks are most visible near the upper lip. The ear detail and cheek shading help from the side. The expression changes are easier to see with the frames off. The body, fabric weight, walk and posture have not been altered or rescored here.

The main differences from the drawing are the grouped hair highlights, a more regular hairline, the even outline of the eyes, the smaller marks on the chin and the softer transitions along the nose. The illustrated version has more varied line weight. The viewer's Ink button uses contours and hatching from the rotating mesh. Sunset and Ink are review options only. Neither setting is baked onto the face. The gradient isolates the character, without rebuilding the rooftop scene.

## Reproduction

Run from top-speed-ultra with the existing dependencies. The baking tool writes four WebPs. The separate card command is in [SOURCES.md](../../SOURCES.md).

```sh
python3 tools/chad/bake.py
node tools/chad/portrait.mjs terrace
node tools/chad/build.mjs --face --out=tests/out/chad/face-viewer
node tools/chad/turntable-check.mjs --face
node tools/chad/face-test.mjs
node tests/chad-body.mjs
node tests/chad-looks.mjs
node tests/chad-skin.mjs
node tools/chad/export.mjs --body
node tests/chad-cost.mjs
node tests/chad-cost.mjs --self-test
node tests/chad-outfits.mjs --self-test
node tests/chad-fallback.mjs --self-test
npm run build
node --experimental-vm-modules tools/chad/package-check.mjs dist --self-test
```

The model checks are in [geometry.txt](geometry.txt). The touch captures use Chromium at 390 by 844 and 667 by 375. The GLB contains the neutral skinned mesh and four detail levels. Use the offline HTML for expressions and movements. These measurements do not establish performance on an iPhone or appearance in every venue.

The peak across 120 outfit poses was 44,964 triangles in Ultra and 14,862 in Retro. The largest difference in the twelve silhouette pairs was 1.203%. See the [outfit and fallback results](outfits.txt), [phone viewer checks](phone.txt), [type checks](types.txt) and [build excerpts](build.txt). The isolated game build passed, with the usual large chunk warning. The packed driver and all five artwork files were verified. The package test caught all six deliberately damaged copies in memory.
