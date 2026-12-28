# Brief: the Rovente's front, more exotic and aggressive (owner, December 27, 2026)

**The owner** (7:29 PM PT, with a picture of the parked Rovente from the front, cut from the before and now picture of v118; `owner-refs/images/rovente-front-2026-12-27/rovente-front-parked-v118.jpg`):
"Front needs too look more exotic and agressive"

**What is wrong today.** From the front the car is one smooth red bar of soap: no sharp line anywhere, two small square lamps high on the fenders, a low black slot nobody sees. The back (December 26:
`owner-refs/images/rovente-2026-12-26/target-back.jpg`, built in `src/preview/rovente-tail.ts`) has all the drama: red blades round a dark open middle, three glowing arrows each side set deep in a slot, black honeycomb,
claw fins, a thin gold line. **The front must answer that back: one car, dangerous from both ends.** This replaces the front of the December 1 brief (`rovente-front-rear-2026-12-01.md`).

## Three fronts, three machines. The strongest goes in the game

At phone size, from the front three-quarter, each must read in half a second: **a dark open mouth, an angry light signature, sharp blades.**

- **A, "Fangs": the back's own language, mirrored.** Each side a deep dark slot between two sharp red blades that run from the fender's outer edge down and inward to the nose; in it three white-hot arrows pointing to the middle, and
  one thin bright brow line above them: an angry stare. Below, a huge dark intake with black honeycomb. From the upper blade's inner end a red fang drops to the splitter. The nose is a low sharp V beak with a crease up the hood to the
  windscreen and the gold "R" on it. A stepped carbon splitter, higher in the middle, a gold line on its edge, three claw fins each side. Two deep vents with slats in the hood.
- **B, "Open nose": a race car for the road.** A slim high beak floats over a full-width carbon wing; the air goes in under it and out through two big dark openings in the hood. The fenders stand free as two tall sharp pods with louvres on
  top. Lamps: one tall slim blade of light on each pod's leading edge, hooked inward at the bottom like a claw, three small arrows stacked beside it. End plates, two dive planes each side, the gold line on the wing.
- **C, "Predator": long, low, half-closed eyes.** One knife-sharp crease runs from the beak over the lamp and the fender's peak to the mirror. Lamps: two very thin white lines in a black wedge that sweeps far back along the fender. One
  full-width dark mouth with honeycomb, its corners drawn down to points, split by a painted keel, a gold line on its lower lip. Five gill slashes behind each lamp, three louvres over each front wheel.

These are directions, not drawings: go further where it looks better. Bold beats careful. If a line is soft, make it sharp; if an opening is grey, make it deep and black.

## Rules (all three)

- **Looks only.** Speed, handling, weight, hit box and price do not change (`src/game/cars.ts`, `Physics.ts`: untouched).
- **It must not look like the OC Hypercar** (blue blade lamps, a three-part bladed intake) **or any real car.** Our own round gold "R" is the only badge.
- The Rovente is `rossini-scarlatta` in the code (never rename). Shape: `SCARLATTA` in `src/preview/car-shape.ts`, built on `HYPER`. Body: `src/preview/car-body.ts` (nose, `buildExtras`, `headBlocks`, `faceIntakes`, `splitter`).
  Lamps and decals: `car-tex.ts`, `car.ts`. The game's switches: `src/game/vehicle/PlayerCar.ts` (`SWITCHED_LAMPS`, `beams`). Put the new front in its own file, `src/preview/rovente-nose.ts`, the way `rovente-tail.ts` holds the back.
- **Every other car stays exactly as it is.** Prove it: triangle count, bounds and a hash of the vertices of all other cars, before and after.
- Budget (`src/preview/spec.ts`): 300,000 triangles and 60 draw calls at high. Today the car has 290,817 and 38. The old front's parts go out, so there is room. Do not raise a budget.
- **No new material, light or shader** (it would stutter in the game: `tests/no-new-programs.mjs`): use the keys that are there (paint, carbon, trim, rubber, mesh, the gold strip, the lamp).
- It must hold in every paint (red, white, black, blue), by day and at night with the lamps on, on Ultra and on Retro Low (the phone level), driving and parked.
- The headlamps, turn signals and the light beams start at the new lamps. The butterfly doors, the mirrors and the wheels at full lock touch nothing.
- **The view from the driver's seat must not get worse:** nothing new may cover the road.
- Leave `src/preview/hands-*.ts`, `src/onfoot/blocky`, `src/game/pursuit`, the HUD and the pictures of the car in the menus alone (the pictures are made again once the front is chosen).
- Do not edit `PROJECT_OC_PROGRESS.md`, `PROJECT_OC_HANDOFF.md` or `owner-refs/`. No names, emails, keys or account details in the repo (it is public). Never touch `main` or anything outside `top-speed-ultra/`.

## How to look at it (about 13 seconds a picture)

`node tools/preview-shoot.mjs src/preview/test-car.ts <out.png> --size=1280x720 --query="view=<v>&car=rossini-scarlatta&q=high&time=day&world=0"` with `v` = `hero` (front three-quarter), `front` (add `&cy=1.0`), `side`, `top-full` (900x1600);
at night `&time=night&lit=1&head=night`; the phone level `q=phone`. The game's own picture comes last: parked at Vega & Vinnie's at night on Retro Low, the same spot as the owner's picture, and driving.

## What to hand in

1. **By 8:35 PM PT: the first version.** One comparison picture: today's front beside yours, `hero`, `front`, and `hero` at night with the lamps on, in red; plus a small one at phone size. Commit it with the code on your own branch, push, and send
   the main chat the hash and three plain lines: what is strong, what is weak, what is next. A rough but bold version on time beats a finished one late.
2. Then keep improving without waiting: the weakest thing first, looking at every picture yourself.
3. The chosen one is finished: the other paints, Retro Low, Ultra, night, the seat, the proofs above, `npx tsc --noEmit`, `npm run build` and the tests `no-new-programs`, `getout-doors --car=rossini-scarlatta`, `regression --only=boot,scarlatta,render,store`.

## Second round (owner, 8:33 PM PT, after seeing today's front beside "Fangs"): "But don't make the front look too similar from the OC hypercar"

Both cars side by side in the same red, seen from the front, parked, from above and at night, shared four things. These four belong to the OC Hypercar from now on; the Rovente has none of them:

| The OC Hypercar's | What the Rovente has instead |
| --- | --- |
| one slanted line of light on each side, from the outer top down to the nose | three glowing arrows a side, alone and big, like the ones at its own back; a hard eyelid in the car's paint over them, never lit |
| slatted vents in the hood | two smooth black teardrop nostrils in the fold of the hood |
| thin black upright blades in the mouth | curved claws in the car's paint, wide at the root, hanging down like the back's |
| a flat plate over the whole width with a glowing edge | the middle of the mouth open down to the ground, a carbon winglet with a sharp point under each side opening; the gold line runs round the middle mouth as it runs round the arch at the back |

Stays: the folded hood with its two ridges, the beak with the gold R, the fangs, the slashes in the cheek, the black wedge from the lamp over the fender, the roof scoop and the red mirrors (both from the owner's own picture of December 1), the back exactly as it is.

How it is judged: the two cars side by side in the SAME paint (red, then white), from the front, parked, from above and at night, small (320 pixels wide). Someone who has never seen them tells them apart at once, and the Rovente still looks like the more dangerous one. No picture of this
front goes to the owner without the OC Hypercar beside it.
