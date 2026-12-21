# Anaheim neon pass 3 (2026-12-21)

- **Brief:** `owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md`.
- **Branch:** `claude/anaheim-neon3-2026-12-21`. Local only: never pushed, no PR.
- **Base:** c39624a98, the brief commit on `claude/pursuit-one` e4e4fb813.
- **Early note:** `EARLY.md` (items 1 and 2, commit 17765e00d).
- **Where to look first:**
  - the side-by-side sheets `compare/pass3-desktop.jpg` and `compare/pass3-phone.jpg`;
  - the 100 % wall-band crops `compare/crop-*.jpg`;
  - then the frames in `final/`, with the matching `start/` frames.

All times are Pacific. Every test ran headless on SwiftShader, on a machine shared with other agents' browser jobs.
The load average was about 4.7 to 5, and my slot gate often waited its full 10 minutes. No real phone was used.

## What was built, by the brief's priority

### 1. Street kit: built

Four instanced families, each preallocated (`Kit.ts`):

| Family | Capacity (records) |
| --- | --- |
| blocks | 5,120 |
| awnings | 512 |
| people | 512 |
| parked cars | 128 |

Records are built per tile in the tile batch (`KitBuilder`, `src/game/anaheim/Kit.ts:33`). They are packed by ring and copied into the families only when the set of tiles in view changes (`Kit.compact`, `Kit.ts:322`; `District.kitView`, `src/game/anaheim/District.ts:135`, called from `src/game/Game.ts:3329`).

- **Which faces get what.** `kitFace` (`src/game/anaheim/KitRules.ts:100`) is called from `Blocks.ts:167` and `Footprints.ts:152`.
  - Shop fronts: pilasters, head ledge, deep doors (reveals and a soffit), sills, a meter and conduit, and a lightbox on a bracket.
  - Awnings: per-bay striped fabric awnings on 2 of 3 shops (a canopy otherwise), from an own palette, never brand colours. They replace the old canopy panels.
  - Industrial fronts: roller doors with housings and strip lights.
  - Upper floors: ledges, a 2-step cornice, stacked lightboxes up the face end, balconies with railings on flats and hotels, AC units and downpipes.
  - Roofs: condensers, tanks and masts.
- **Sign hardware.** Blade signs get housings and brackets (`bladeHousing`, `KitRules.ts:239`). The sign face is moved out to sit on the housing (`Neon.ts`, `NeonSign.d`). Roof signs get scaffolds (`roofScaffold`, `KitRules.ts:252`).
- **Shader detail.** Each piece's detail is analytic in the shader (`BLOCK_DETAIL` and `AWNING_DETAIL` in `Kit.ts`): the lit lightbox face, door glow and night spill, and the awnings' stripes, scallops and underside glow.
- **Rings.**
  - Ultra draws ring 0 across the whole 5x5 tile window, and rings 1 and 2 on the inner 3x3.
  - Retro draws rings 0 and 1 on the inner 3x3 only.
- **Colliders and routes.** None were added. Every record below 5.5 m stays at least 0.5 m off every paved width, and none sits on a venue.

### 2. Street life: built, except the extras

- **People** (`Crowd.ts`, `streetLife` at `KitRules.ts:324`, `walkers` at `KitRules.ts:352`).
  - Blocky people (186 triangles) in the game's own looks. They walk the sidewalk line, idle, talk in pairs, use a phone or wait.
  - In rain they carry umbrellas, and most go inside.
  - Density: 1 per 7 m on the busy corridors (Lincoln, the Harbor and Katella plaza, the ballpark), 1 per 14 m on other corridors, 1 per 30 m elsewhere.
  - None stand on the CLAUDINA tile.
  - They are animated in the vertex shader on the light clock. With reduced motion they stand still (`look.motion` 0).
