# Chad, portrait 51

![The same 3D character with bare eyes and with the thick black frames](Chad.jpg)

[Six-second turn](Chad.mp4) · [Three-quarter portrait](turn.jpg) · [Phone view](phone.png) · [Offline viewer and GLB](Chad-3D.zip)

Download the ZIP and extract it first. Open Chad.html in a browser with WebGL 2. Drag to turn him, then try Glasses, Front, Sunset and the expression control. The neutral GLB contains four skinned scenes. The game and the viewer supply the motion. This remains an opt-in character.

## Shape and expression

The first column below is the head at 3b7a4edbf. The second column is this revision. The head is level in both. The camera, lighting, expression selection and angles match. The smirk and gaze controls themselves changed.

![Before and after at the front, in three-quarter view and in profile](comparison.jpg)

- The old chin ran into the neck at a steep angle. The new jaw has a corner below the ear and a curved underside that meets a narrower upper throat. I reduced the hollows in the cheeks and the projection of the chin, filled the area under the nose and softened the lip crease.
- Each ear now has a single continuous surface. I spent the saved geometry on the eyelids and the hair. The eyelids wrap around the eye and move with a blink. The iris, pupil and catchlights move together in a small area of the existing skin texture.
- I lowered the brow arch, reduced the squint during a smile and changed how far the eyes track a turn. The beard has finer individual strokes on the cheeks and denser short growth along the jaw. The curls sit closer to the forehead and the left part remains visible.
- The studio opens with much less head tilt and gentler sunset light. The film has no tilt. It turns about 80 degrees each way with a fixed camera, returning to centre before switching glasses. It uses the 3D actor without the Ink effect.

## Iterations

| Pass | Observation and change |
| --- | --- |
| A | Rebuilt the jaw, neck and ears. The frontal eyes still looked outlined. |
| B | Replaced the narrow rim with upper and lower lid sections. Bright edges still caught the light. |
| C | Blended the lid normals into the socket. The geometry check caught three opposed normals in two hair waves. |
| D | Reshaped those paths, then reran the mesh check. The blink still exposed a lower crease. |
| E | Adjusted the blink, forelock, gaze and half-smile. The iris was visibly faceted up close. |
| F | Moved the iris detail onto the portrait map and tested the padded region over the gaze range. The whites looked bright in studio light. |
| G | Reduced the eye brightness, shaded the closed lips and checked both looks with the same level camera. |

## Checks

[Mesh, face, skin and cost](geometry.txt) · [Motion, outfits and fallback](poses.txt) · [Touch, film and archives](review.txt) · [Build and packaging](build.txt)

![Ultra on the left and Retro on the right](tiers.jpg)

| Tier | Previous triangles | Current triangles | Limit | Base draws with glasses |
| --- | ---: | ---: | ---: | ---: |
| Ultra | 44,964 | 44,974 | 45,000 | 4 |
| Retro | 14,862 | 14,418 | 15,000 | 2 |
| Mid | 11,094 | 10,686 | 12,000 | 2 |
| Far | 2,472 | 2,496 | 2,500 | 1 |

- The maximum silhouette mismatch was 1.194% across 12 pairs. The geometry, skin, cost, eight expressions, speech shapes, blink, gaze and disposal checks passed. A deliberately displaced iris failed the new texture bounds assertion in a scratch bundle.
- The original suit passed 704 skinned poses including 126,720 neck and shirt probes. The outfit test covered 120 poses. The fallback test passed 13 cases. The automated fault checks detected their injected failures.
- The offline viewer passed the touch checks at 390 by 844 and 667 by 375 in Chromium. The H.264 film decoded to 144 frames at 600 by 720 and 24 fps. I inspected twelve decoded samples.
- TypeScript, the isolated game build and the package check passed. The five shipped portrait assets total 1,207,076 bytes. Vite still warns about a large bundle. The film, archive and studio are outside the app.

## Remaining differences

The silhouette and stubble still read as a stylized 3D man. The reference has more broken-up individual curls, more facial asymmetry and sharper drawn accents. The grouped waves can catch narrow rim highlights, the ear folds are simplified, and the lower-detail shirt and hair have visible facets. The coat and body animation are unchanged. These renders cannot establish cloth weight in gameplay, eye contact in every scene or performance on a physical phone. This pass did not retest every venue or the whole movement suite.

To reproduce the studio exports, run these from top-speed-ultra with the project dependencies, a Playwright Chromium installation and FFmpeg available.

```sh
python3 tools/chad/bake.py
node tools/chad/face-test.mjs
node tools/chad/export.mjs --body
node tools/chad/portrait.mjs face51/final
node tools/chad/turntable-check.mjs --face tests/out/chad/face51/viewer
node tools/chad/close-up.mjs face51/movie
```
