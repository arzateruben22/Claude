# Prize cars and floating cars: how finished, and Park / Get out / Drive on (scout, 2026-12-21)

Read-only scout. Nothing in the repository was changed. Build measured: `/tmp/claude-0/s/578810119474/scratchpad/look/game.html`
(main as built; the doors branch `claude/getout-doors-2026-12-21` is NOT in it). Headless Chromium, SwiftShader, 1280 x 720,
one browser at a time, on a heavily loaded machine: times are inflated.

Top graphics setting: **Ultra** (`src/game/settings.ts` `QUALITY.ultra`: shadows 4096, bloom, AO, MSAA 4, grade; the
Settings "Graphics" choice Ultra = `graphicsPatch('ultra')` -> `quality:'ultra'`). Every car builder only knows two levels,
`'high'` and `'phone'`: Ultra and High both build cars at `'high'` (`Game.revealQuality`, `PlayerCar c.quality==='high'`,
on-foot `PRESET[quality].people`). So "Ultra" has no car detail above High.

Probes (all in `/tmp/claude-0/s/578810119474/scratchpad/scout/prize-cars/`): `common.cjs` (launch, settings seed, ledger
seed), `measure.js` (in-page counter: visible meshes, triangles, materials), `stage.cjs` (showroom / collection stage),
`study.cjs` (floating studies), `park.cjs` (Park, Get out, steps, Drive on at both venues), `sheet.py` (contact sheets).
Raw numbers: `stage.json`, `study.json`, `park.json`; logs `*.log`; pictures `pics/` and `sheet-*.jpg`.

## A. Every prize car, body or car look, and every floating car

| id / name | how a player gets it | drivable? | floats? | model built in |
|---|---|---|---|---|
| `tempesta` item -> car `rossini-corsa`, **Tempesta** | After Hours Cases, Epic; guaranteed by case 4 (`TEMPESTA` `src/ultra/rules.ts:69`), earned cases included; never sold directly | yes, full garage car | no | `buildCar` (src/preview/car.ts) from `SHAPES['rossini-corsa']` (`src/preview/car-shape.ts:300`) - the same builder as the paid cars |
| `oc_vespera`, **OC Vespera** body (slot `body`, kind `collection`, `rules.ts:170`) | granted automatically once both Ultra case items `aurora_wrap` and `aurora_shift_set` are owned (`rules.ts:524`, `:653`); needs `ctx.garage` | yes, as a look on the Tempesta only (donor `rossini-corsa`, `vespera.ts:10`); same physics | no | `buildVespera(high, drive, parked)` `src/ultra/vespera.ts:132`; drive: `PlayerCar.buildCarAndCockpit` (`PlayerCar.ts:292`) + `turbineWheel`; walking pages: `parkedBody` (`atelier.ts`) from `yourCar` (`src/onfoot/lot57/lot.ts:397`) |
| `aurora_wrap`, **Aurora** (paint, Ultra case item, also direct for gems) | case Ultra tier or direct | a paint on any car | no | `applyPearl` `src/ultra/pearl.ts` |
| `oc_monarch`, **OC Monarch** (obsidian SUV study) | owner test build only (`__PRIVATE_GARAGE__` + owner mode + `#root[data-build=owner-test]`) | **no** - "neither is a drivable car ID" (`hoverStudy.ts:1`) | yes, 0.16 m (`hoverPose`) | `buildHover('oc_monarch')` `src/ultra/hoverStudy.ts`, on `TRAFFIC_SPECS.suv` (traffic shell dims) |
| `oc_halo`, **OC Halo** (silver coupe study) | owner test build only | **no** | yes, 0.16 m | `buildHover('oc_halo')`, on `TRAFFIC_SPECS.coupe` |
| `hypercar_body_kit` (project, slot `body`, 1000 gems) | listed but **not available**: `available()` (`rules.ts:186`) returns true only for `custom_plate`, `midnight_chrome` among projects | - | - | no model anywhere |
| `butterfly_doors` (project, slot `doors`) | listed, **not available** today (same reason) | - | - | no model on main; the doors branch reads it in `carDoorKind` |

