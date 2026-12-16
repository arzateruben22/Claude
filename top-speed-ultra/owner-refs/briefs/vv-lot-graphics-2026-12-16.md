# Brief: the Vega & Vinnie's parking lot, graphics (owner, 2026-12-16 ~5:10 AM PT)

**Owner's words:** "Keep rendering the outside parking lot for Vega and vinnies too" (DECISIONS.md, same morning).
Earlier lot asks, still in force: 2026-12-08 "Render the outside cars too and make them look more hd and crisp and
reduce the parking lot size by 30%" (ref `images/vv-lot-hd-2026-12-08/lot-cars-blocky-phone.png`); 2026-12-09 "keep
rendering the graphics in the parking lot there too"; the bar's front ref `images/vv-front-2026-12-08/`.

## Scope

The lot outside Vega & Vinnie's, on foot and from the car:
- **On foot** (the bar page, `src/onfoot/venues/sportsbar/`: `lot.ts`, `parked.ts`, `outside.ts`, `lotfolk.ts`,
  `surfaces.ts`, `tex.ts`, `mats.ts`, the exterior of `house.ts` facing the lot, `street-culling.ts`, `lod.ts`;
  shared `src/onfoot/engine/lot.ts`): asphalt and its wear, stall lines and the accessible stalls, curbs, wheel stops,
  planters and trees, light poles and their pools at night, the back door and walls, signage, the parked cars as the
  lot draws them, the people walking it, the strip-mall backdrop.
- **From the car** (Anaheim streets, `src/game/anaheim/VenueLots.ts`, `ParkingCourt.ts`, `Forecourts.ts`): the same
  lot as you drive in and park, so the two views agree.
- Day (Sun 12:30), sunset and a busy Saturday night (21:00); Low, HD and Ultra on the bar page; Retro Low and Ultra in
  the driving game. Phone 393 x 852 first, then 1440 wide.

## Out of bounds

Car models (`src/preview/`, `src/game/render/style.ts`, `PlayerCar.ts`) and the garage reveal (`Game.ts`): cars round 2
is changing them on other branches. The bar's inside, the people builder, the store, prices, UI. No real brands. The
lot keeps the owner's 30 % smaller size and its two doors.

## Method and limits

`owner-refs/briefs/graphics-passes-2026-12-01.md`: audit first (ranked), fix from the top, a before/after pair and the
cost for each. Tools: `tests/vv-lot-shoot.mjs` (lot, overhead, night, car, front/rear, third views; build the bar page
with `npx vite build --config src/onfoot/vite.sportsbar.config.ts`). Limits: `node tests/sportsbar-s4.mjs
--only=budgets --presets=low,hd --page=<bar build>` stays 16 of 16 (the bar's Low frame within 150 draw calls and
250k triangles); `tests/venue-batches.mjs`; `tests/sportsbar.mjs --only=cars`; the driving side
`tests/anaheim-park.mjs` (both venues, `--staged`) and `tests/regression.mjs --only=venues`; iPhone memory: the
on-foot step peak (296 MiB) must not rise.

## Where

Branch `claude/vv-lot-2026-12-16` from `claude/pursuit-one`; notes and pairs in `control/gfx/vv-lot-2026-12-16/`.
Merged and published only after review and QC.
