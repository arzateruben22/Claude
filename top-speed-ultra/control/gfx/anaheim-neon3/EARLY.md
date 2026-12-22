# Anaheim neon pass 3: early look (items 1 and 2)

Written 2026-12-21, about 09:15 PT. Brief: `owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md`.
Branch `claude/anaheim-neon3-2026-12-21` (local only), commit **17765e00d** (items 1 and 2: street kit, people, parked cars).
The pass continues after this note; `README.md` has the final state.

## What is in

- **Item 1, the street kit** (`src/game/anaheim/Kit.ts`, `KitRules.ts`). Four instanced families: blocks, awnings, people and parked cars.
  - Shop fronts get pilasters, head ledges, deep doors with reveals, sills, and per-bay striped awnings.
  - Signs and walls get lightboxes on brackets, blade-sign housings and roof-sign scaffolds.
  - Industrial fronts get roller doors and strip lights.
  - Flats and hotels get floor ledges, cornices, AC units, balconies and downpipes.
  - Roofs get plant: condensers, tanks and masts.
- **Item 2, street life** (`src/game/anaheim/Crowd.ts`, `KitRules.ts` `streetLife`).
  - Blocky people walk, idle, talk in pairs, use a phone or wait. They carry umbrellas in rain, most go in when it rains, and they stand still with reduced motion.
  - Parked cars stand in 3 of 4 lot bays.
  - Lots get fences and lamps on their street frontage.
- **Clearance.** Nothing stands within 0.5 m of a paved width (0.6 m for people), inside a building or on a venue (Vega & Vinnie's, Lot 57 / Diamond, the ballpark). The node test `tests/anaheim-neon3.mjs` checks every record of all 1,162 tiles (PASS).

## Budgets (the four memory tests, on the build of 17765e00d)

| Test | Result | Log |
| --- | --- | --- |
| `node tests/anaheim-budget.mjs dist/top-speed-ultra.html` | PASS. Ultra 223.3 MB (peak 223.3), Retro 102.4 MB. Busiest tile window 5,049,626 bytes (5.05 MB, under 12). | `logs/early-budget.log` |
| `... --night` | PASS. Ultra 226.2 MB, Retro 102.8 MB. | `logs/early-budget-night.log` |
| `node tests/anaheim-overlap-budget.mjs dist/top-speed-ultra.html` | PASS. Phone Ultra freeway overlap peak **266.6 MB** (assert 350, brief target 325). Retro 103.7 MB. | `logs/early-overlap.log` |
| `node tests/phone-budget.mjs dist/top-speed-ultra.html` (Retro Low phone) | Exit 0, no page errors. GPU model 102 MB (peak 115.2); in Pursuit 95.5 MB (peak 130). | `logs/early-phone.log` |

## Frames (1280x720), against START

Frames are in `early/`; the matching START frames are in `start/`. The kit's visible record counts are blocks / awnings / people / parked.

| Frame | Calls (START → now) | Triangles (START → now) | Kit records |
| --- | --- | --- | --- |
| `early-lincoln-night-ultra.jpg` | 319 → 328 (+9) | 717,654 → 740,000 (+3.1 %) | 950 / 87 / 100 / 2 |
| `early-side-night-ultra.jpg` | 316 → 325 (+9) | 708,093 → 776,453 (+9.7 %) | 1,616 / 110 / 22 / 2 |
| `early-lincoln-day-ultra.jpg` | 312 → 321 (+9) | 691,395 → 749,001 (+8.3 %) | 950 / 87 / 100 / 2 |
| `early-plaza-night-rain-ultra.jpg` | 311 → 320 (+9) | 709,141 → 741,147 (+4.5 %) | 407 / 32 / 79 / 0 |
| `early-side-night-retro.jpg` | 173 → 179 (+6) | 269,327 → 290,737 (+7.9 %) | 718 / 67 / 9 / 2 |
| `early-lincoln-day-retro.jpg` | 168 → 174 (+6) | 268,638 → 251,122 (−6.5 %: the kit's awnings replace the old canopy panels) | 349 / 43 / 42 / 2 |

All of these are inside the brief's limits: Retro +8 calls and +15 % triangles; Ultra desktop +40 calls and +45 %.
The GPU model is unchanged: Ultra 461.6 to 462.6 MB, Retro 111.2 to 111.8 MB.

**Honest read.** At chase-camera distance the kit is subtle: you see pilasters, awnings, cornices and people, but the walls are still mostly flat panels. The near road's blocky grain is still there in this build; item 4 deals with it.
