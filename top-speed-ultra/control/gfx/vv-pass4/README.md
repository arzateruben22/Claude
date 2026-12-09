# Vega & Vinnie's graphics pass 4 (2026-12-07, branch `claude/vv-pass4`)

Cut from `origin/claude/pursuit-one` at ac6a6620. Nothing published. The owner: "keep rendering vega vinnies and the
npcs". Scope: the venue (materials, lighting, props, screens, signage against the 13 photos) and how the blocky
people sit in it (scale, placement). Not the cars, the freeway, roads or sky, not the menus, and not the people's own
models or hands (`src/onfoot/blocky/`).

## How it was checked

- The frames: `scripts/shoot.mjs` on the frozen bar page (`sportsbar.html` from
  `vite build --config src/onfoot/vite.sportsbar.config.ts`). It uses S4's cameras (`tests/sportsbar-s4.mjs` VIEWS) at
  entrance, bar, tv, pool and patio, at noon, golden hour (16:22, the start build's golden-hour search) and 21:00, Low
  and HD, 390x844 and 844x390. Each frame records its cost (frame calls and triangles). The phone context is DPR 2,
  mobile with touch, Saturday, week 43, seed 1.
- Before and after use the same command: `--golden=16.375`, same cameras. Before is the start build (ac6a6620); after is
  the final build (e01c7278). The first frame after each boot shows the attribution popover open in both sets. The
  start set's HD 844x390 noon and night were shot in a second run (the first timed out while the tests shared the
  machine).
- The crowd is not deterministic between runs, so a frame's calls move by up to about ±4 and its triangles by about
  ±20k with the people. In the 48 of 60 frames where the live count and people meshes match, calls differ by -1 to +1
  (cards and items). The venue's own changes add no calls. Per-frame costs are in `costs-before.json` and
  `costs-after.json`.
- Close probes: `scripts/probe.mjs` (any JS steps, a screenshot after each). `steps6.json` holds the scarves cameras.
- The bar test's door walk, alone: `scripts/walkprobe.mjs` (HD Sat 15:00 at 640x360, the near-black share at every
  read within 2 m of a door).

## Sheets (`sheets/`)

- `pairs-{low,hd}-{390x844,844x390}.jpg`: every frame, before and after side by side, labelled with its frame cost.
- `fix1-roof-shadow.jpg`, `fix2-pergola-tagline.jpg`, `fix3-6-patio.jpg`, `fix4-ground.jpg`, `fix5-scarves.jpg`:
  each fix close, before above after (fix 5 side by side).
- `fix1b-door-walk.jpg`: item 1's repair, the door walk at the front threshold (start, item 1 alone, final).

## The audit, worst first (start build), and what was done

1. **HD and Ultra: the sun lit the floor through the roof.** FIXED (item 1, `63451c00`).
   - Cause: three.js draws a one-sided mesh's back faces into a shadow map. The roof's up-facing cap therefore never
     reached the sun's map, and neither did the patio cover. At noon the bar and the pool tables sat in full sun,
     with long dark stripes where the walls did cast. The moon did the same after dark.
   - Fix: a down-facing face 5 cm under the roof, in the roof's own call (`venue.ts`, never seen). The patio cover
     gets one too, in the concrete batch's shared part, which casts at HD and Ultra. The sunlight through the south
     windows is real and stays (the TV area at noon, December sun about 34 degrees up).
   - With the roof casting, the room read darker at noon than at night. So at HD and Ultra the interior channel keeps
     its night level by day (`setBarNight(..., shaded)`, GLOW.c 0.68 while open). Low keeps 0.26 by day.
   - Floor means at noon: bar 67 to 42, pool 61 to 37. Sun-map triangles +0.8k at most. No new calls.
   - Repair (`e01c7278`, the one round). With the roof casting, the front door stands in the building's shadow by day.
     The bar test's door walk then read 17.9% near-black at the threshold: the limit is 15%, and the start build read
     9.0%. Cause: the walk passes 0.7 m from the door's near-black steel jamb (0x141416), which fell below luma 10.
     The door runs' own jambs now take the facade's charcoal (0x2c2a2b); the mullions stay near-black. The walk's
     worst door read is now 6.4%.
2. **The entrance tagline "SPORTS BAR & CANTINA" was hidden behind the front pergola** from the lot camera
   (landscape). FIXED (item 2, `f78f9442`).
   - The pergola's header and rafters at 3.0 m projected onto the tagline at 3.6 m. They now sit at 2.72 m, with the
     bulb and wire swag at 0.26 m.
