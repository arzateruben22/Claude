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

The third-person car study reuses the project's Rossini, its door rig and the same articulated driver as the preview. The floor, contact textures and backdrop are original procedural geometry in tools/chad/sequence.ts. There is no soundtrack. The wardrobe colours come from OC Ultra's own resolved garment data. The small opt-in menu image is an ImageMagick WebP encoding of the 3D close-up already in review/face-50/designer.png.

```sh
magick docs/chad/review/face-50/designer.png -resize '320x400^' -gravity north -extent 320x400 -quality 94 public/od-chad/card.webp
```

For a scale comparison only, see the [FAA Human Factors Design Standard, 2016, Exhibit 5.12.3.2.1](https://hf.tc.faa.gov/publications/2016-12-human-factors-design-standard/full_text.pdf#page=539). The cited figures are aggregate adult measurements. No photographs, individual likenesses, model data, charts or PDF pages are redistributed. The descriptive age and sex ranges in a reference population do not set a costume size or define attractiveness.

For the 50th portrait review, the live 3D studio adds a sunset lighting preset and an optional original GLSL illustration pass in tools/chad/ink.ts. It takes its contours from scene depth and local brightness. The gradient and line pattern are procedural. Neither the illustrated reference nor an external background is bundled. The game imports neither studio module.
