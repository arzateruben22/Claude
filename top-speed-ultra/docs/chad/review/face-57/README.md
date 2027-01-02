# Chad, portrait 57

![Same camera and light. Left to right, versions 54, 56 and 57](profiles.jpg)

[Turn with and without glasses](Chad.mp4) · [Interactive viewer, original PNGs, film and four-level model](Chad-3D.zip) · [Full-size profile comparison](profile.jpg)

## The new profile

I used the rooftop drawing for the shape and attitude, and the owner's side-view screenshot to identify what looked wrong. The biggest change is under the ear. The jaw now turns into the side of the neck without the shelf visible on the far left. The nape curves into the shirt and the back of the jacket rises over the collar. The neck follows the existing skeleton. The original character remains the default.

I rebuilt the ear around a recessed bowl, a forked inner fold, a rolled rim and a lobe with a softer attachment. The black hair keeps the long sweep, the curl over the brow and the part on Chad's left. The comb pattern changes direction above the ear, and the edge of the cut blends into short hairs at the nape. I moved two locks that were showing through the top of the head as separate patches. The same texture maps carry the face, throat and hair. The new details use existing materials.

![Rooftop render without and with the thick black frames](pair.jpg)

[Without glasses](Chad.jpg) · [With glasses](Chad-frames.jpg) · [Unillustrated studio lighting](sculpt.jpg) · [Eight angles](angles.jpg) · [Crown, part and nape](crown.jpg) · [56 and 57 in matching views](comparison.jpg)

## How close it looks

The strongest match is the slight head tilt and half smile against the rooftop. Both side views now read as a human profile to me. The drawing still has a looser sweep and more variety in the ends of the hair. The studio shots show the model without the rooftop light and ink treatment.

Five details remain visible at close range.

1. In profile the heavy front waves still form distinct groups.
2. A few hairs cross the part and interrupt its line from above.
3. The thick arm of the glasses almost disappears behind the top of the ear from a low angle.
4. Strong side light can still reveal where the neck meets the underside of the head.
5. The collar holds its shape more rigidly than a real open shirt.

## Model checks

![Four neutral scenes reloaded in a separate renderer](glb.jpg)

| Level | Previous triangles | Current triangles | Limit | Draws on import | Estimated texture bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ultra | 44,998 | 44,954 | 45,000 | 4 | 13,981,016 |
| Retro | 14,238 | 14,238 | 15,000 | 2 | 3,495,256 |
| Mid | 10,526 | 10,526 | 12,000 | 2 | 3,495,256 |
| Far | 2,496 | 2,496 | 2,500 | 1 | 3,495,256 |

The model file is 4,603,440 bytes. It contains four neutral skinned scenes. Animation and expression controls are in the viewer and the game. Each level shared a single decoded colour atlas on import. The far model is intended for small figures and its angular forelock shows at this magnification.

The largest of twelve Ultra versus Retro silhouette differences was 1.205% against a 2% limit. Repeated front, side and overhead captures matched byte for byte. The first scratch overhead capture waited for a portrait control that only exists in a different camera mode. The saved capture script waits for the correct control on each page.

The face controls passed eight moods, twelve speech shapes plus rest, blink, gaze, lid and lip checks. The bind, skin, texture coordinates and static cost checks passed. The pose tests covered 704 skinned poses in the original suit and 120 outfit poses. The failure tests caught a disconnected map, frozen gaze, misplaced neck coordinates, joint collapse and a shirt breach.

## Film and touch viewer

[Frame samples](contact.jpg) · [Blink and profile details](motion.jpg) · [Ultra beside Retro](tiers.jpg) · [Phone viewport](phone.png)

I checked all 204 frames on contact sheets and inspected the profiles, blinks and change of glasses more closely. FFprobe read 204 frames at 24 fps, 600 × 720, H.264, 8.5 seconds. The lighting on the hair follows the turn. The glasses switch on deliberately at 6.5 seconds. The previous Part 4 action reel is a separate staged sequence.

The browser checks passed at 390 × 844 and 667 × 375, including the frames, lighting, expression, speech and full-body controls. The fallback suite passed 13 cases and rejected eight injected failures. All 22 ZIP entries were read back and compared with their originals.

Extract the ZIP and open Chad.html in a WebGL 2 browser. Drag the head, tap Front to return, and use Glasses in Ultra to change the frames. If a file preview suppresses scripts, the MP4 and PNGs can be opened directly.

## In the venue

![Vega and Vinnie’s entrance at noon, sunset and night. Ultra above Retro](venue.jpg)

The standalone sports bar rendered all six close views in a 390 × 844 touch browser. The figure is the live game actor with his idle motion running. I used a closer camera on the existing storefront pose and cached the maps before both tests. Ultra ran with High world detail and Retro with Low, so the differences include the world's lighting and shading. Both ankles measured 91 mm above the floor at all six samples. The lower setting retained the foot contacts and nighttime ground light attenuation.

The sun flare crosses his hair and neck at noon. The Ultra night lighting preserves the rim but loses some of the darker waves. The Retro world flattens gradients across the shirt and throat, especially at sunset. Those effects are visible in the original captures. I left the shared renderer alone.

[Ultra measurements](ultra/frames.json) · [Retro measurements](retro/frames.json)

## Build and scope

The isolated production build passed the game TypeScript check and Vite, with the existing large chunk warning. Targeted checks for the model and portrait tools returned zero diagnostics. The five WebPs in the built game matched the originals byte for byte and totalled 1,133,794 bytes. The package test caught all six deliberate faults.

This revision covers the portrait and the neck of the opt-in character. The studio camera, painted backdrop and ink are confined to the viewer and stills. The six venue shots cover one sidewalk, with preloaded textures, in software Chromium. Physical iPhone performance, cold loading, all car transfers and venues, the full cross-game regression set and the combined branches remain open.

[Geometry and cost](geometry.txt) · [Poses and fallback](poses.txt) · [Viewer, GLB and archive checksum](review.txt) · [Build](build.txt) · [Sources](../../SOURCES.md)

## Reproduce

From top-speed-ultra with the project dependencies, Python, NumPy, Pillow, Chromium and FFmpeg available.

```sh
python3 tools/chad/bake.py
node tools/chad/face-test.mjs
node tools/chad/portrait-test.mjs --self-test
node tools/chad/export.mjs --body
node tools/chad/portrait-import.mjs face57
node tools/chad/portrait.mjs face57/final
node tools/chad/portrait.mjs face57/c3 --cover
node tools/chad/portrait.mjs face57/editorial --sculpt
node tools/chad/angles.mjs face57/C
node tools/chad/turntable-check.mjs --face tests/out/chad/face57/viewer2
node tools/chad/close-up.mjs face57/movie --living
npx vite build --config src/onfoot/vite.sportsbar.config.ts
node tools/chad/place.mjs dist/sportsbar/sportsbar.html ultra high --warm --detail
node tools/chad/place.mjs dist/sportsbar/sportsbar.html retro low --warm --detail
```
