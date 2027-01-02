# Chad, portrait 53

![Rooftop study with and without the sunglasses](pair.jpg)

[Without glasses](Chad.jpg) · [With glasses](Chad-frames.jpg) · [Six-second turn](Chad.mp4) · [Full-size PNGs, film, offline viewer and rigged model](Chad-3D.zip)

## Face and jaw

![Matched crop under studio light. Portrait 52 on the left, portrait 53 on the right](jaw.jpg)

The portrait on the right has a flatter chin, a more distinct corner under the ear and a straighter line between them. I reshaped the cheekbones and the muscles along the back of the jaw. The nose tip sits slightly lower, the smile is narrower and the short hairs under the nose and around the chin have a clearer direction.

[Four-angle comparison](comparison.jpg) · [Neutral studio](studio.jpg) · [Blink sequence](blinks.jpg) · [Phone layout](phone.png)

The comparisons use the same level cameras, lighting and smirk selection. On the left is the saved render for 658450342. On the right is this revision. The actual smirk and lids changed.

1. I lowered the upper edge of the glasses so the brows show. The outer corners flare gently and the temples stay broad. The raised cheek narrows the eye above it a little when he smiles. I also changed the angle of the front waves, the curl by his right brow and the shorter tips on the opposite side.
2. The first angular sculpt had deep hollows below the cheekbones. Its jaw projected too far out in three-quarter view. I kept the flatter chin, reduced the lateral projection and softened the shadows.
3. I checked the new shape in neutral light and in both rooftop renders. The light behind the head now casts a second shadow in the studio. The shirt, neck and lapels pick up extra drawn folds and shading there. The game uses the revised head and original garment materials. The replacement stays opt-in.

## Review

His broad build, low brows, side part, dark frames and stubble still read as Chad to me. I see a stylized adult in the close-up and human proportions in the standing figure. The beard has short strokes and lighter cheeks. His part is clearer from above. Seeing the jaw turn past the light is a better test of the new silhouette than the straight-on portrait.

The five biggest differences from the drawings are the grouped hair tips, more symmetrical brows, the softer accents around the nose, the visibly rendered stubble and the stiff shirt collar. Two small dark marks can appear by the shirt opening when enlarged. I checked [twelve decoded samples](contact.jpg) of the turn. I did not make changes to the gait or evaluate the weight of the coat in motion in this pass.

## Checks

[Face, geometry, skin and cost](geometry.txt) · [Original suit, outfits and fallback](poses.txt) · [Touch, film and archive](review.txt) · [Additional timing samples](timing.txt) · [Build and package](build.txt)

![Ultra to the left, Retro to the right](tiers.jpg)

| Tier | Portrait 52 triangles | Portrait 53 triangles | Limit | Base primitives |
| --- | ---: | ---: | ---: | ---: |
| Ultra | 44,926 | 44,926 | 45,000 | 4 |
| Retro | 14,418 | 14,386 | 15,000 | 2 |
| Mid | 10,686 | 10,686 | 12,000 | 2 |
| Far | 2,496 | 2,496 | 2,500 | 1 |

The twelve matching silhouette tests stayed under 2%, with a maximum difference of 1.227%. Blink, gaze, eight moods, twelve speech shapes plus rest, lip seams, face and hand colours and geometry passed. The bend test checked 704 poses and the wardrobe test covered 120 poses. The viewer used touch in Chromium at 390 by 844 and 667 by 375.

The isolated game build, TypeScript and package checks passed. Vite still warns about large chunks. All five shipped portrait files matched the sources, totalling 1,197,730 bytes. The fallback check passed 13 cases and detected eight injected faults. The silent H.264 turn decoded to 144 frames at 600 by 720 and 24 fps.

The first Ultra face update sample averaged 1.028 ms in Node. In five separate processes the means ranged from 0.195 to 1.484 ms. A further run measured 1.624 ms in its first timing window, then 0.268 to 0.338 ms over eight more 360-update batches on the same face. The game build was running during these desktop tests. I cannot confirm the 1 ms budget for the whole character or physical iPhone performance. This pass did not repeat the full venue and movement suites.

## Viewing and reproducing

Extract the ZIP. Open Chad.html in a browser with WebGL 2 and drag to turn. The Glasses control works in Ultra. Front resets the view. The neutral chad.glb contains four skinned scenes. Movement lives in the viewer and game. The stills include the rooftop backdrop and ink treatment. The film uses a level camera in sunset lighting without the ink effect.

Run from top-speed-ultra with the project dependencies, Python baking dependencies, Playwright Chromium and FFmpeg available.

```sh
python3 tools/chad/bake.py
node tools/chad/face-test.mjs
node tools/chad/export.mjs --body
node tools/chad/portrait.mjs face53/final
node tools/chad/portrait.mjs face53/c1 --cover
node tools/chad/turntable-check.mjs --face tests/out/chad/face53/viewer
node tools/chad/close-up.mjs face53/movie
```
