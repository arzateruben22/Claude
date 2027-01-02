# Chad, portrait 52

![Chad in the rooftop lighting, with and without the black frames](pair.jpg)

[Without glasses](Chad.jpg) · [With glasses](Chad-frames.jpg) · [Six-second turn](Chad.mp4) · [Download the portraits, turn, viewer and 3D model](Chad-3D.zip)

The ZIP contains both 1200 by 1800 PNGs, the MP4, the standalone viewer, a neutral rigged GLB with four scenes, instructions and the Three.js license. Extract it and open Chad.html in a WebGL 2 browser. Drag to turn, tap Front to reset, and use Glasses in Ultra. The game and viewer handle expressions and movement. The GLB has no baked animations.

## What changed

The two stills use the same opt-in 3D actor, lens and pose. His lean starts at his shoulders. The tilted pose, original terrace illustration, shadows, reflections and print treatment belong to the studio capture. They add no gameplay pass. The video uses the sunset lights without the ink effect. The neutral [studio pair](studio.jpg) and [phone-sized view](phone.png) show what the model looks like away from the terrace.

![The same four angles before on the left and after on the right](comparison.jpg)

The left column comes from the saved portrait 51 viewer at 326e36090. The camera, angles, lighting and expression selection match. The smirk itself changed.

- The first side view exposed a loose lock behind the ear. I pulled the lower waves into the head, tapered the nape, separated the tips and changed the strand texture. The loose wave above his right brow follows the forehead more closely.
- I sharpened the jaw corners and cheek plane, reshaped the low brows and eyes, softened the iris colour and adjusted the half-smile. The stubble follows the jaw and spreads outwards under the nose. The new black frames have larger openings and a more continuous bevel.
- The narrower eyes initially failed the closed-lid test. The moving and resting lids now use a single axis through both corners. The existing test passed unchanged. [Four blink positions](blinks.jpg) show the result at 0, 45, 85 and 100 percent closure.
- The first sunset studies had flat lens glare, a line across the nose and false lines on the shirt. The lenses now sample the illustrated horizon from their curved surface normals. A side light and shadow map give the jaw depth. The ink pass suppresses edges in bright highlights and between equally lit parts of the shirt.

## Visual review

The broad shoulders, black waves, visible left part, angular jaw and rectangular frames still read as Chad. Without the head, the build reads as a man, although the collar and lapels still look stiff. Without the body, the eye line and asymmetric smile look human to me. The character remains stylized. The beard looks finer in the neutral view and heavier in the ink view. The turn lets me check the nose, frames, hair and jaw in profile. I reviewed [twelve decoded frames](contact.jpg) and did not assess cloth movement from this head turn.

The five biggest differences I see against the drawings are the broader groups of hair, the more symmetrical eyes, heavier stubble near the mouth, smoother neck shading and stiffer shirt folds. A thin rim highlight can still show between two waves. The terrace and background guests are original interpretations.

## Verification

[Geometry and face](geometry.txt) · [Pose and fallback](poses.txt) · [Viewing and encoding](review.txt) · [Build](build.txt)

![Ultra on the left, Retro on the right](tiers.jpg)

| Detail | Previous triangles | New triangles | Limit | Base primitives |
| --- | ---: | ---: | ---: | ---: |
| Ultra | 44,974 | 44,926 | 45,000 | 4 |
| Retro | 14,418 | 14,418 | 15,000 | 2 |
| Mid | 10,686 | 10,686 | 12,000 | 2 |
| Far | 2,496 | 2,496 | 2,500 | 1 |

All twelve silhouette pairs passed. Maximum mismatch was 1.206%. The suite checked eight moods, twelve speech shapes plus rest, blinking, gaze, disposal, the part and face and hand colour. The original suit passed 704 skinned poses. The outfit check passed 120 poses and fallback passed 13 cases. The fault checks detected their injected failures. The viewer ran in Chromium at 390 by 844 and 667 by 375. The film decoded to 144 frames at 600 by 720 and 24 fps.

The isolated game build, TypeScript and packaged file checks passed. Vite still warns about large chunks. The five portrait files in the game total 1,199,228 bytes, down from 1,207,076. The character is still opt-in. I have no physical iPhone measurements for frame time, thermal behaviour or memory. I did not rerun the full movement and venue suites or change other drivers.

## Reproduce the renders

Run from top-speed-ultra with the project dependencies, Python baking dependencies, Chromium for Playwright and FFmpeg available.

```sh
python3 tools/chad/bake.py
node tools/chad/face-test.mjs
node tools/chad/export.mjs --body
node tools/chad/portrait.mjs face52/final
node tools/chad/portrait.mjs face52/c5 --cover
node tools/chad/turntable-check.mjs --face tests/out/chad/face52/viewer
node tools/chad/close-up.mjs face52/movie
```
