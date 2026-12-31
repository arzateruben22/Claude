# Model provenance

The identity and clothing brief belong to the game owner. The reference captures come from the existing game at 55addddc679ca500d1060b7f3c93c81a285117d2. No person, photograph, scan, downloaded model, licensed hairstyle, external texture or character generation service is used. No picture A, B or C accompanied the supplied text. Old portrait studies with different styling were excluded.

The source master here is code. The profile, analytical facial muscles, longitudinal hair field, lenses and ear detail are defined in src/onfoot/chad. tools/chad/bake.py paints pigment, pores, short hairs, scalp and the surface channels at the skin coordinates using a fixed seed. This is a procedural material bake. There is no high-to-low sculpt projection yet. Blender is installed but these assets are made directly from surface equations. The independent source model can therefore be regenerated without Blender.

## Software

| Component | Use | License |
|---|---|---|
| Python | authoring scripts | PSF license |
| NumPy | image field calculations | BSD 3-Clause |
| Pillow | strokes and WebP I/O | MIT-CMU |
| libwebp | image coding | BSD 3-Clause |
| Three.js 0.160.1 | indexed surfaces, PBR lighting | MIT |
| TypeScript | type checking | Apache 2.0 |
| Node.js and esbuild | local bundler | MIT, with their respective bundled notices |
| Playwright | deterministic camera captures | Apache 2.0 |
| Chromium | review only | BSD-style with third-party notices |
| Mesa llvmpipe | software rendering | MIT and applicable component licenses |
| ImageMagick | join renders and scale contact sheets for review | ImageMagick license |

The review builds are isolated from the release. Real iPhone thermal limits, color and performance must be checked separately.

The owner supplied two rooftop illustrations as the latest art direction. OpenAI image generation was used for the separately delivered concept portrait edits. Those images are outside the game and Git source tree. The wave curves, original frames, hinge forms, joints and face controls in the game are authored geometry. No scan, external asset library or celebrity likeness was used. Local FFmpeg with libx264 encodes review films only. FFmpeg's configured GPL components and x264 are not distributed as part of the game.