3. **The patio was the darkest place at every hour** (Low noon mean 36 against 80 to 103 elsewhere; HD golden 26).
   PARTLY FIXED (item 3, `b4af1f08`, and item 6).
   - The slab's stain is lighter (0x605750 and 0x776452). The ceiling's underside is a warm dark brown (0x3d322a),
     as in the photos.
   - HD patio means: night 31 to 37, golden 26 to 29.5, noon 43 to 47. At Low the posterized slab did not move.
4. **Low: the lot's ground read as a mustard field** in the entrance foreground. FIXED (item 4, `994a7051`).
   - The ground material's tint goes from 0xa29c84 to 0x8fa880, a sage that matches the photos' green strips.
5. **The scarves wall read as a paint-chip card** (16 striped blocks over the kitchen door). FIXED (item 5,
   `b668af2b`).
   - Now twelve scarves from our own leagues (`engine/sim/leagues.ts`, every name and colour ours), pinned end to end
     in three rows. Each has a knit body, barred ends, fringe and the nickname across the middle.
   - It uses the same atlas region and panel, so it adds no cost.
6. **Low: the patio ceiling was a black band over the top third of the patio frames by day.** FIXED (item 6,
   `e4a38c5e`).
   - A face turned down gets no sun, and too little sky to clear the toon's first step. The baked occlusion then
     halved it again.
   - The underside now skips the occlusion and carries its own glow on the interior channel (off when closed).
   - Ceiling band mean (R): Low noon 7 to 19, Low night 14 to 41, HD noon 24 to 29, HD night 30 to 42. Same calls
     and triangles.

Checked and fine:
- The bartenders stand upright at the right scale (a side-on probe).
- The blocky people's scale is right against the pool tables, the high-tops, the booths and the patio sets.
- Seated guests sit in the booths, at the high-tops and at the patio tables without floating or sinking (HD 21:00
  probe after 30 sim minutes). The probe's bar-stool camera found only standing guests near it, so the counter's
  seated pose was not checked here.
- The night entrance reads well.

## Left (not fixed in this pass)

- **The bar stools look empty in the S4 shots.** This is crowd logic (`crowd.ts`), not the room. Measured at HD
  Saturday 21:00, live cap 70, target 130:
  - Fillers never take the counter's stools (`NO_FILLER_ZONES`, so the bartenders serve only live guests), and live
    parties mostly take tables. After 30 sim minutes, 4 to 5 of the 9 stools are filled.
  - Right after `setClock` and `fastForward(1)`, which is what the shots do, 28 of 70 live guests are leaving at once
    and 38 have no seat. The clock jump from noon to 21:00 leaves the noon parties' `stayUntil` in the past.
  - Worth a crowd pass: re-roll `stayUntil` on a clock jump, and let busy-hour singles and pairs prefer the counter.
- The HD and Ultra interior by day now uses the night level (0.68). The noon room is close to its night look, which
  is lit inside with the windows bright. If the owner wants a daylight-interior feel, the next lever is a cool
  fill through the windows.
- Low's patio slab is unchanged by the lighter stain (the posterized albedo).
- Not changed (on-style or minor): the lot is dark at night, and the Low patio shrubs are faceted.
- Guests sometimes block the S4 camera views (tv and patio, landscape). That is the cameras, not the venue.

## Tests (start build ac6a6620 and final build e4a38c5e)

Each build was frozen to the scratchpad: the bar page, plus `npm run build`'s dist for the venues group.

| | start (ac6a6620) | final (e01c7278) |
|---|---|---|
| `tests/sportsbar-s4.mjs --only=budgets --presets=low,hd` | 16/16 | 16/16 |
| `BAR_HTML=<frozen> node tests/sportsbar.mjs` | 148/164 | 148/164 |
| `GAME_HTML=<frozen> node tests/regression.mjs --only=venues` | 14/14 | 14/14 |
| `sportsbar-s4.mjs --only=shots` (the stock command) | 20/20 | 20/20 |

- The budget rows are unchanged in calls. Low tv-east is still 117 of 118 pass calls. The HD and Ultra sun maps gain at
  most 0.8k triangles (HD stall 246.1k to 246.9k).
- `tests/sportsbar.mjs` fails the same 16 checks on both builds: 15 "pass without people" budget rows and the memory
  round trip.
- The door walk was 9.0% near-black on the start build and is 6.4% on the final build. A first final run, before item
  1's repair, failed it at 17.9%, making 147/164.
- The `tsc` checks (`tsconfig.json` and `tsconfig.game.json`) are clean.

## Scripts (`scripts/`)

- `shoot.mjs`: the frame sets with costs.
- `probe.mjs`: one page, JS steps, a screenshot after each.
- `sheets.py`: the jpg sheets.
- `run-tests.sh`: budgets, `tests/sportsbar.mjs`, the venues group and the stock shots against a frozen dir.

The paths in these scripts point at this session's worktree and scratchpad. Change them before reuse.
