# Chad, portrait 54

![Rooftop portrait with and without sunglasses](pair.jpg)

[Without glasses](Chad.jpg) · [With glasses](Chad-frames.jpg) · [Six-second turn](Chad.mp4) · [Download the PNGs, video, viewer and GLB](Chad-3D.zip)

## A little more fullness

![Portrait 53 on the left and 54 on the right](lips.jpg)

The new sculpt adds volume at the centre of both lips and tapers towards the corners. The lower lip has slightly more depth than the upper one. I kept the shape of the smile, the angular jaw, the beard and the lip colour. The four original textures and the expression controls are unchanged.

[Studio close-up](studio-detail.jpg) · [Four angles](comparison.jpg) · [Vertex measurements](mouth.json)

I compared the head against ef8c27ebe, shown on the left in each comparison. A first pass moved the corner vertices by up to 0.011 mm. I narrowed the affected area and repeated the comparison. The corners and chin now stay fixed at rest, smiling and laughing. All four detail levels keep the same mesh connectivity and texture coordinates. At rest the Ultra skin moves as follows. Each number is a maximum along that axis.

| Region | Forward | Vertical |
| --- | ---: | ---: |
| Upper lip | 0.60 mm | 1.08 mm up |
| Lower lip | 0.76 mm | 1.35 mm down |

Comparing all RGB channels in the original 1200 by 1800 PNGs, the changed pixels fit inside a 174 by 135 pixel rectangle at the mouth in each portrait. Both comparisons found 14,432 changed pixels. The smaller JPEG previews use lossy compression.

The subtle difference is easiest to see in the [studio close-up](studio-detail.jpg). The profile retains a visible break between the lower lip and the chin. His side part, stubble, shoulders and suit still read as the same stylized adult. In the rooftop shot, the print texture softens the edges of the mouth. The grouped curls, brow symmetry, rendered stubble, stiff collar and small seam marks near the shirt opening remain visible differences from the drawings. This revision leaves the gait, jacket and body unchanged.

## Review files

[Mesh, face, skin and cost](geometry.txt) · [Motion, outfits and fallback](poses.txt) · [Viewer and film](review.txt) · [Build](build.txt) · [Phone view](phone.png) · [Ultra and Retro](tiers.jpg) · [Film samples](contact.jpg)

Extract the ZIP and open Chad.html in a WebGL 2 browser. Drag to rotate and use Glasses in Ultra. The viewer and game provide motion. The GLB contains four neutral rigged scenes. The PNGs use the rooftop background, shadow and ink treatment. The turn uses the same model in sunset studio light without the ink effect.

From top-speed-ultra with the project dependencies, Chromium and FFmpeg available, reproduce the exports with these commands.

```sh
node tools/chad/face-test.mjs
node tools/chad/export.mjs --body
node tools/chad/portrait.mjs face54/final
node tools/chad/portrait.mjs face54/c1 --cover
node tools/chad/turntable-check.mjs --face tests/out/chad/face54/viewer
node tools/chad/close-up.mjs face54/movie
```