- **Parked cars.** In 3 of 4 lot bays (`parked`, `KitRules.ts:427`), with a lot lamp. Venue lots get none (10 m pad).
- **Lot frontage.** Fences and lamps where a paved lot meets the street (`lotFrontage`, `KitRules.ts:396`).
- **Not done (the brief's free extras):** car-lamp streaks, sign flicker, steam beyond Lincoln and Katella, and sky craft.

### 3. The mirror: partly built

- **Resolution** (`Mirror.ts:34`).
  - Desktop: the full drawing buffer up to 1920 wide. 640x360 became 1280x720 at 1280x720.
  - Phone: 0.75 of the buffer, 442x958 at 393x852 x3 by the model; it was 295x639.
- **Lookup** (`StreetMesh.ts:928`). One sharp tap at the fragment's own place, plus four taps stretched up the image. This replaces seven jittered taps.
- **The kit in the mirror** (`Kit.ts:240`, `Kit.ts:304`). The blocks and awnings join `MIRROR_LAYER`. In the mirror pass they draw light only (lit doors, lightboxes and the awnings' glow), through a shared `KIT_MIRROR` uniform set in `onBeforeRender` from the camera's layer mask. Mirror calls went from 4 to 6.
- **Not done:**
  - contact-hardening blur (height above the plane in the target's alpha);
  - tile meshes in the desktop mirror;
  - the mirror's own governor rung;
  - Retro's emissive columns.

### 4. Day and sunset: only the road grain

- **Done.** The near asphalt's nearest-sampled cells became two octaves of filtered value noise, faded with `fwidth` (`StreetMesh.ts:634`, `cNoise` at `StreetMesh.ts:557`). The blocky grain in `start-lincoln-day-ultra.jpg` is gone in `final-lincoln-day-ultra.jpg`.
- **Kit shadows.** The kit's blocks and awnings cast into Ultra's shadow map (item 1).
- **Not done:**
  - the wall day palette (`Cyber.ts`);
  - glass Fresnel by day;
  - printed lightbox faces by day;
  - sunset rim and window flash;
  - tar seams and covers.

### 5. Trees: not done

## Measured cost (desktop 1280x720, START against final, from `start/start-stats.json` and `final/final-stats.json`)

| Spot | Calls | Triangles | GPU model (MB) |
| --- | --- | --- | --- |
| plaza night rain, Ultra | 311 → 320 (+9) | 709,141 → 745,655 (+5.1 %) | 461.0 → 471.2 |
| Lincoln night, Ultra | 319 → 330 (+11) | 717,654 → 788,254 (+9.8 %) | 461.9 → 472.1 |
| side street night, Ultra | 316 → 327 (+11) | 708,093 → 793,089 (+12.0 %) | 462.1 → 472.3 |
| Harbor cockpit, Ultra (live) | 378 → 393 (+15) | 912,558 → 968,228 (+6.1 %) | 461.0 → 471.2 |
| Lincoln day, Ultra | 312 → 321 (+9) | 691,395 → 749,029 (+8.3 %) | 461.9 → 472.1 |
| plaza dusk, Ultra | 311 → 320 (+9) | 710,079 → 746,593 (+5.1 %) | 461.0 → 471.2 |
| plaza night rain, Retro | 166 → 171 (+5) | 272,834 → 281,158 (+3.1 %) | 111.4 → 112.0 |
| Lincoln night, Retro | 173 → 179 (+6) | 270,264 → 288,068 (+6.6 %) | 111.5 → 112.0 |
| side street night, Retro | 173 → 179 (+6) | 269,327 → 290,705 (+7.9 %) | 112.3 → 112.9 |
| Harbor cockpit, Retro | 149 → 154 (+5) | 239,980 → 248,234 (+3.4 %) | 110.1 → 110.7 |
| Lincoln day, Retro | 168 → 174 (+6) | 268,638 → 286,442 (+6.6 %) | 111.3 → 111.8 |
| plaza dusk, Retro | 163 → 168 (+5) | 273,024 → 281,348 (+3.0 %) | 111.2 → 111.8 |

**Phone (393x852 x3, START → final, `start/start-phone-stats.json` and `final/final-phone-stats.json`).**

| Look | Calls | Triangles | GPU model | Mirror |
| --- | --- | --- | --- | --- |
| Ultra | −18 to +9 (frame-to-frame noise in the light passes; limit +20) | −2.7 to +8.2 % (limit +20 %) | 284.7–286.0 → 288.3–289.8 MB (+3.6 to +3.8; limit +10) | 295x639 → 442x959 |
| Retro | +5 at every spot (limit +8) | +2.7 to +8.0 % (limit +15 %) | +0.5 to +0.6 MB (limit +3) | none |

**Against the brief's budget.**

| Look | Calls (limit) | Triangles (limit) | GPU model (limit) |
| --- | --- | --- | --- |
| Retro | +5 to +6 (+8) | +3.0 to +7.9 % (+15 %) | +0.5 to +0.7 MB (+3 MB); no render target |
| Ultra desktop | +9 to +15 (+40) | +5.1 to +12.0 % (+45 %) | +10.2 MB (+30 MB); nearly all of it is the mirror target at full resolution |

**The kit alone** (A/B in one session, the kit's group hidden then shown; `logs/final-street.log`):

| Frame | Calls | Triangles |
| --- | --- | --- |
| Ultra, side street night | +27 | +18.7 % |
| Ultra, Lincoln day | +29 | +19.1 % |
| Ultra, Lincoln night | +11 | +9.9 % |
| Retro, side street night | +6 | +8.0 % |
| Retro, Lincoln day | +6 | +7.7 % |
| Retro, Lincoln night | +6 | +6.6 % |

On Ultra the kit is also drawn in the shadow, occlusion and mirror passes.

**Phone memory (model, 393x852 x3).**

| Case | Before | After | Source |
| --- | --- | --- | --- |
| Ultra in Anaheim, day | 223.3 MB (items 1 and 2) | 223.3 MB | `anaheim-budget` |
| Ultra in Anaheim, night | 226.2 MB (items 1 and 2) | 229.5 MB (+3.3 MB, the larger mirror) | `anaheim-budget --night` |
| Freeway overlap peak, Ultra | – | 266.6 MB (assert 350, target 325) | `anaheim-overlap-budget` |
| Retro Low | – | at the menu 102 MB (peak 115.2); in Pursuit 95.5 MB (peak 130) | `phone-budget` |

The overlap test runs by day, when the mirror is not drawn, so it does not include the mirror's +3.3 MB. Adding it gives about 270 MB, an estimate rather than a measurement.

**Tile window geometry.** 5,049,626 bytes at the busiest window (East Gene Autry Way). That is under the 12 MB assert and the 5.5 MB target. The kit's records live in CPU arrays, plus the families' fixed buffers (blocks 5,120 x 92 bytes, and so on, about 0.6 MB in all).

**Records** (`tests/anaheim-neon3.mjs`).

| Family | Ultra, busiest window | Retro, busiest window | Capacity |
| --- | --- | --- | --- |
| blocks | 3,251 | 1,428 | 5,120 |
| awnings | 265 | 112 | 512 |
| people | 250 | 108 | 512 |
| parked cars | 37 | 37 | 128 |

Closest approach to a paved width: blocks 0.65 m, awnings 0.59 m, people 0.63 m, parked cars 3.86 m.

**`stream()`, the whole window.** In the browser (`anaheim-spectacle`) the median was **67 ms** on Ultra and 74.8 ms on Retro. The brief's limit is 54 ms, or 1.25x pass 2's 43.4 ms measured on a quiet machine. It was not compared with a START build on the same machine: there is no second dist on this disk. A node bench of the window build measured about 1.13x to 1.27x START earlier today. **Treat this as over budget until it is re-measured with a START build on a quiet machine.**

## Tests (logs in `logs/`)

| Test | Result | Log |
| --- | --- | --- |
| `npx tsc --noEmit -p .` | clean | – |
| `npm run build` | ok: 5,936 KB js | – |
| `node tests/anaheim-neon3.mjs` (new, node) | PASS | `final-neon3.log` |
| `node tests/anaheim-neon2.mjs` | PASS | `final-neon2.log` |
| `node tests/anaheim-street.mjs dist/top-speed-ultra.html` (new, browser) | **exit 1**, see below | `final-street.log`, `final-street.json` |
| `node tests/anaheim-spectacle.mjs dist/top-speed-ultra.html` | PASS. Mirror 6 calls, 37,875 triangles, 1280x720. Stream median 67 ms (not asserted without `--start`). | `final-spectacle.log` |
| `node tests/anaheim-budget.mjs` and `--night` | PASS, PASS | `final-budget*.log` |
| `node tests/anaheim-overlap-budget.mjs` | PASS: peak 266.6 MB | `final-overlap.log` |
| `node tests/phone-budget.mjs` | exit 0, no page errors | `final-phone.log` |
| `node tests/transitions.mjs` | PASS (Low retro 375, veils 0, loading 0) | `final-transitions.log` |
| `node tests/anaheim-neon.mjs` | PASS on the second re-run, see below | `final-neon.log`, `final-neon-rerun.log`, `final-neon-rerun2.log` |
| `node tests/regression.mjs --only=boot,venues` | **47/47 passed** | `final-regression.log` |
| `node tests/anaheim-park.mjs` (both venues) | **exit 1 on the script-time limit**, see below | `final-park.log`, `final-park2.log`, `final-probe-nokit.log` |

### anaheim-street

Everything it checks passes except the brief's proof:

- the kit is drawn in both looks;
- the people and parked cars on screen are at least 2.65 m from any paved width;
- the kit's cost is inside the budget;
- the mirror's size and layers are right;
- Retro holds no mirror target;
- reduced motion: motion 0, and the paused street is still (base 0.778, moved 0.465).

The failing proof is wall-band Sobel energy at least 1.6x. The test stops at its first failure:

```
AssertionError [ERR_ASSERTION]: ultra side-night: wall-band Sobel energy x1.02 with the kit (needs 1.6)
```

The measured ratios (kit shown against the kit hidden):

| Frame | Ultra | Retro |
| --- | --- | --- |
| side street night | 1.02 | 1.01 |
| Lincoln day | 1.09 | 1.11 |
| Lincoln night | 1.04 | 1.05 |

Against the START frames (`start/` against `early/`, same metric): side street night Ultra 0.98, Lincoln day Ultra 1.06, Lincoln day Retro 1.09.

At chase-camera distance the kit is too small and too close in tone to the walls to move this number. The test was left as the brief wrote it.

### anaheim-neon

- **First run** failed:
  ```
  ultra day: no streaks on the road {"mean":0.944568553888131,"lit":8,"moving":55,"blocks":3720}
  ```
- **Probe.** Pictures were dumped (not kept). The lit blocks were walkers (the new sidewalk people, then the crosswalk walkers) passing through the band between the test's first and third pictures. Both now hide for those three pictures. The assertion is unchanged.
- **Second run**, people hidden: `lit 6`.
- **Third run**, both hidden: PASS, `"dayDiff":{"mean":0.818,"lit":0,"moving":11}`.

### anaheim-park

Both venues pass in place: no blackouts, fades, veils or loading. The script-time limit fails:

```
Main-thread script per tick (ms), taproom and bar, out/back: 250.2, 118.1, 312.7, 72.1 | raw display gap: 2183.3, 400, 1583.2, 366.7
AssertionError [ERR_ASSERTION]: Each tick's frame callbacks must take <= 250 ms. Taproom and bar, out/back: 250.2, 118.1, 312.7, 72.1
```

The re-run failed the same way: 192.9, 171.7, 273.9, 71.1.

A probe with the kit hidden and `kitView` stubbed out measured 192.2, 164.7, 237, 126.9 (`final-probe-nokit.log`). That is the same range, so the kit's draw and compaction are not the cause. No tiles are built while parked in place.

The last logged Low 375 run on a quiet machine was 90.6, 73.4, 65, 45.5. These runs shared the machine with three or four other browser jobs. **This is unresolved.** It must be re-run on a quiet machine before merge. If it still fails there, profile the out tick.

## Frames

- `start/` holds the BEFORE frames: 24 frames, plus the stats files.
- `early/` holds items 1 and 2.
- `final/` holds the AFTER frames: `final-*.jpg` (desktop 1280x720) and `final-phone-*.jpg` (393x852 x3).
- `compare/` holds the sheets:
  - `pass3-desktop.jpg` and `pass3-phone.jpg`: START | FINAL for every spot.
  - `crop-*.jpg`: frame rows 200 to 520 at 100 %, START above FINAL.
- Look first at:
  - `compare/crop-side-night-ultra.jpg` (pilasters, awnings, doors, people);
  - `final/final-lincoln-day-ultra.jpg` (the road grain);
  - `final/final-plaza-night-rain-ultra.jpg` (umbrellas and the sharper mirror);
  - `final/final-side-night-retro.jpg` (Retro's kit).

## Content

- All shop and sign names are the district's own invented pool.
- Awning and paint palettes are generic.
- People use the game's own blocky looks.
- No brands or logos. The map attribution is untouched.
- The venues keep their own look: no kit record within the venue pad (tested).
