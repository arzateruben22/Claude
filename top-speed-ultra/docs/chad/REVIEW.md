# Chad with the designer frames

The rooftop drawings in the separate portrait download are concept art. All the pictures in this folder are direct renders of the character. Open [the full-body comparison](review/rooftop/Before-and-after.png), [the glasses portrait](review/rooftop/designer.png), [his eyes](review/rooftop/no-frames.png) or [the two-angle movement study](review/rooftop/Chad-walk-jog.mp4).

## Reuse

The supplied master is parametric TypeScript plus the deterministic Python texture baker. It uses millimetres in the sculpt and metres in the game. No Blender file is required. Run these commands from top-speed-ultra on the branch with its normal dependencies installed. The atlas baker also needs Python, Pillow and NumPy. ImageMagick provides the compatibility encodings.

```sh
python3 tools/chad/bake.py && node tools/chad/export.mjs --body
node tools/chad/build.mjs
```

The first command rebuilds tests/out/chad/chad.glb from the master. Its four named scenes have the same 26-joint skeleton and their own levels. The studio page in tests/out/chad/site/index.html embeds the textures and controls. On Ultra, tap Glasses to remove or restore the frames. Drag the image to rotate. The rig and neutral geometry are in the GLB. Motion, eye controls and the expression system run in the TypeScript driver.

For a game preview, serve the production dist directory including od-chad/ from the same web origin. Set window.__realChad to 'ultra' or 'retro' before loading the page. Select Chad after the optional loader is ready. A model already on screen will keep its original appearance until selected again. The default and custom outfits continue using the original until approved. The HTML studio is portable. Opening the game itself over file URLs cannot safely supply these external textures to WebGL, so the source now takes the fallback path there.

## Mesh costs

| Model | Triangles | Triangle limit | Primitives | Primitive limit |
| --- | ---: | ---: | ---: | ---: |
| Original near | 39,430 | | 1 | Existing 1 |
| Ultra | 44,924 | 45,000 | 4 | 4 |
| Retro | 14,806 | 15,000 | 2 | 2 |
| Mid | 10,988 | 12,000 | 2 | |
| Far | 2,472 | 2,500 | 1 | 1 |

The extra Ultra passes separate the textured face, tailored suit, reflective rims and tinted lenses. The last two can be toggled together. Retro folds the eyewear into the portrait. The existing one-call check stays unchanged. See [original limits and baseline](BASELINE.md) for the conflict. All scenes and fallback images in the review GLB occupy 4,780,640 bytes. The four runtime WebPs total 1,229,182 bytes. Estimated RGBA plus mips are 13,981,016 bytes in Ultra and 3,495,256 in Retro. Actual phone CPU/GPU costs, compressed transfer and total working memory remain unverified.

## Results and limits

- The unmodified geometry assertions now pass across the four levels. The test catches 14 deliberate faults. The tallest neutral point measures 1,879.31 mm. The 448 mm shoulder joint spacing and 188 mm hand reach are common to the close models.
- The body test covers the mesh at rest. The separate bend check sampled 317 skinned poses in the Ultra suit over 1,088 ticks. None of the 1,220 sampled hand vertices per pose were inside the coat or trousers. Worst projected skin clearance was 1.94 mm inside the garment. Four planted failures were caught. The lowest shoe point reached 9.90 mm below floor at a seat transition. Rise showed 14.43 mm of low heel/toe midpoint travel, which may include slip.
- The projected silhouette mismatch spanned 0.737–1.159% by area over twelve views. A deliberately widened Retro model failed. This does not measure the maximum distance at any individual edge.
- The static cost test passed and caught four deliberate defects. Eight moods, twelve speech shapes plus rest, blink, gaze, lip closure and disposal passed in the face control test. The far face is static.
- The fallback test passed thirteen CPU cases with simulated decode and time. Its earlier twelve-case run caught eight deliberate failures. A timeout previously held four decoded images. Failed preflight now retains zero. The additional case verifies that the unsupported game file origin requests no external texture.
- The nine-second study shows the rig at 60 simulation steps per second, captured at 20 fps. It predates the hidden seam closure and final neck weighting. It does not include the requested car exit, buttoning or a venue. The original and replacement faces are compared in [the equal-distance head study](review/rooftop/Head-comparison.png). The paired artwork is the style reference. The model still needs softer hair shading, a more natural gaze, looser fingers and a better transition from neck to shoulders.

Remaining work includes the wardrobe, cockpit and door continuity, cloth and hair dynamics, actor-specific habits, every appearance and lighting combination, fully reviewed 30-second film, all-device measurements and the full unchanged regression suite. Keep the replacement opt-in.
