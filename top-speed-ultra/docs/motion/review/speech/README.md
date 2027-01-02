# Jordy speaking

The two rows in [the face comparison](faces.png) show the real skinned model, first before and then with the lip adjustment. The portrait camera has a 390 × 844 viewport and a 60° vertical field of view. Each crop shows the native pixels at 2.2 m. A fixed view of the head isolates speech from the rest of the body. The model received one short line per shape. In order, those are silence, A, E, O, F, S and M.

The previous window of the printed face extended beyond the lips. Its upper edge reached 36.7% of the face height, above the nose at 28.5–30%. The revised window centers on the actual open mouth. The upper edge now ends at 26.5%. Each of the six speaking cues has a more distinct width and height inside that window. Only Jordy's printed face selects this response.

| Distance | Least change between two active cues, before | After | Largest change above the lips, before | After |
| --- | ---: | ---: | ---: | ---: |
| 1.6 m | 96 px | 202 px | 294 px | 0 px |
| 2.2 m | 47 px | 116 px | 124 px | 0 px |
| 3.0 m | 22 px | 57 px | 74 px | 0 px |

The comparison checks every pair of active cues. A pixel counts if the mean absolute RGB difference is at least 24 on a 0 to 255 scale. The mouth region extends 17% of the head width to each side of the original mouth point, 5.9% above and 13.3% below. The table counts visible changes on this fixed camera. It does not establish how reliably people can read lips.

The resting image matched byte for byte at each distance. All 21 test frames used one draw call and one shader program. The isolated one-face atlas remained 256 × 1536. The mesh remained 4,704 triangles. The patched material preserves the existing shader and per-frame storage. There are two new seven-number tables shared across instances and a boolean selection per window. The timing track was unchanged.

The existing speech test passes at 30, 60 and 120 Hz. Its question has no open A, so it covers five active shapes plus rest. The updated test also verifies “Move it, fall back.” across those rates and checks each speaking cue separately. Replacing only open A with E fails the new assertion. Replaying the old motion material fails the image comparison on pixels above the lips.

This is a controlled WebGL render using Chromium software graphics, not a physical device or a recording of a voice. Each pose was sampled with the head still. The existing printed blink row still has a closed mouth. The test does not cover an overlapping blink and vowel.
