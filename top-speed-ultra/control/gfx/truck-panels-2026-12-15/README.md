# Box truck and semi panels on Ultra (owner, 2026-12-15)

Owner: "the speckled blue stripe pattern on the truck's side" on Ultra.

Cause, found by freezing the frame and switching one thing at a time: the box truck's and semi's big flat panels used
the cars' clearcoat paint, which mirrored Ultra's reflection probe. The probe is a low-resolution cube updated a face
at a time, so on a flat 3 x 7 m panel it read as blocky, speckled patches that changed frame to frame. Ambient occlusion
and shadow bias were tested and are not the cause.

Fix (`src/game/traffic/Traffic.ts`): the truck and semi bodies and trim get their own fully rough, non-metal material
(roughness 1, reflection 0.7), which takes only the probe's most blurred level. With no reflection at all the white
boxes went dark grey, so some is kept.

`before-ultra.jpg` / `after-ultra.jpg`: Ultra, I-405 North, a box truck 9 m ahead (SwiftShader, 1280 x 720).
