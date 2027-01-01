# Heat 5

One patrol car catches a crimson Rovente in its sights, then the whole chase hinges on the one lane they left open.

**Look** · 21 seconds, 9∶16, Ultra, 30 fps. Steel blue shadows and warm road edges keep the crimson readable from the sunset through the rain. Give the five heat numbers a clear patch of sky or pavement, away from the car and the right-hand app controls. No dialogue. The score runs at 120 BPM. All times below are seconds in the edit.

| Time | Camera and light | Action, sound and reason to stay |
| --- | --- | --- |
| 0–1 | H1 · 55 South · track at the stripe, wide lens in sunset light | The arrows and diffuser pull away from us. An exhaust pulse and the first chirp of a siren draw the eye back. |
| 1–2.5 | H1 · tight over the roof | The single bar gets bigger in frame, a high siren under the bass. How close will it get? |
| 2.5–4 | H2 · 405 South · high front three-quarter, diving, sun on the semi | Three patrol cars close at different speeds. A diesel rumble comes up on the right. Only the slit between the vehicles is open. |
| 4–6 | H2 · down the passenger side at wheel height | Quarter speed to 5.5 s. Hear the tire hiss stretch as the truck slides by, then the beat and road snap back together. |
| 6–7.3 | H3 · 91 East · crane down behind the tail, copper sky | A metallic snap puts teeth across three lanes. See the car change lanes before we cut. |
| 7.3–9 | H3 · wide pan at the strip | A tire whistles past the lens. The rear of the car comes back into view, but the rotor starts before we leave the shot. |
| 9–10.5 | H4 · 57 South · high oblique in rain | The helicopter pins the car to a pool of light. Four light bars converge behind it as the rotor rises. |
| 10.5–12.5 | H4 · over the armoured truck, turn and tighten | The grille hides the Rovente for a beat. Red paint flashes out at the side on a hard pass-by. |
| 12.5–15.67 | H5 · 5 South · long lens behind the pack, dive to the roofline in low sun | Three chasing, four blocking, one narrow way through. Let the revs and percussion climb together. All sound drops at 15.6. |
| 15.67–17.5 | H5 · reverse to a low moving front view with sky above | The staggered line breaks behind the hood. Jets arrive on the 16 s hit. Leave a breath for their tail and the emptying road. |
| 17.5–20.5 | OC Ultra end card | One bass hit. “Coming soon on iPhone” · “Ultra graphics sold separately” · “Rovente sold separately in the Chad Pack (18+)”. |
| 20.5–21 | H1 · the first half-second of the original stripe move | The same engine rises into the cut. Source frame 14 joins 15 at the loop, with no freeze or glimpse of the escape. |

## First second

Use frames 15–44 of `v2-h1` for the test shot and main opening. The other two hooks are `v2-h2` 45–74, inside the truck gap, and `v2-h4` 0–29, caught by the searchlight. Keep the same first beat on all three. B and C preview later action without a heat number. Replace only frames 0–29 to test them.

## Capture checks

Start each take once. Capture all frames of `v2-h1` through `v2-h5` in order (90, 105, 90, 105, 150), moving the first 15 frames to after the 90-frame card. `checkHeatTrace` in `tools/trailer/v2-heat.mjs` reads a take's parsed `capture.json`. It checks the heat and road movement for the hero, every marked police unit and the featured traffic, including during slow motion, and returns their travel in metres. Inspect the footage separately for clipping, visibility, readable titles and the loop seam.
