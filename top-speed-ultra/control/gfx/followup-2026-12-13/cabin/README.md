# Rossini driving position and Ultra shadows, 13 December 2026

## Full steering lock

[Compare the instruments](lock.png) with the original on the left and the revised wrist on the right. Rows show straight ahead, left lock and right lock. These are crops from 390 × 844 at device scale 2 in headless Chromium with SwiftShader. The Retro Low GT is travelling at 28 m/s on I-405 North at 11,508 m in lane 3, in clear daylight with traffic seed 7. Both captures used identical camera coordinates, 387 calls and 1,223,221 triangles. The left and right stops each displayed 175 mph and the intended turn in 350 ft. The stationary displays passed the redraw check.

Full frames are in `tests/out/followup/{before,crown}-low-{cabin,left,right}.png` after running the commands below.

The raised elbow now turns down towards the shoulder on the Rossini GT, Folata and Tempesta. The wrist rolls about 22 mm towards the heel of the palm while the fist stays fixed to the wheel. The change eases in above 0.55 rad and reaches its limit at 1.05 rad. A crossed hand releases the tuck as it descends the opposite side. Taking a hand off the wheel also eases out the adjustment. An earlier attempt to move the elbow outwards obscured the neighbouring display.

[Skinned triangle measurements](arm-test.txt) use the [saved lens](lens.json) from the Retro Low GT. The check projects both arm meshes into a 780 × 1,688 frame. It counts covered pixels within 15 px and 66 px of the tach needle pivot, then checks the top speed and turn distance patches. Counts measure overlap by the arms alone. They exclude the wheel and the rim of the gauge.

| Covered area at either lock | Previous | Revised |
| --- | ---: | ---: |
| Marcus Bell, phone mesh, inner disc | 424 / 697 | 0 / 697 |
| Marcus Bell, high mesh, inner disc | 431 / 697 | 0 / 697 |
| Marcus Bell, phone mesh, 66 px disc | 7,699 | 6,099 |
| Marcus Bell, high mesh, 66 px disc | 7,720 | 6,099 |
| Most covered inner disc among all eight drivers | 635 / 697 | 118 / 697 |

The centre pixel cleared in all 32 lock cases. No side reading became more obstructed. Grip displacement was zero through 89 wheel angles per driver and mesh tier. The rig kept its forearm lengths, triangle counts and draw calls. A sleeve can still overlap part of the dial and the edge of a number patch. The check covers one GT camera and two mesh tiers. It does not establish an unobstructed view at every field of view or with every outfit.

## Projected shadows over crests

The Ultra batch follows the road with three rows of vertices. Each row keeps the road's sideways slope in a slide. A long shaft could still disappear between those rows, with 14 points under the deck in the first sweep. For spans over 8 m the final version also samples the midpoint of each half, using a parabolic fit to reduce that error. A single draw still serves up to 128 projected parts. The cost is two extra triangles per part, a 1,536-byte instance attribute and two extra vertices with six extra indices. Ultra chunks store the distance along the road for each light. A graphics benchmark reusing a lower preset's road chunks retains the previous tangent for those lights.

[Geometry checks](shadows.txt) use the game's road heights at 11,282 stations spaced 66 m apart on the main carriageways. A synthetic vehicle receives light from a lamp 20 m behind it. A synthetic standard casts a shaft and arm across the lanes. These placements exercise the profile even at stations where the map omits the light. Each part contributes nine centreline samples. Errors measure distance to the deck without the shared 35 mm drawing offset. The count below the deck includes that offset.

| Part and sample count | Tangent RMS | Fitted RMS | Below deck before | Below deck after |
| --- | ---: | ---: | ---: | ---: |
| Car, 101,538 | 1.33 mm | 0.40 mm | 7 | 0 |
| Shaft, 101,538 | 18.28 mm | 1.45 mm | 1,990 | 0 |
| Arm, 101,538 | 34.26 mm | 0.72 mm | 6,043 | 0 |
| Shaft, five other sun directions, 507,690 | 17.80 mm | 1.67 mm | 8,063 | 8 |
| Arm, five other sun directions, 507,690 | 33.60 mm | 0.81 mm | 24,923 | 0 |

Eight shaft samples remained below the road in the broader sweep. Screen-space shadow edges, complex interchanges and the complete range of sun directions still warrant device review.

[Ultra chase frames](traffic.jpg) show the original tangent above and the revised fit below at I-405 North, 20,100 m, lane 2. The clear daytime camera looked forward at 28 m/s, 844 × 390, seed 7. The two eye positions differed by less than 0.001 mm. The view shows that the ordinary freeway scene stayed consistent. The geometry sweep above measures the change over crests.

Both frames contained 41 projected parts, including 12 from light standards. Calls remained at 1,572. Frame triangles rose from 5,620,501 to 5,620,583, exactly two per projected part. Both reflection probes peaked at 102 calls and 140,040 triangles per face. Headless SwiftShader does not establish phone frame rate or battery use. Full frames are in `tests/out/followup/{cab,fit}-ultra-traffic.png`.

## Test history

The original phone selection passed 4/4. The first wrist change passed 3/4. The wheel-centre stress check turns the wheel beyond the game's 1.05 rad stop to ±2.2 rad. The elbow stayed tucked even after the hand had crossed over the top of the rim. The check found no arm vertices over the hub to measure. The correction releases the tuck after the hand passes twelve o'clock. The 32 lock measurements stayed identical. The unchanged phone selection passed 4/4 on the corrected build. At both stress angles the GT had six vertices over the hub and a minimum axial clearance of 149.5 mm, matching the original. See [phone checks](phone.txt) and [frozen frame measurements](frames.json).

The production builds for the wrist, three-row projections, long-span fit and crossed-hand correction passed. All three cabin captures and all three Ultra captures passed. Both the original and revised slope and yaw checks passed.

## Reproducing the checks

Run these from the game root. Build each revision with `npm run build` and copy the entire `dist/` directory to a separate folder before building the next revision. The paths below denote the original build, the first wrist change, the fitted shadow change and the final crossed-hand correction.

```sh
out=tests/out/followup
views=control/gfx/completion-2026-12-12/lighting/views.mjs
proof=control/gfx/followup-2026-12-13/cabin
base="$out/base/top-speed-ultra.html"
cabin="$out/cabin/top-speed-ultra.html"
fit="$out/fit/top-speed-ultra.html"
crown="$out/crown/top-speed-ultra.html"
node "$proof/lens.mjs" "$base"
node tests/cockpit-reach.mjs
node tests/projection-geometry.mjs
node tests/projection-crests.mjs
for game in "$base" "$cabin" "$crown"; do
  GAME_HTML="$game" npm test -- --only=phone '--check=the forearms from the seat on an iPhone|steering wheel centre: the arms|sleeves from the seat on a phone'
done
PROOF_DIR="$out" node "$views" "$base" before cabin
PROOF_DIR="$out" node "$views" "$cabin" after cabin
PROOF_DIR="$out" node "$views" "$crown" crown cabin
PROOF_DIR="$out" node "$views" "$cabin" cab traffic
PROOF_DIR="$out" node "$views" "$fit" fit traffic
```
