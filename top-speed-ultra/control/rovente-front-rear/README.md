# The Rovente's new front and rear (2026-12-01, built 2026-12-01 evening PT)

The owner sent back the sheet made from the design brief (`owner-refs/images/rovente-2026-12-01/rovente-front-rear-redesign.webp`,
"keep rednering everything"); the build brief is `owner-refs/briefs/rovente-front-rear-2026-12-01.md`. This is that front and
rear on the Rovente (`rossini-scarlatta`) in the code-built body, on branch `claude/rovente-front-rear` (cut from
`claude/pursuit-one` at 1d58484). The OC Hypercar, which shares the `HYPER` shape, is unchanged to the bit.

## What changed (file and function)

All of it is gated to the Rovente: new optional `ShapeParams` that only `SCARLATTA` sets, so every other car builds
exactly as before (proved below).

- **`src/preview/car-shape.ts`, `SCARLATTA`** (and new optional params on `ShapeParams`: `noseDome`, `headBlocks`,
  `faceIntakes`, `chevrons`, `tailLower`, `noseBadge`, `goldBadge`; `headStyle: 'block'`, `tailStyle: 'rovente'`,
  `exhaust: 'oval'`). Out: the second pass's pointed wedge nose (`noseV` 0.30 m), its creased `bonnetWedge`, the blue
  blade lamps, the carbon pylons and gold fin stacks, the corner intakes, the splitter's step and tall fences, the tail
  recess with its mesh, the red light line and the tall gold-finned diffuser. In: the nose's centre raised as a rounded
  ridge (`noseDome`), the fender pods further forward (`noseV` 0.12 m) and standing up sooner off the nose (`FH`), the
  lower nose red (`lowCarbon` [0, 0.38]: the haunches' carbon stays), the face's intakes, a thinner splitter, the plain
  tail. `skinT` back from 68 to 48 points across the top (68 was for the wedge's creases).
- **`src/preview/car-body.ts`, `makeBody`**: `deck()` adds the `noseDome` ridge; `recessAt()` sets the face back
  `faceIntakes.depth` inside each intake quad (`inIntake`); `holds()` / `frontAt()` / `frontSkin()` find the nose's skin
  seen from straight ahead (a point and its normal, before the warp), for the lamps and the badge; `shutLines()` draws the
  nose's lip as a crease; the nose's cap is paint when `lowCarbon[0]` is 0.
- **`buildExtras`**: the `headBlocks` branch (a gloss-black housing laid on each pod's front as a fan of rings, two
  warm-white blocks in the `lamp` material 3 mm over it, the turn signal under them, `beamAt` from the right upper
  block); the `tailStyle 'rovente'` branch (a smoked lens each side, three chevrons a side as LED lines in the `tail`
  material, the turn signal down each lens's outer end, a brake haze over each lens, the gold R); the reversing lamps in
  the black lower; the `oval` tips (in `chrome`); the nose badge on the nose's front (`noseBadge`); no mouth outline on
  the Rovente's diffuser; no fences when `splitterFence` is [0, 0]. `lampTex('head', 'block')`: the blocks' warm-white map.
- **`src/preview/car.ts`, `carMaterials`**: the Rovente's `tail` is an LED material of its own red (`M.led`, so a
  chevron keeps at least 1.25 px of width on a phone at the chase camera) with `userData.levels` (high 2.2 / 6.5 on the
  brakes, phone 1.5 / 4.8), which PlayerCar already reads; the brake haze material for `chevrons`; an `emblem` material
  (gold ring and R, `car-tex.ts goldBadgeTex`) for the nose and tail badges, so the wheels' centre caps keep their
  `badge`. `buildCar` keeps the `tail` LED's minimum width (`ledScreen`).
- **`src/game/vehicle/PlayerCar.ts`, `buildCarAndCockpit`**: the headlamp beams' cool Founder Ice cast is now only for
  blade lamps (`headStyle === 'blade'`); the Rovente's beams are the warm white of its blocks. The hypercar's are as before.
- **The lamps in the game.** Headlamps: the blocks are the `lamp` material (2.4 by day, 5.4 at night,
  `PlayerCar.setHeadlights`), the beams start from the right upper block. Brake lamps: the chevrons are the `tail`
  material, taken to its brake level by `PlayerCar.update` when braking, and the `brakeGlow` haze (one of
  `SWITCHED_LAMPS`) shows over each lens. Turn signals (`sigL`, `sigR`): an amber line under each headlamp's blocks and
  down each tail lens's outer end. Reversing lamps (`reverse`): a slim lens each side of the tips in the black lower.
- Kept: the side (the flank's channel, gills, pinstripes, skirts), the canopy and roof scoop, the mirrors, the wheels
  and calipers (their geometry and `badge` caps), the paint, the collision box (the physics' `SPEC.halfL / halfW`, not
  the mesh), the cabin and the seat view.
- **New tools**: `src/preview/test-car-geo.ts` (each car's built geometry as numbers: meshes, triangles, bounds and a
  hash of every vertex and index); `control/rovente-front-rear/phone-frames.mjs` (the game frames below); a `scarlatta`
  suite check for the new lamps (`tests/regression.mjs`).
