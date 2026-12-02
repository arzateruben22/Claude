# Brief: the Rovente's new front and rear (owner, 2026-12-01)

**The owner:** asked for a PDF to give ChatGPT "to make different type of model for the front and back as i dont want
it lloking similar to the oc hyper car" (`control/rovente-brief/`), then sent back the result,
`owner-refs/images/rovente-2026-12-01/rovente-front-rear-redesign.webp`, and "keep rednering everything". Build that
front and rear on the Rovente in the game. The decisions file has the look in words ("The Rovente's new front and
rear").

## The car in the code

- The Rovente's id is `rossini-scarlatta` (renamed for players on 2026-12-01; ids stay). Its shape is
  `src/preview/car-shape.ts` (`SCARLATTA`, built on `HYPER` with `...HYPER`, and `liftNose(SCARLATTA, 0.02)`), its body
  `src/preview/car-body.ts` (`bodyFor`, `buildBody`, `buildExtras`: the front intake, splitter, canards, the tail's
  mesh panel and light bar, the diffuser's strakes), lamps and decals in `src/preview/car-tex.ts` and `car.ts`, and
  in the game `src/game/vehicle/PlayerCar.ts` (the lamps it switches: brake, turn signals, reversing, headlamps).
- **The OC Hypercar shares `HYPER`: it must not change at all.** Gate every change to the Rovente. Prove it: the
  hypercar's renders before and after are the same, and its geometry's triangle count and bounds are unchanged.
- Our own brands only: the round "R" badge is ours; no real maker's shapes copied. The sheet is ChatGPT's picture of
  our own design.

## What to build (front)

- The nose: smooth and rounded with a raised centre, no blue blade lamps, no canards, no three-part bladed intake.
- Headlamps: a dark rounded housing each side with two stacked warm-white rectangular blocks, emissive (they light
  at night as the game's headlamps do, and bloom on High and Ultra).
- The round gold "R" badge on the nose.
- The lower: sharp faceted black intakes angled in a V, and a thin carbon splitter with a gold edge line.

## What to build (rear)

- A smooth tail: no wing, no mesh panel, no full-width light bar.
- A slim lamp band each side with three red chevrons (">>>" left, "<<<" right): the tail lamps, which brighten as
  brake lamps (`SWITCHED_LAMPS` and the tail's brake level, as the game does today).
- A small gold "R" in the middle; a black lower with twin oval exhausts in the centre; a plain, low diffuser.

## Keep

The side, the canopy and roof scoop, the mirrors, the wheels and calipers, the paint, the collision box, the seat
view (its cabin, wheel and the hands' check: the `scarlatta` group's "the hands hold the rim and are not sunk into
it" must stay passing).

## How to check

- Renders with `node tools/preview-shoot.mjs src/preview/test-car.ts <out.png> --size=1600x900
  --query="view=<v>&car=rossini-scarlatta&q=high&time=day&world=0"` for `hero`, `rear34`, `front` (`&cy=1.0`),
  `back-ortho` (`&cy=1.0`), `side`, `top-full` (900x1600), and the same at `q=phone`; and `&time=night&lit=1&head=night`
  for the lamps. Put each next to the owner's sheet (same view) in one comparison image per view.
- In the game on a phone (390 x 844, DPR 2): the chase camera from behind at speed (Free Drive, the Rovente via owner
  mode or the pack's TEST switch), by day and at night with the brake lamps on; and the garage card.
- The car's triangle and draw-call budgets (`src/preview/spec.ts`; the game's phone and high levels); report the
  Rovente's numbers before and after at both qualities.
- `npx tsc --noEmit` and `-p tsconfig.game.json`; `npm run build` (one owner-test mark); on a frozen copy
  `--only=boot,scarlatta,render,cast-pack,store` (and `phone --check=garage`). Report counts and failures verbatim,
  and which failures also happen on the build before your change.

## Where

Branch `claude/rovente-front-rear`, cut from `claude/pursuit-one`. Notes and the comparison images in
`control/rovente-front-rear/`. A log entry at the end of `PROJECT_OC_PROGRESS.md` (Pacific times). Do not publish.
