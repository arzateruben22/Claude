# The block over the picture while getting out (plain Vela E, Diamond Boulevard, Ultra, day)

- Seen on 4f2a90691 (black) and on v120, 394613a8c (flat grey, under the step's old veil), each in one picture on foot at 0.688 of the way; the pictures at 0.639 and 0.738 are clean.
- Window 390 x 844, device scale 1, isMobile, hasTouch, software renderer (swiftshader), page `dist/artifact.html` (owner's build).
- Settings: quality ultra, style standard, adaptive off, start "Anaheim: Harbor Blvd", density moderate, time day, weather clear; car vela-e, no body worn, default character.
- How the car got there: `jumpToVenue('lot57')` from the menu, with `getOut` held once so it stays parked; the walking page mounted and ready; then `getOut()`. Nobody touches anything.
- The step's own clock takes at most 1/16 s a picture, and the software renderer is slower than that: so the pictures fall at 0.540, 0.589, 0.639, 0.688, 0.738. At another pace the eye may pass that spot between two pictures.
- Run: `node control/getout-block-2026-12-28/capture.mjs dist/artifact.html <folder> lot57` in top-speed-ultra.