No car or body comes from the pass (`cn_*` = paints and badges), the Club (`club_*` wraps), the archive (paints and
badges), the starter pack (gems + `starter_wrap` paint) or the house crates (= the same After Hours Cases).
`src/store/cosmetics.json` sells no car; the paid cars are `oc-hyper` (Founder pack) and `rossini-scarlatta` (Chad Pack).

Note on the measurement of the studies: this game.html has the study code compiled in but its `#root` has no
`data-build="owner-test"`, so `ownerTestBuild()` was false and the Collection showed no studies. I set
`document.getElementById('root').dataset.build='owner-test'` in the page (not in any file) to measure them.

## B. How finished each looks at Ultra (measured)

Showroom / collection stage (the Garage's Ultra collection uses `Game.openStudy`; the paid and stock cars `Game.openReveal`),
1280 x 720, `Game.revealState` (stage draw calls and triangles, room included) and my in-page count of the car's
visible meshes (`measure.js`):

| car | car triangles | car meshes | stage calls / triangles | clearcoat mats | parts present (mesh/material names) |
|---|---|---|---|---|---|
| OC Hypercar (paid) | **147,204** | 29 | 32 / 150,292 | 11 | paint, carbon, glass+frit, lamp, led, ledTail, tail, mirror, badge, plate, louvres, scoop, exhaustOC, interior, seatSil, tyre, rimPaint, disc, caliper, calText |
| Rovente (paid) | **158,372** | 28 | 34 / 161,918 | 11 | as above + machined rims, scoopMesh, mirrorPaint |
| Tempesta (prize car) | **123,055** | 26 | 31 / 126,569 | 11 | paint, carbon, glass, lamp, tail, exhaust, badge, word, mirror, interior, seatSil, tyre, machined, rimPaint, nut, disc, caliper |
| OC Vespera on the Tempesta | **35,114** | 21 | 29 / ~41,000 | 6 | cherry, satin, ruby, carbon, air, glass, ivory (seats), ice (lamps), tail, tyre. **No mirrors, brake discs, calipers, badge, plate, exhaust, steering wheel or dash**; seats are `cabin()` = 2 boxes a side (`coachGeometry.ts:31`); lamps are `MeshBasicMaterial` |
| OC Monarch (study) | **16,420** | 12 | 19 / 21,364 | (enamel) | obsidian, carbon, ivory seats, glass, champagne, black, warm pads, lamp, red, glow planes. No cabin beyond 2 seat boxes, no mirrors, no wheel/dash, flat rear panel |
| OC Halo (study) | **17,188** | 12 | 19 / 22,762 | (enamel) | silver, aluminium, blue rings, same as Monarch otherwise |

Pictures: `sheet-stage.jpg` (Hypercar, Rovente, Tempesta, Vespera front/rear/doors), `sheet-studies.jpg`,
`sheet-lift.jpg`; singles in `pics/stage-*.jpg`, `pics/lift-*.jpg`.

Drive scene (Free Drive, Anaheim, Ultra), Tempesta + Vespera: the Vespera drive group (`buildVespera(high,true)`) is
**22,702** triangles; the whole player car root from the chase camera 162,474 triangles / 114 meshes (includes the donor
cockpit and the donor's wheels with turbine faces). The donor exterior is hidden from outside, shown from the seat
(`PlayerCar.setOutsideView`). I did not measure the OC Hypercar's drive-scene count in this run.

Walking pages: Lot 57 `groupTris('your-car')` = **35,114** visible / 21 meshes (the parked Vespera). Vega & Vinnie's
`yourCarTris()` = 158,179 / 47 calls: that hook counts hidden meshes too, so it shows the **full donor Tempesta is still
built and kept hidden under the Vespera** (about 123k triangles of geometry uploaded for nothing; `yourCar` ->
`buildCar` then `parkedBody` -> `replaceExterior` hides it).

Where a prize car falls back:
- **Garage car card / menu car pictures / showroom**: `buildReveal`, `dressStage`, `showroomStill` never call
  `fitted()` / `parkedBody` (Game.ts uses `fitted` only at :2065 for the drive car). With the Vespera equipped, the
  garage card and menu pictures show the **stock yellow Tempesta**; only the Ultra collection's own stage shows the body.
- **Case-opening reveal** (`src/ultra/Rewards.tsx:363`): shows only the case art webp (`opened`/`closed`) and the rarity;
  **no 3D car at all**, the Tempesta included.
- **Cockpit**: driving the Vespera you sit in the **donor Tempesta's cockpit** (R wheel, Tempesta gauges, Tempesta
  A-pillars and mirrors, recoloured by `cabinPalette`), while from outside (showroom, walking pages) the cabin is two
  ivory box seats with no wheel or dash. Inside and outside disagree (`pics/lot57-road-cockpit.jpg` vs
  `pics/stoppage-parked-close.jpg`).
- **Floating studies**: built on traffic shell dimensions (`TRAFFIC_SPECS`), about 1/9 of the Hypercar's triangles.

## C. What looks less finished (read from my pictures)

1. Floating studies (`sheet-studies.jpg`): boxy slab sides, flat black rear with a single red loop and two dots
   (Monarch, Halo rear), thin pillar lines with empty-looking roofs, two box seats, no mirrors, no detail under the
   body (just four flat pads / rings), glows read as smudges on the turntable. Far below the Hypercar beside it.
2. Vespera (`sheet-stage.jpg`): no door mirrors, nothing behind the turbine wheels (no discs or calipers), no badge or
   plate, rear is two round pods in a flat panel, cabin is box seats with no wheel/dash (doors view), tall bubble
   canopy with very thin pillars. Paint and the ice lamp line read well.
3. Garage card shows the stock Tempesta even with the Vespera equipped (code-read; picture not taken).
4. Case reveal has no car.
5. Cockpit mismatch above.

On the road the Vespera looks consistent from the chase camera (`pics/lot57-road-chase.jpg`, `pics/stoppage-road-chase.jpg`).
A close low angle on the road was not taken (no free camera hook used); the walking page's ground-level shots
(`pics/lot57-parked-ground.jpg`, `pics/stoppage-parked-ground.jpg`) stand in for it.

## D. Park, Get out, a few steps, Drive on (OC Vespera on the Tempesta, Ultra)

How the body was equipped: the sandbox ledger `localStorage['oc.ultra.sandbox.v1']` seeded with
`owned: [aurora_wrap, aurora_shift_set, oc_vespera, tempesta], equipped: {body:'oc_vespera'}` (the game's own Ultra state,
read by `ultraSlot('body')`); owner mode with `localStorage['tsu.ownerCar']='rossini-corsa'`; and
`__game.profile.p.vehicles.push('rossini-corsa')` so `fitted(..., earned)` is true in the drive scene. Then Free Drive in
Anaheim, `placeCar` on link 880 (Lot 57) / 745 (Vega & Vinnie's) as `tests/anaheim-park.mjs` does, brake, Park, Get out,
`__onfoot.walk(0,1,1.5)`, tap Car, `sim(90)`, Drive.

| | Lot 57 (Diamond Boulevard) | Vega & Vinnie's (stoppage) |
|---|---|---|
| strip (11 frames) | `sheet-lot57-strip.jpg` | `sheet-stoppage-strip.jpg` |
| walking page shows the same body | **yes** (Vespera, 35,114 visible tris) | **yes** (picture) |
| butterfly doors open | **no** on main: the parked build is `buildVespera(high,false,parked=true)`, which merges the door leaves into the body with no hinges (`vespera.ts:148-150`), so nothing can open | no, same |
| character beside the door | walk spawn 1.8 m from the stall centre at the driver's door point (`door` -0.6, -1.77 from stall); first person, so not visible | spawn = door point (`yourCar().spawn == door`) |
| parked car gap to ground | tyre torus centre y = A.r 0.345, outer radius 0.292+0.053 = 0.345: **0.000 m by code**; contact shadow present (`contact-shadow` kept by `replaceExterior`, probe hit at y 0.012) | same build; picture shows tyres on the ground and a shadow |
| look swap at the hand-over | none seen: Vespera in the drive frames and in the walking frames; the parked lamps go dark? **No**: `yourCar`'s lamp-off pass only dims materials with an `emissiveMap`; the Vespera's `led()` lamps are `MeshBasicMaterial`, so its ice and tail lamps stay lit while parked (code-read; visible lit in `pics/lot57-parked-ground.jpg`) | same |
| Drive on brings the body back | **yes** (`vespera:true, visible:true`, 22,702 tris after return, both venues) | yes |
| other | Get out passes through a frame looking straight down at the asphalt (`lot57-s04`, `stoppage-s03`): the crossing's pitch on main; the doors branch reworks this, not re-reviewed | same |

What the doors branch (`2669d548d`, read-only) does NOT cover for prize bodies and floating cars:
- `carDoorKind` returns `'butterfly'` for the Vespera, and `yourCar` calls `addCarDoor(g, car, kind, quality)`. That leaf is
  built from the **donor's** outline (`doorOutline('rossini-corsa')`, `car-shape.ts` numbers) in the donor's mirror paint
  material (`g.userData.materials`), while the visible body is the Vespera whose own door is welded shut (parked=true).
  Expect a Tempesta-shaped leaf in Tempesta paint lifting off a cherry Vespera whose own door stays in place, and the
  hinge at the Tempesta A-pillar, not the Vespera's `BUCK[0]` -0.781 hinge. Not verified in pictures (that branch is not
  built here); a builder should check it first.
- In the drive scene the Vespera body is `buildVespera(high, drive=true)`: also no hinges, so the drive-side door at Get
  out is likewise the donor leaf.
- Nothing for a floating car (no drivable floating car exists).
- Parked lamps of coach-built bodies (MeshBasic) are not dimmed.

## E. Floating cars: what it would take (plan)

Hard rule: a floating body is a **look on an existing chassis** (like the Vespera on its donor): same `CarSpec` in
`src/game/cars.ts`, same physics, speed, grip, collision box; nothing about power is sold or earned.

1. **Item and fitting.** Add `oc_monarch` / `oc_halo` (or new ids) as `slot:'body'` items in `rules.ts` with a fixed donor
   each (e.g. Halo -> `rossini-gt` coupe, Monarch -> a car of similar wheelbase); generalise `fitted()` /
   `isAppearance()` / `watchBodywork()` in `atelier.ts` from the single `VESPERA`/`DONOR` pair to a table
   `{body, donor, build}`. Remove the `__PRIVATE_GARAGE__` fold only when the model passes the checks below.
2. **Model.** Rebuild `buildHover` in the donor's coordinates (as `vespera.ts` uses `shapeFor(DONOR)`), not
   `TRAFFIC_SPECS`. Needs: a real cabin (seats from the donor `Cockpit` or a full coach cabin with wheel and dash, so
   inside and outside match), mirrors or camera pods, lit front/rear signatures with separate brake/indicator/reverse
   (`lamps()` like `buildVespera`), an underbody with thrusters (emissive rings in a recessed housing, vanes), door or
   canopy leaves on real hinges, badges/plate, clearcoat enamel, and a `drive` and `parked` variant. Wheels: hide
   the donor wheels' meshes from outside (keep the `steer`/`spin` groups for physics and suspension readout).
3. **Drive pose** (`PlayerCar`): body group offset +0.16..0.22 m over the donor's ride height; soft bob
   (0.01-0.015 m at ~0.6 Hz, off with reduced motion); pitch and roll taken from the sprung `body` group (already
   driven by the chassis) scaled 0.6; no wheels on the road; a ground shadow (the existing `contact-shadow` stays on
   the ground, not lifted) plus the additive glow plane from `buildHover` (`ground` group) parented to `root`, not
   `body`. Thruster glow intensity follows throttle.
4. **Park** (`Game` park step, `PlayerCar`): over ~1.0 s ease the hover offset to the skid height (body underside
   0.02-0.04 m above the road, small skids or the pads touching), glow fades to 0, lamps dim to the parked level;
   reverse on Drive on.
5. **Get out**: canopy or door opens on the crossing's timeline (the doors branch's `CabinStep` / `car-doors.ts` API:
   add a `DoorKind` 'canopy' and let a coach body supply its own leaf instead of `addCarDoor`'s donor outline); the
   driver steps out at ground level (floor is low after the settle, so no step-down).
6. **Drive on**: door/canopy closes, lights come up, body lifts to hover over ~1.2 s (reuse `hoverPose` easing,
   `LIFT_MS` 1400), then control returns.
7. **Walking pages** (`yourCar` in `src/onfoot/lot57/lot.ts`, used by both venues): build the parked variant
   (settled, glow off, lamps off) **without** building the donor exterior first; expose its door/canopy to
   `engine/car-door-walk.ts`; collider box as the donor's.
8. **Parked beside ordinary cars**: settled height equal to a sports car's sill line, shadow at full strength, no glow,
   small status light; lamp-off must work for `MeshBasic` lamps (swap colour, not `emissiveIntensity`).
9. **Showroom / menus / case reveal**: route `dressStage` / `showroomStill` through the same body table so the garage
   card and menu pictures show the equipped body.
10. **Budget** (see below) and the checks in F.

Triangle budget: the phone measurement in `ios-app/PERF.md` (from `tests/phone-budget.mjs`, which only measures and has
no pass/fail limits) is 563k triangles / 404 calls at the menu and 804k / 379 calls in a Pursuit run, whole scene.
The paid cars are 147-158k at 'high'. Proposal: floating body at 'high' 90-150k triangles and <= 30 draw calls (within
-40%..+0% of the Hypercar), at 'phone' <= 45k triangles and <= 18 calls (the lot's phone car is about 34k after its
cheap wheels: "about 28k of the car's 62k", `lot.ts:381`). The two thruster glow planes and shadow add 2-6 calls.

## F. Findings, ranked by visibility to a player

### OC Vespera (prize body on the Tempesta)
| rank | what is missing vs the paid cars | where | proposal |
|---|---|---|---|
| 1 | Garage car card and menu pictures show the stock Tempesta, not the equipped Vespera | `Game.dressStage` / `showroomStill` / `buildReveal` never consult `fitted()` | apply `parkedBody`-style replacement (non-parked variant) in `dressStage` when `fitted(car)` is the Vespera; key stills by body |
| 2 | Cabin from outside is two box seats, no wheel or dash; from inside it is the Tempesta's cockpit | `buildVespera` `cabin(k,'coupe')` (`coachGeometry.ts:31`) vs `PlayerCar` interior | parked/showroom: reuse the donor `Cockpit` mesh with `cabinPalette` (as the drive scene does) instead of `cabin()` |
| 3 | No door mirrors | `buildVespera` / `sculpt` | add mirror pods on the door leaf (they ride with the butterfly) |
| 4 | Nothing behind the turbine wheels: no discs, calipers | `buildVespera` `!drive` wheel block (`vespera.ts:153-158`) | reuse `addWheel` disc+caliper kit behind `turbine` |
| 5 | 35k triangles vs 123-158k; skins at `high?40:23` tessellation | `sculpt` `n` | raise skin tessellation at 'high' (e.g. 64), add panel gaps, badge, plate (`fitPlate` hook), exhaust/diffuser detail; target 100-140k |
| 6 | Lamps are `MeshBasicMaterial`, stay lit when parked | `coachGeometry.led`, `lot.ts` lamp-off pass | lamp-off by material list for coach bodies; consider emissive standard mats for bloom control |
| 7 | Butterfly doors cannot open when parked (no hinges at parked=true / drive=true) | `buildVespera` `drive||parked` branch | always build hinge groups; give `car-doors.ts` a hook to use the body's own leaf |
| 8 | Full donor built and hidden under it on walking pages | `yourCar` -> `buildCar` + `replaceExterior` | skip the donor exterior build when a coach body is fitted |

### Tempesta (prize car)
Built by the same `buildCar` as the paid cars, 123k triangles, full parts list incl. cabin, mirrors, brakes, exhaust,
badges. Gaps vs the paid cars are smaller: no lit LED strip material (`led`/`ledTail` absent; lamps `lamp`/`tail`), fewer
triangles (paint 41.7k vs 56-70k). Visible gaps: (1) case reveal shows no car (`Rewards.tsx:363`): add a showroom
still of the won car in the reveal; (2) consider an LED signature pass like the Hypercar's.

### OC Monarch / OC Halo (floating studies)
| rank | gap | where | proposal |
|---|---|---|---|
| 1 | 16-17k triangles, traffic-shell proportions, slab sides | `buildHover`, `TRAFFIC_SPECS` | rebuild on a donor's `shapeFor` (plan E2) |
| 2 | Flat black rear with one red loop | `buildHover` rear block | real tail lamps, diffuser, thruster nozzles |
| 3 | Box seats, no wheel/dash, no mirrors | `cabin()` | donor cockpit |
| 4 | Underside is four flat pads/rings and glow planes | `buildHover` pads, `ground` | recessed thruster housings, vanes, emissive cores |
| 5 | Not drivable, no Park / Get out / Drive on | - | plan E |

### Park / Get out / Drive on gaps per car
- Tempesta stock: an ordinary garage car; covered by the doors branch like the Rossini GT (not re-measured here).
- Vespera: body consistent across all hand-offs at both venues (measured); doors don't open on main; on the doors branch
  the opening leaf is the donor's (code-read risk); parked lamps stay lit; full donor hidden underneath.
- Floating studies: no sequence exists.

### Checks a builder should add
- At Ultra/'high', for each prize car and body: parts list includes cabin seats + steering wheel + dash, door mirrors,
  brake discs (or thruster housings for floating), lit front and rear lamps; triangles within -40%..+10% of the OC
  Hypercar's (147k today).
- Garage card / `showroomStill` with the Vespera equipped renders the Vespera (mesh name `oc_vespera` visible).
- Walking page (`groupTris('your-car')` / `yourCarTris` counting visible meshes only) shows the equipped body; hidden
  donor geometry = 0.
- With a butterfly body, at Get out the opening leaf belongs to the body (`left-butterfly` under the body group), its
  hinge within 0.05 m of the body's hinge point, and no second door leaf visible.
- Parked lamps: every emissive or MeshBasic lamp of the parked car at the parked level.
- Floating body: parked gap body underside to ground <= 0.04 m; drive hover 0.14-0.22 m; lift on Drive on completes in
  <= 1.5 s; shadow present while hovering.
- A body's top speed, acceleration, grip and collision box equal its donor's exactly (`cars.ts` spec identical; a
  fastForward run gives identical `phys` traces with and without the body).

## What I could not verify
- The OC Hypercar's and Rovente's drive-scene triangle counts and their Park sequences (not run; time).
- A close low angle on the road for the Vespera (no free-camera shot taken); the walking page's ground shots stand in.
- The doors branch with prize bodies (not built here): the donor-leaf-on-Vespera problem is from reading the code only.
- The garage car card with the Vespera equipped (code-read, no picture).
- Underbody gap from a measurement: the on-foot `probe` raycast returns only the first six hits, all above the
  underside; the 0.000 m tyre gap is from the code (A.r 0.345 = tyre outer radius 0.345).
- Timings: software rendering on a loaded machine; Lot 57 sequence took 6.4 min, Vega & Vinnie's 7.9 min of wall time.
- Retro (Low) look of the prize cars was not measured (the task asked for the top setting).
