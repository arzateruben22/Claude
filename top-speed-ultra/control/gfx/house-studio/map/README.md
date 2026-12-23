# World Map at Orangewood

The same taproom selected from Places at 390 × 844, DPR 2. Frozen builds `40d8180f` and `672cf2dc`. Chromium with SwiftShader, sunset, JPEG quality 80.

| Before | After |
| --- | --- |
| ![The studio pin overlaps the taproom label and menu rows run together](before.jpg) | ![Both pins are labeled and the streets line up with the studio](after.jpg) |

On the earlier build a touch 20 CSS pixels right of Diamond Boulevard selected the Studio. The Studio had the opposite problem. The bar worked on both sides. Four of six taps were correct.

Run `npm test -- --only=venues-map` after building. All six taps now select the right place. The test also measures row height and text overflow. The close map uses the same OpenStreetMap street data via Overture Maps (ODbL) as the drive.
