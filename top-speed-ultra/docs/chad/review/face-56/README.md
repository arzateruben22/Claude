# Chad, portrait 56

![Right profile, left to right, versions 54, 55 and 56](profiles.jpg)

[8.5 second turn](Chad.mp4) · [3D model, viewer, video and full-size renders](Chad-3D.zip) · [Both profiles without glasses](angles.jpg)

## What changed

The lower cheeks now taper into a strong jaw, with a continuous slope under the chin. The throat curves up behind the jaw. The two moving surfaces share a light transition below the ear. The neck has its own area of the existing skin texture, including hair at the nape, short growth beneath the chin and finer folds at the throat. The collar, hands and suit still use their own colours.

The lids follow the curvature of the eye. The lower edge is less reflective. The iris has a darker pupil, cool reflected light and a separate highlight. When Chad looks at something the eyes lead, then settle as the head turns. His watch gesture now shifts his gaze too. A camera passing his profile no longer forces him to strain sideways.

I reshaped the nose, ear folds, lower lip contour and smile, separated the sweep over the forehead and reduced the ridges that caught light on the back of his head. The rooftop lighting now casts a softer shadow from the chin onto the chest.

![The current model with and without the thick frames](pair.jpg)

[Full size](Chad.jpg) · [With frames](Chad-frames.jpg) · [Directional studio light](sculpt.jpg) · [Same camera comparison with 55](comparison.jpg) · [Ultra and Retro](tiers.jpg)

## Review

I see a believable adult face in the turn and in both profiles. The closest match to the owner's drawing is the slight lean with the glasses off. The five things that still stand out at close range are the grouped front curls, the smooth ear rim, a faint diagonal transition behind the jaw in some lighting, the painted quality of the iris at high magnification and the stiffness of the open collar. The most distant model simplifies the curls and frames for small screen sizes.

The movie uses all 204 freshly rendered poses at 24 fps. It shows both side views, two blinks and a cut to glasses at 6.5 seconds. I inspected the decoded sequence on contact sheets and inspected selected frames at a larger size. All 204 decoded frame hashes differ. The sequence uses a controlled head turn and eye poses in the studio. The actor's independent look and return were tested in code. The rooftop scene, reflections, ink and broader shadow filter are studio effects.

[Film samples](contact.jpg) · [Eyes and profiles](motion.jpg) · [Touch view](phone.png) · [GLB reloaded under coloured lights](glb.jpg)

## Measurements

| Level | 55 triangles | 56 triangles | Limit | Reimport draws | Estimated texture bytes with mipmaps |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ultra | 44,542 | 44,998 | 45,000 | 4 | 13,981,016 |
| Retro | 14,206 | 14,238 | 15,000 | 2 | 3,495,256 |
| Mid | 10,526 | 10,526 | 12,000 | 2 | 3,495,256 |
| Far | 2,496 | 2,496 | 2,500 | 1 | 3,495,256 |

The draws belong to the neutral figure in a fresh renderer. The estimate covers textures only. All four scenes reloaded with a single shared colour atlas per level. The test also caught an unlinked material and a duplicate texture. The GLB contains four skinned scenes. The game and viewer supply motion.

All twelve Ultra and Retro silhouette comparisons passed. The greatest difference was 1.203%. Tests passed for the bind geometry, eight expressions, twelve speech shapes plus rest, gaze, blink, skin, clothing UVs, 704 skinned poses, 120 outfit poses, 13 fallback cases and the static cost limits. Fault injection caught a disconnected map, a misplaced neck coordinate and frozen gaze. The front and right profile PNGs matched on a repeat render.

The touch viewer passed at 390 × 844 and 667 × 375. The isolated production build passed including the game TypeScript check. The package check verified the five WebP files, totalling 1,146,280 bytes. The build reported the existing large chunk warning. This pass covers the face and neck. Physical iPhone performance, the full venue matrix and the complete game regression suite remain unverified for this revision. Activation stays opt-in.

[Geometry and cost](geometry.txt) · [Poses and fallback](poses.txt) · [Viewer, exports and archive checksum](review.txt) · [Build](build.txt) · [Sources](../../SOURCES.md)

## View and reproduce

Extract the ZIP and open Chad.html in a WebGL 2 browser. Drag to turn. Use Front to reset, Glasses in Ultra for the frames, Sunset to switch lighting, and Full body to try the movement controls. If the file preview disables scripts, use the MP4 or the full-sized PNGs.

Run from top-speed-ultra with Chromium, FFmpeg and the project's dependencies installed. The procedural texture bake uses Python, NumPy and Pillow.

```sh
python3 tools/chad/bake.py
node tools/chad/face-test.mjs
node tools/chad/portrait-test.mjs --self-test
node tools/chad/export.mjs --body
node tools/chad/portrait-import.mjs
node tools/chad/portrait.mjs face56/final
node tools/chad/portrait.mjs face56/c3 --cover
node tools/chad/portrait.mjs face56/editorial --sculpt
node tools/chad/turntable-check.mjs --face tests/out/chad/face56/viewer2
node tools/chad/close-up.mjs face56/movie --living
```
