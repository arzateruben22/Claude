# Chad, portrait 55

![Matching side views. Portrait 54 at left and 55 at right.](profile.jpg)

[Turn video](Chad.mp4) · [Download the viewer, model and six PNGs](Chad-3D.zip) · [Eight angles](angles.jpg) · [Compare four angles](comparison.jpg)

## The profile

The phone screenshot showed a flat ear, a pointed nose and a ridge where the back of the head stopped above the neck. Both pictures above use the same neutral camera and light. The left side comes from d29e5e9ec. The revised head on the right was rendered twice with identical PNG bytes.

The new ear has a separate outer rim, fork, bowl, canal and lobe on a continuous surface. The bridge and wings of the nose turn into the cheek. The jaw turns up below the ear, with a hollow behind it for the neck muscle. The bright strips at the nape are gone. The waves now sample a separate part of the texture, clear of the scalp. This saves 384 triangles at the highest detail level.

The eyelids fit more closely to the eye, with less exposed white. Both lips retain their central volume. At rest they meet more closely. The mouth opens from this pose for speech. A trial with tighter spacing in the exported mesh failed three geometry checks. The final version preserves the space for the lining in the neutral mesh and closes it in the expression controls.

![Side, three-quarter, straight and sunglasses views under studio light](sculpt.jpg)

[Plain studio](studio.jpg) · [Ultra and Retro](tiers.jpg) · [Phone viewer](phone.png) · [Film samples](contact.jpg)

## Rooftop

![The revised model without and with the frames](pair.jpg)

[Without sunglasses](Chad.jpg) · [With sunglasses](Chad-frames.jpg)

The portraits use the same 3D character. The rooftop adds a different pose, ink shading, a painted environment and reflections. The four studio images use directional lights and shadows. The video is a six-second turn in sunset light. These lighting setups are specific to the review.

## Checks

| Detail | Previous triangles | Revised triangles | Limit | Base draws in GLB |
| --- | ---: | ---: | ---: | ---: |
| Ultra | 44,926 | 44,542 | 45,000 | 4 |
| Retro | 14,386 | 14,206 | 15,000 | 2 |
| Mid | 10,686 | 10,526 | 12,000 | 2 |
| Far | 2,496 | 2,496 | 2,500 | 1 |

The bind geometry, blink, gaze, eight expressions, twelve speech shapes plus rest, skin matching, GLB and static cost checks passed. All twelve silhouette pairs passed. The largest difference was 1.213 percent. The motion test sampled 704 skinned poses in the original suit. The outfit test passed 120 poses and the fallback suite passed thirteen cases. The touch viewer recorded no horizontal overflow at 390 by 844 or 667 by 375 in Chromium.

The isolated production build passed, including the game TypeScript check. The package test verified all five WebP files, 1,201,672 bytes together. Vite reported its existing chunk size warning. The four-scene GLB is 4,686,196 bytes. The character's game sources and textures were compared byte for byte with the build inputs.

[Geometry, skin and cost](geometry.txt) · [Poses and fallback](poses.txt) · [Viewer and exports](review.txt) · [Isolated game build](build.txt)

## Using the files

Extract the ZIP before opening Chad.html in a WebGL 2 browser. Drag to rotate. Use Front to reset and Glasses in Ultra to toggle the frames. Full body switches to the movement controls. The GLB contains four neutral skinned scenes. The viewer and game drive the animations.

The model remains opt-in. This pass concentrated on the head and neck. The largest remaining differences are grouped front curls, a smooth neck texture compared with the face, a visible transition beneath the ear in strong side light, simplified eyes at grazing angles, and the rigid shirt opening. Physical phone performance, every venue and a full game motion review remain unverified in this pass.

## Reproduction

Run in top-speed-ultra with the project dependencies, Chromium, FFmpeg, Python, NumPy and Pillow installed.

```sh
python3 tools/chad/bake.py
node tools/chad/face-test.mjs
node tools/chad/export.mjs --body
node tools/chad/portrait.mjs face55/final
node tools/chad/portrait.mjs face55/c1 --cover
node tools/chad/portrait.mjs face55/editorial --sculpt
node tools/chad/turntable-check.mjs --face tests/out/chad/face55/viewer
node tools/chad/close-up.mjs face55/movie
```
