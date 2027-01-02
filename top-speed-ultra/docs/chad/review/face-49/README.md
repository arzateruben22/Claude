# Chad, portrait refinement

[Compare the portraits](comparison.png). The upper row is the prior 3D face. The lower row uses the same camera and the new mesh. The left column shows his eyes and the right column shows the thick frames. [Without glasses](no-frames.png) · [With glasses](designer.png) · [Other angles](angles.jpg).

The owner's latest rooftop illustration guides the gaze, brow, stubble and expression. The image is not embedded in the model. These are renders of the opt-in game character in neutral studio light. Changes are confined to Chad. His walk, wardrobe and default selection are unchanged.

## What changed across the four passes

1. Lowered the upper lids, tapered the ends of the brows and broadened the chin. The first blink overran the smaller opening. Revised the travel of the lids and reran the original checks.
2. Removed the dark, detached ovals at the nose. Recessed the wings and used the skin texture for the shadows.
3. Checked the cheek, upper lip, sideburns and loose curl in profile and from the front. The lip edge was too regular and the rim below the eye too bright.
4. Softened the lower rim, reduced lip contrast and gave the smile a quieter lift on one side. Rebaked both sets of textures and refreshed the opt-in menu card.

## Visual review

The jaw, comb direction and glasses preserve Chad's identity. The low lids and narrow smile read as an adult man. The part remains visible on his left. The stubble has individual marks and a lighter cheek. The body and suit are unchanged. The expression controls work in the viewer. I did not rescore the walking or seated body from the still portraits.

The five remaining differences I see are the broad sculpted hair groups, an overly clean part line, softer skin detail, more uniform stubble on the chin and less definition inside the ear than in the drawing. Check those under actual scene lighting on a phone before promoting the model.

## Reproduce from top-speed-ultra

```sh
node tools/chad/portrait.mjs portrait-review
node tools/chad/build.mjs --face --out=tests/out/chad/face-viewer
node tools/chad/turntable-check.mjs --face
node tools/chad/face-test.mjs
node tests/chad-body.mjs
node tests/chad-looks.mjs
node tests/chad-skin.mjs
node tools/chad/export.mjs --body
node tests/chad-cost.mjs
node tests/chad-cost.mjs --self-test
npm run build
node --experimental-vm-modules tools/chad/package-check.mjs dist --self-test
```

See [geometry and expressions](geometry.txt), [phone viewport](phone.txt), [TypeScript](types.txt) and [build excerpts](build.txt). The build used a separate copy of the branch with the revised game files and artwork. The package check compared the built assets byte for byte and caught all six deliberate faults. The large chunk warning remains. The phone images are Chromium touch simulations. They cannot establish device performance, memory, or appearance on a physical phone.
