# Project OC: the sports bar

This is the plan for the second on-foot venue: a playable, Sims-like sports bar in Anaheim. It answers the owner's ask
of 2026-10-21, "IMMEDIATELY AFTER MAKE A PLAYABLE SIMS INTERACTION WORLD FOR LOPEZ AND LEFTYS IN ANAHEIM". Asked
whether that place is real, the owner sent a map of it: "Yes it's real".

It is real: a sports bar at 1759 S Claudina Way, Anaheim, just east of the I-5 between Katella and Cerritos Avenues,
1.8 km in a straight line west-north-west of Lot 57. The owner hasn't said the bar is theirs or that they have its
permission. So, under the same rule as Lot 57 and the owner's own "our own brands only", **we build our own sports bar
at that real site**. It has our name, our look, our interior and our menu. In this document the real business is "the
real bar". Its name appears only in the data tooling, as the lookup key that finds the point, never in `src/` or in
shipped data.

**The rename (owner, 2026-11-16): the bar is now "Vega & Vinnie’s"** ("the new name for stoppage time will be called
"Vega & Vinnie’s""), a sports bar & cantina, and its outside follows the owner's 13 photos of the front, the pylon, the
lot and the patio (claude/vv-look, 2026-11-22; `PROJECT_OC_PROGRESS.md` has what was built and checked). What changed:
- **The name**, everywhere a player sees it, comes from one constant, `BAR_NAME` in
  `src/onfoot/venues/sportsbar/brand.ts` (the driving game reads it through `src/game/venues.ts`). Ids, files, modules
  and saved-data keys stay `sportsbar` (the game's venue id stays `stoppage`); a save, link or Go To target naming
  "Stoppage Time" (or "Vega & Vinnie's" with a plain apostrophe) maps to the new name (`barName`, `renameSave`).
  The history below keeps the old name as it was written.
- **The outside** (venue.ts, outside.ts, tex.ts): the black facade with the cream script sign and "SPORTS BAR &
  CANTINA", a black awning with bulbs, the stone-veneer base, the glass door, our own wings mural ("Take Flight", no
  team), the accessible-entrance sign, the hedge wall with "WINES COLD BEER" on a corten planter, terracotta pots, red
  bollards and a chalkboard A-frame on the front walk; the rest of building 61 as a tan stucco strip with arched
  storefronts, stone piers, brown trim, wall lamps, rooftop HVAC and generic tenant bands in our words; the pylon at the
  lot's street edge (cream shield, "<- OPEN", the menu list on its dark panel, two stone pillars in a hedge); the
  street edge's hedges, stone-block wall with birds of paradise, backflow pipes, a transformer and LED light on the
  mapped pole, two fan palms; the raised centre walkway on the courtyard's 3 m median between the stall fields, three
  blue accessible stalls and their signs, the parking and ACCESS signs, exit arrows; across Claudina Way the
  substation's block wall with its cypresses and the yellow kerb, a hydrant, a cobra-head light and the painted median
  at the fork. Nothing mapped moved: the door, `def.parking.stalls` and `site.yourStall` are as before.
  The second repair (2026-11-23) added the substation's steel (lattice bus gantries and the mapped transformers'
  radiators, behind the wall's part nearest the lot; the cypresses along its far part), the street-edge hedge running
  on through the pylon's taller stone pillars with wheel stops, exit arrows that draw (two, one a lane), the fork's
  hatched median, a second hydrant and two cobra-head lights, parapets and a plain green sign gantry on the I-5's
  mapped bridge span, the lot lights moved off the centre walkway onto stall lines, the strip corner's larger
  transformer and LED arm, ledgestone piers and a tenant band over every bay, a pergola with two heaters over the
  front walk south of the door, and a warm cream night glow on the wordmark (S4's lime tint retired).
- **The patio** (layout.ts `PATIO`): u 2-27 (it was u 2-24), 140 m² inside its fence, so the 505.5 m² inside is 3.61
  times it (the owner: "Bar inside size should be about 3-4x as much as the patio"). It grew along u, away from aisle
  416 and the driveway (seg 418), whose closest approach (at u 20) is unchanged. Furnished from the patio-night photos
  (the 2026-11-23 repair replaced the long tables, benches and rail stools with the photos' cafe plan): **seven round
  butcher-block tables on black pedestals in two staggered rows**, centred (4.3, -1.3), (7.2, -4.0), (10.1, -1.3),
  (12.75, -4.0), (15.4, -1.3), (18.9, -4.0) and (22.6, -1.3), four black mesh bistro chairs each on the diagonals 0.64 m
  out (Lot 57's `'picnic'` seat kind; you stand beside your chair 1.25 m out along u; one 0.85 m collider circle covers
  a table and its chairs); **a tall wood high-top with four black stools** at (25.0, -2.7); the two pyramid flame
  heaters on wood-topped planter pedestals against the slat planter wall at (9.9, -4.55) and (15.8, -4.55) and the
  stainless mushroom heater at (21.6, -4.5); black slat planter walls topped with leafy shrub clusters lit from below;
  Edison bulbs in swags, a dark ceiling on black posts. The drink rail and its 6 stools are gone: 28 chairs and 4
  high-top stools are the patio's 32 seats, as before (93 in all). The smart objects: 7 patio tables and the patio
  high-top (the rail's type, its adverts unchanged, renamed `patio-high-top`), so the catalogue still counts 41 adverts.
  `tools/anaheim/sportsbar_zones.py` models the same layout and passes (all stand points reached at 25 grid offsets).
- **The walk out** (the owner: "make sure the bar exit goes to the parking lot accurately and seamlessly"): the Car
  button walks you to your car on a path, out of the door, along the front walk and across the lot (a second tap, or
  Lot 57's long press, skips); the third-person camera swaps shoulders when a wall crowds the side it's on, glides
  through the door's glass frames instead of snapping, and lets back out eased (player.ts); it stays under the patio's
  ceiling and the front's awning; the exposure eases between inside (1.0) and outside (0.93 by day, 1.08 at night);
  no fade or load at the door.
- **A lost WebGL context**: the venue's own canvas has one lost/restored handler (in the game too: the venue draws on
  its own renderer and canvas, so the game's `onContextRestored` never fires for it); the restore redraws the sky's
  PMREM environment, HD and Ultra's reflection cube and the shadow maps.
- **The repair (2026-11-23, after the art and code reviews rejected the first pass):** the third-person camera eases
  to a short head-follow (1.15 m back, centred) within 1.9 m of a door and never sits closer than 0.32 m to a wall,
  glass or the hedge wall (player.ts), so the threshold no longer shows a black slab; north of the door the facade is a
  solid black wall (as the photo) with a ledgestone wainscot to 1.1 m, the wings mural 5.4 m x 2.0 m beside the door
  at eye height, the wordmark in our own drawn script (tex.ts `scriptText`: no system script face is needed), a
  dark-wood door surround, a terracotta pot by the door, the hedge wall against the facade on its corten box and a
  corten planter box under the mural; the accessible stalls moved to the three mapped stalls nearest the door (row 3)
  and two by the strip's corner, with a blue fill and the symbol; across Claudina from the lot's exit a chain-link fence
  on the east kerb with pines and fan palms (gaps at the two mapped driveways), the exit arrows where the exit view sees
  them; at the strip's south-east corner (building 61's rest ring) a stucco corner pier, a wooden pole with transformer
  and LED arm, a red-tipped hedge island and the parking-rules sign; the patio's shrubs are rounded clusters, the slat
  walls read (charcoal slats over a near-black backing), the mushroom heater is stainless, the chairs perforated steel
  (alpha-tested) at HD and Ultra. **Detail by mode at no extra draw call** (lod.ts): the steel, plants, paint, neon
  and lamps batches carry a Low-only part and an HD/Ultra-only part beside their shared part, and the page picks the
  mesh's draw range per mode; the shadow maps draw the shared part only. Low's venue group is 35 to 40 calls and 28.8k
  to 30.9k triangles at the S1 poses (its allocation 40 and 45k); S4's Low door pass is 184.8k of 203.9k.
- **The third repair (2026-11-23, after the third art and code reviews):**
  - **Ultra's sun map** had grown with people, not geometry: a per-caster count of the shadow maps (the `mapBy()` test
    hook) on base 5e16ab4 and on the lane shows every venue caster at or under base, and the people casting into the
    sun at the door pose 156.9k triangles on base and 234.7k on the lane: the cafe plan seats more guests outdoors, and
    the 19 sun-casting places were all patio guests. The patio is under its own ceiling (the sun never reaches it, and
    its steel, wood and floor were already kept out of the sun's map), so **people under the patio's roof no longer
    cast into the sun's map** (crowd.ts `roofedXZ`). pool-1's map is the pool watchers who stand at its spots (its
    table and lamp 684 triangles on both builds); which guests stand there changed with the crowd, not any geometry.
  - **HD and Ultra's greenery** (leaves.ts, one leaf atlas and one HD-and-Ultra-only batch, `venue-leaves@hi`, which
    casts nothing; Low keeps its clumps): the lot's street-edge hedge, the pylon's hedge and the strip corner's island
    are clipped hedges (a rounded extruded box, slightly lumpy, glossy dark-green leaf faces, red new growth on the top
    and shoulders, small red tufts along the top); the pines across Claudina are needle-spray cards in whorls; the pot
    by the door is a fountain of feathery photinia sprays; the patio's planter-wall shrubs are olive leafy shrubs of
    crossed sprays to about 2.1 m, lit warm from below by the baked uplights. The pylon's hedge starts 2.3 m north of
    the north pillar (where the stone-block wall ends) and a concrete wheel stop sits at the head of every mapped stall
    that noses into the hedge line.
  - **The strip's storefronts**: the glass mirrors the sky by day (a glossy metal-backed window material); about a
    third of the bays are lit inside after dark, warm and brighter low down (their own baked glow on the interior
    channel), the rest dark glass; bronze mullions in four panes (the middle two a pair of doors with kick plates and
    push bars), a sill and a transom bar, a mullion up the arch. Every pier has a 1.2 m ledgestone base (front and
    sides) with a cast-stone cap.
  - **The patio**: a brown-grey stained floor mottled per metre with the concrete's joints 4 m apart (not the walks' 1 m
    tiles); round Edison globes; the mushroom heaters (patio and front) brushed stainless.
  - **The Car button**: the sound starts on the tap's pointerup (or a key), and only the AudioContext is made in the
    gesture; the graph is built a task later (audio.ts). Building it in the window's pointerdown listener (the code
    review's finding) put that work between the Car button's pointerdown and pointerup, so Lot 57's 550 ms hold could
    read a plain tap as a long press (a skip, 37.41 m).

**Status (2026-11-12, latest): S4 done**, committed on `claude/sports-bar` after the sixth pass passed the art and code reviews. The sixth pass came the art review rejected
the fifth pass's look for two Ultra artefacts: the pool tables' pockets and legs washed pale lilac by the cloth's sheen
(fixed: the sheen kept to the felt's blue), and a near-white band on the floor at night, the polished floor's
reflection of the pool pendant (fixed: the floor's reflections compressed harder and its cube strength lowered after
dark, at Ultra only). Also: Ultra's patio slabs more distinct by day, the audio's per-frame moodlet scan an index loop.
Not fixed here: near guests' ragged pale hands (the people builder's LOD 1 mesh) and Ultra's cube re-bake hitch (both
logged below). Open: E0 (waived in this lane), owner questions 1 to 3 (O18, the person builds, O37).

**Status (2026-11-12): S4's fourth and fifth passes** on `claude/sports-bar`, uncommitted, after the art review
rejected the third pass's look and the code review asked for two allocations back: Ultra a visible step over HD by day
(the sealed, polished floor with box-projected reflections inside; laid paving slabs and sealed teak outside), the TV
wall's glow off the noon floor, the stools' black vinyl dark, the floor's white highlights tamed, guests' garments
kept apart from their skin, GTAO's grain gone, and the two per-frame arrays gone (`PROJECT_OC_PROGRESS.md`,
2026-11-12). Ready for review. Open: E0 (waived in this lane: it needs Lot 57's files), owner questions 1 to 3 (O18,
the person builds, O37).

**Status (2026-11-11, evening): S4's third pass** on `claude/sports-bar`, uncommitted, over the second repair: the
weak frames it listed fixed where cheap (the portrait entrance shows the whole wordmark; a packed night's two portrait
chips share one row, so the phone HUD ends at about a fifth of the frame, not a quarter; the patio is shot along its
tables and guests, not over empty paving), the budgets re-run on this build (a real overrun found and fixed: Low drew
its glass twice), a before/after sheet against HEAD's own build (S3b), the S1 `cross` group 9 of 9 at HD in one run,
and tsc and both builds again (`PROJECT_OC_PROGRESS.md`, "S4's third pass"). Ready for review. Open: E0 (waived in
this lane: it needs Lot 57's files), owner questions 1 to 3 (O18, the person builds, O37).

**Status (2026-11-11, later): S4's second repair** on `claude/sports-bar`, uncommitted, after the art review
rejected the first repair's look (the code review kept it): Ultra a visible step over HD (the TV wall's glow, cones,
dust, lacquer, GTAO), the I-5 as lamp pairs in lanes, a lit night patio, the ceiling dark, Low's specks, chest skin,
blotches and clones addressed, the floor's relief calmed, the phone HUD collapsed, the code review's items, and all
90 frames (noon, golden hour, Saturday 21:00; phone frames at DPR 3) taken again (`PROJECT_OC_PROGRESS.md`). Awaiting
review. E0, the before/after sheet, the budgets on this build and owner questions 1 to 3 are open.

**Status (2026-11-11): S4 repaired** on `claude/sports-bar`, uncommitted, after both reviews rejected the first build
(their verdicts lost in the machine reset): the three missing parts built (the Details row's cones and dust, the
transitions, the performance pass), the text size, the light streams and the night ceiling fixed, a release of S4's
look and sound for the in-game mount, and every check and frame taken again (`PROJECT_OC_PROGRESS.md`, 2026-11-11;
the S4 section's "S4's repair"). Awaiting review. E0, golden-hour frames and owner questions 1 to 3 are open.

**Status (2026-11-09): S4 built** on `claude/sports-bar`, uncommitted, after merging Lot 57's P1d (5c572f6): the three
graphics modes on the P1d standard (Low the Retro look at full resolution through Lot 57's shared `lot57/retro.ts`, RS1
not having landed; HD realistic with code-made relief, a baked reflection cube and a grade; Ultra with clearcoat,
sheen, GTAO and 16× anisotropy), the `PRESET` copy re-synced (ids `low`, `hd`, `ultra`), people with rim and fill, the
dance-night lights, the bar's first sound (`audio.ts`), 254 lines, and the checks, shots and measured numbers in
`PROJECT_OC_PROGRESS.md`. E0 is left (this run couldn't edit Lot 57's files) and owner questions 1 to 3 are open.

**Status (2026-11-09): S3b done: built, repaired after review and kept the same day, committed** (spots kept for you on a busy night, Watch
and "you're next" on a busy spot, Join from your menu, guests' darts and shuffleboard on the physics, lines that name a
goal only after one, no self-pairs), on `claude/sports-bar`, committed: people advertise (the 11 interactions with the
acceptance formula and the expected deltas, scored beside the objects' adverts under the candidate rule and the budget),
the beats for guests and for you (your radial menu for people with "More…" and the "i", Introduce and Buy a round
among them, and guests' own rounds), talking groups of 2 to 6 across parties (Talk and Join forming and joining them,
the beats inside, goodbyes, wrap-ups and decisions elsewhere taking people out), relationships and memory (the pairs'
numbers, the ring of 8, highlights, levels, the regulars' and your friendships kept on the device), people's cards and
People here, about 120 lines (145), guests' games (invites by relationship and competitiveness; every kind on its
spot's physics on screen and resolved statistically off it), and the hooks `rel(id?)` and `interact(targetId, kind)`. Its
checks and numbers are in `PROJECT_OC_PROGRESS.md`; the as-built notes are under S3b. S4 is next.

**Status (2026-11-09): S3a built** on `claude/sports-bar`, uncommitted: the crowd (regulars and walk-ins in parties,
arrivals from the lot and the drop-off, stays and leaving, live up to the preset's cap with the staff, held guests),
autonomy over the objects' adverts by the utility AI with its log and watchdog, the staff (two to four bartenders by
sections on the lane path, the westmost one's flap trips at Low, one to three servers, the host, the barback, the cooks'
plates at the pass, restroom visits), fillers drawn as cards from the atlas eight with the hand-over to live guests, the
visibility rule for people (LOD 1, LOD 2, cards, the casting people, Ultra's pool-slot people), the builds on the time
budget with their log, a change of graphics behind its sheet, moods on bodies and the crowd's reactions to the screens.
Its checks and numbers are in `PROJECT_OC_PROGRESS.md`; the as-built notes are under S3a. **S3a was repaired after
review the same day** (`pose()` builds after the camera moves; a body sent to the spares forgets its draw state, so a
reused one is never shown under a card; a radial menu closes on a pose and a change of graphics; the people's draw path
no longer builds its lists, sets and tuples a frame; the switch checks hold the units' rule and held-before-fillers
exactly; a settled room's drinks are spread through the drink cycle; at HD and Ultra small parties leave whole tables to
the fillers; every group measured before the last fixes re-run on the final code: see the progress log and the as-built
notes under S3a). S3b is next.

**Status (2026-11-09): S2b built** on `claude/sports-bar`, uncommitted: pool on both tables, darts on the three
boards and the shuffleboard, each against the scripted house player (Rocío, one of our staff), with the plan's
physics, rules, controls, the house's shot selection and aim error, the game cameras, the results (the moodlet, the
tokens, "Lost a close one") and the four game clips; the pieces are instances of S2a's six item meshes. Its checks
pass (`PROJECT_OC_PROGRESS.md`; the as-built notes are under S2b). **S2b was repaired after review the same day**
(your ball in hand anywhere on the bed, your avatar hidden under the pool view, the toasts clear of the crowd chip, a
dart caught in the air, the shuffleboard's zones and numbers and its swipe's sideways sign, the hooks refusing values
that aren't numbers, and no allocations in the games' per-frame drawing and bar: see the progress log and the as-built
notes under S2b). S3a is next.

**Status (2026-11-02): S1 built** on `claude/sports-bar`, uncommitted (only the merge of Lot 57's P1a, ce67d8f, is
committed): the standalone page `src/onfoot/sportsbar.html` with the venue, the lot, the streets and your avatar,
no people yet. `PROJECT_OC_PROGRESS.md` has what was checked and what's left; the open items below carry S1's
results. **S1 was repaired after review the same day** (the restroom neon, the dartboards, the chalk centre circle,
the ceiling, the pool tables, tap to go from the customer side, the light streams at Low and HD, what a quality switch
leaves behind, and Low's street and venue rows: see the progress log).

**Status (2026-11-08): S2a built** on `claude/sports-bar`, uncommitted (only the merge of Lot 57's P1b and P1c, a5ac3fd,
is committed): needs, mood and moodlets, the smart objects and the action queue, ordering at the counter and at the
tables with one bartender and one server, the screens (the fictional leagues, the featured match and game nights, the
broadcast pictures, highlights, the guide), watching, the jukebox, the water station, the dance spot, house tokens,
saving and the clip layer. Its checks pass (`PROJECT_OC_PROGRESS.md`). **S2a was repaired after review on 2026-11-09**
(ordering one menu at a time, the final-whistle goal on the big screen, Sip at its pace, a round-robin schedule, sim
time across a set clock, stale messages, the radial at 844 x 390, the frame's allocations; six new page checks and
three new unit checks: see the progress log and the as-built notes under S2a). S2b is next.

**Status (2026-10-21): planned.** The site data was built by S0-data. It added `src/data/anaheim/sportsbar-slice.json`
and `sportsbar-freeway-link.json`, extending `tools/anaheim/`. This plan uses their numbers. Two scripts there re-run
this plan's own counts against that data: `sportsbar_sets.py` (the street sets, the bridge rule and our street trees) and
`sportsbar_zones.py` (the interior and patio layout, walking on Lot 57's grid, and the bartenders' lane path). The
engine it builds on is Lot 57's Phase 1, which is being built right now in `src/onfoot/lot57/` on `claude/onfoot`. Its
code is uncommitted in the `tsu-foot` worktree and changes hour to hour. So this plan describes Lot 57's modules as
**contracts** (names, signatures and what they promise; see "Lot 57's modules: the contracts"), not as snapshots of
their constants. Every number this plan takes from Lot 57's code is in one table, "Lot 57's numbers, as measured", which
says when it was measured; the S1 builder's first step is to re-measure that table and update it, and anything that
depends on it, before building. This doc doesn't report on either; check `PROJECT_OC_PROGRESS.md` for what's built and
verified. Facts about the site come from that data. Each number is either measured (the method is at the end) or
marked as **ours** (a design choice), **an estimate** or **an assumption**. Everything still approximate, unverified or
open is listed in one place, next, with how and when it's resolved.

## Open items for the builders

Every known gap, approximation and unverified claim in this plan, each with its resolution path and the phase that
resolves it. An item listed here with its path is a known open item, not a defect of the plan; the phase's builder
closes it, logs the result in `PROJECT_OC_PROGRESS.md`, and updates this table and every place in the plan that cites it.

| # | Open item | What it rests on now | How it's resolved | Phase | Status |
| --- | --- | --- | --- | --- | --- |
| O1 | Lot 57's numbers (L1 to L21) and its contracts move while this plan waits | Measured at the `tsu-foot` worktree over `022f988` on 2026-10-21, about 06:00 UTC (L14, L20 and L21 about 10:33). Since then `main.ts` has moved again (3ab822eb73 at 11:09 UTC, where your avatar's LOD 0 is now built at High as well as Ultra), `style.ts` too (e606208d78, 10:53), and `lot57/wheels.ts` is new | The S1 builder's first step: re-measure every row, the contracts table and the Retro API; update this plan wherever a moved row is cited; re-run the sums and both scripts; log the changes | S1 (and S4 for `PRESET`) | **S4 (2026-11-09): `PRESET` re-synced** with Lot 57's P1d (`claude/onfoot` 3386549, merged at 5c572f6): the ids are now `low`, `hd`, `ultra`; L1 moved (Lot 57's Low: render scale 1, pixel ratio up to 2, a 1024 hard sun map, the Retro look); HD and Ultra unchanged; the bar's copy differs only in Low's shadow map (owner question 1), checked by `tests/sportsbar-s4.mjs`'s `preset` group against `origin/claude/onfoot`. The Retro module: RS1 still not landed; the bar's Low uses Lot 57's P1d `lot57/retro.ts` (O15). **S2a (2026-11-08): done again** at 47c71a6 (merged at a5ac3fd): L17 moved (Lot 57's `Hud` binds P1b's ids without null checks, so S1's page would throw at `new Hud()`; S2a's `sportsbar.html` carries them), L3 and L12 gained additive members, the rest unchanged; the contracts additive; `people/` unchanged; the Retro module still uncommitted. No sum moved. **S1 (2026-11-02): done.** Re-measured at `claude/onfoot` ab9fbe1 (merged at ce67d8f): L2, L3, L5, L7, L9, L11 and L20 moved and are updated in their rows; the rest, the contracts (additive changes only) and the Retro API (RS1 still uncommitted; `RetroWorld` gains `sun`) hold. No sum moved. Both scripts re-run (they now compute the frame from building 61 as the page does: 39 near points, one more than before). Logged in `PROJECT_OC_PROGRESS.md`. `PRESET` is re-synced again at S4. |
| O2 | The `people/` internals the bar relies on, which aren't API: the `lod1` and `lod2` mesh names, `setLod` hiding the other levels with `visible = false`, one shared skeleton, `frustumCulled = false` and `castShadow` per level (`person.ts` lines 447 and 538), the hair meshes' names and program keys | Read in `person.ts` on 2026-10-21 | S1's re-measure reads them again. If they've moved, `visibility.ts` follows them; if a hidden caster can't be made, the costed fallback under "Shadows in three.js 0.160.1" applies | S1 | **S1: closed.** Read again at ab9fbe1, unchanged; the hidden casters stand on them (S1's shadow checks). |
| O3 | The people builder's costs and build times | Lot 57's plan's desktop measurements of 14 October; HD's LOD 2 cost (1.5k) and build time (0.4 s) are **assumed** | S1 builds a person at each level and quality, reads `stats()` and times each build; the costs, the sums, the fill table and owner question 2 follow | S1 | **S1: measured** (the table after "What things cost"): LOD 2 at high quality 1.1k to 1.5k and 0.2 to 0.3 s; every LOD 0 inside 210k and 20 calls; your driver's high LOD 1 11.8k (0.2k over the 11.6k the sums use, inside every margin). Owner question 2's figures stand. **S3a: across the crowd** (`s3a-switch-3.log`, the drawn LOD 1 bodies at `door` after `buildAll()`): at phone quality 6.5k to 9.5k a body (mean 7.8k to 7.9k, the sums' 7.5k), at high quality 8.6k to 14.3k (mean 11.8k, the sums' 11.6k). The sums stay on 7.5k and 11.6k: the means are 0.3k to 0.4k and 0.2k over, at most 2.8k at Low's 7 and 8.2k at Ultra's 41 LOD 1s, inside every margin, and every budget pose measured inside its column with the real bodies. **S3a's repair, re-measured** (`s3a-r2-all.log`): the means 7.8k to 7.9k and 11.7k to 11.8k, so the sums' per-body figure stays exceeded by 0.3k to 0.4k and 0.1k to 0.2k a body; the pass's margin under its row at each pose (calls/triangles): Low door 13/37.4k, tv-east 6/32.0k, stall 20/38.3k, patio 54/111.1k, overhead 7/30.9k; HD 32/93.4k, 23/100.1k, 41/108.0k, 67/224.7k, 32/104.1k; Ultra 115/506.4k, 52/225.7k, 61/232.9k, 83/350.2k, 60/174.0k (the progress log has the 390 x 844 poses and the frames). |
| O4 | The allocations: the venue, the streets, HD's and Ultra's sky, the six item models, Ultra's pool tables and lamps | Allocations with headroom; the streets stand on the script's cost model | S1 measures the venue, streets, trees and sky with `breakdown()`; S2a and S2b the items; S4 the pool spots; an overrun takes its preset's listed fallbacks in order | S1, S2a, S2b, S4 | **S4: the pool spots measured on the final look** (Ultra, `tests/sportsbar-s4.mjs` budgets): each spot's map 54 to 58 calls and 27.2k to 52.8k triangles inside and overhead (its table and lamp 684 of it, the rest the players at its slots), frozen outside; every budget pose's pass and frame within its column with the final materials. **S1: measured** (`breakdown()` at the five poses, the worst of each): the venue 35 to 39 calls and 16.2k to 16.5k at every preset (allocated 40/50k, 50/90k, 60/150k); the near streets 11 to 14 calls and 14.6k to 15.9k with the streams (allocated 11k at Low, 15k at HD and 25k at Ultra: 3.7k over at Low and 0.1k over at HD); all the streets 18 calls and 38.1k at Low (3.1k over its 35k), 18 and 38.5k at HD, 29 and 78.2k at Ultra; the trees 4 calls, 3.7k and 9.5k; the sky 4 calls, 2.0k. The streets' Low overrun is far smaller than the venue's underrun (33.5k), so every pose's pass stays inside its "without people or items" row (the progress log has every pose) and no fallback was taken. The items wait for S2a and S2b; the pool spots' tables and lamps are 228 triangles each. **S1's repair:** Low's rows re-allocated (the venue 50k to 45k, all the streets 35k to 40k; the near set's row at Low and HD 11k and 15k to 16k), the sums unchanged (see under "The allocations"); with the repair's ceiling and pool tables the venue is 35 to 39 calls and 17.1k to 19.1k at every preset, and each pool spot's table and lamp 684 triangles. The suite checks all the streets as built at every preset and the venue, the streets and the trees as drawn at every budget pose against these rows. **S2a: the items measured** (`tests/sportsbar-s2a.mjs`): per instance glass 19, basket 20, disc 16, ball 32, band 16, stick 12 at Low and 40, 44, 31, 128, 32, 24 at HD and Ultra, all within their rows; with every model at its cap, 6 calls and 5.7k at Low and 13.9k at HD and Ultra (rows 6.0k and 14.1k) at every budget pose. **S2b: the game pieces measured in play** (`tests/sportsbar-s2b.mjs`, the budgets group at 844 x 390, the five budget poses at each preset, with a game of each kind set up: pool table 1 broken and aiming, dartboard 1 with two darts in, the shuffleboard with three pucks down and the next waiting, pool table 2 racked): 31 balls, 14 bands, 5 discs and 5 sticks, in 4 of the six meshes, 4 calls and 1.4k at Low and 4.7k at HD and Ultra (the glass and basket meshes, at count 0, draw nothing); at their caps again 6 calls, 5.7k and 13.9k. Every pose's pass is within the sums' column with the pieces in play and with every model at its cap, and less the people and items within its "without people or items" row (Low inside 72 to 79 calls and 92k to 101k of 118 and 203.9k; HD outside at the stall 111 and 267k of 176 and 449.5k; Ultra outside at the stall 145 and 621k of 246 and 1,086k: the progress log has every pose). With the three games set up, `breakdown()` changes only in the item meshes (a fixed camera over the games: 110 calls and 162.5k without the pieces, 114 and 163.9k with them). The house player is S2b's third staff body, built at load: staff 3 calls and 21.8k at Low, 33.3k at HD and Ultra, within the people the sums count. **S2b's repair:** the shuffleboard's painted zone numbers (12 strokes in the markings batch) add about 0.2k triangles to the venue and no call (the same fixed camera: 110 calls and 162.7k without the pieces, 162.5k before); the budget poses weren't re-run for it (in S2b's budget run the closest any pose came to a row was 3 calls and 31.8k triangles under it, Low at `tv-east` less the people and items, and the numbers add no call). |
| O5 | The street triangles | `sportsbar_sets.py`'s cost model: near 9,850, far 23,522 simple and 61,630 full (9,862, 23,522 and 61,612 with the frame computed from building 61, S1). It counts every pier, the ones the pier rule leaves out included, so it's high by 32 triangles a skipped pier (the script prints how many) | S1's `breakdown()` of the built near and far sets | S1 | **S1: measured.** The built near set is 14.6k to 15.9k (the cost model said 9.9k plus 0.4k to 1.6k of streams: the ramps are sampled every 8 m and the raised pieces carry their own marking ribbons), the far set 23.4k simple and 62.3k in full (the model: 23.5k and 61.6k). |
| O6 | The post quads (bloom 13, output 1, GTAO 3 besides its normal pass) | Read from three.js 0.160.1's passes, not measured | S4 measures the final post chains | S4 | **S4: measured on the final chains** (`tests/sportsbar-s4.mjs`, budgets, every pose: frame less the pass, the updating maps and GTAO's normal pass): Low 1 call and 2 triangles (the Retro pass's quad), HD 15 (bloom 13, output 1, the grade 1), Ultra 19 (GTAO 4, bloom 13, output 1, the grade 1). **S1: measured on S1's chains** (`tests/sportsbar.mjs`, the budgets group: one frame's `renderer.info` less the pass, the AO pass and the maps): 14 calls at HD (bloom 13, output 1, as read) and 18 at Ultra at every pose (GTAO 4 besides its normal pass, one more than read). S4 measures the final chains again. |
| O7 | Frame rates here: about 2 fps at Low and 0.3 fps at HD and Ultra under SwiftShader, and the 3 slow warm-up frames after a load or a switch (108 s for three frames on High, 271 s on Ultra) | The game's figures in `PROJECT_OC_PROGRESS.md`, **assumed** for the bar's page, which isn't built | S1 logs the page's own rates and warm-up at each preset; S3a's marks are taken from its own logged frames, never from these figures | S1, S3a | **S1: logged** (`node tests/sportsbar.mjs --only=rates`, 844 x 390, the `door` pose, this machine at a load of about 15): after a switch, the 3 warm-up frames took 6.4 s at Low, 8.6 s at HD and 19.0 s at Ultra; then 0.94, 1.81 and 3.35 s a frame (1.06, 0.55 and 0.30 fps); the page's own CPU per frame 1.5, 4.1 and 9.2 ms. S1's repair, on its final build (a load of about 8): the 3 warm-up frames 2.0, 2.8 and 4.5 s, then 1.04, 0.76 and 0.39 fps, the page's CPU 1.6, 7.6 and 7.1 ms a frame (`tests/out/sportsbar/logs/s1-r2-final.log`). The game's figures above stand for the game; S3a's marks use the bar's own logs. **S3a: logged** from the bar's own build log (`tests/sportsbar-s3a.mjs`, the builds group, 844 x 390, Saturday 21:00, from the load, a load of 13 to 21 here): the 3 warm-up frames took 5.0, 4.5 and 1.4 s at Low, 6.7, 7.4 and 2.7 s at HD and 8.7, 19.9 and 4.5 s at Ultra; then the median frame less its build (F) was 0.88 s at Low, 2.21 s at HD and 4.37 s at Ultra. S3a's marks use these. **Re-run after the repair** (`s3a-r2-all.log`, a load of about 14): warm-up 1.9, 3.5 and 2.0 s at Low, 3.3, 6.5 and 2.1 s at HD, 3.7, 10.9 and 5.4 s at Ultra; F 0.94, 2.14 and 3.89 s. |
| O8 | The fill times (about 46 s, 2.5 min and 5.9 min at 30 fps) and any phone's | Arithmetic and a frame-by-frame simulation from the desktop build times, with the casters' LOD 1 builds at their most (HD 5, Ultra 35); a phone is slower by an amount nobody has measured | S3a's build log records the real times on this machine; no phone run is possible here, and none is claimed | S3a | **S3a: measured here.** At Low the room reached its cap from the load in 31 background builds (26 at LOD 2, 5 at LOD 1, after the atlas eight and the staff at load) over a span of 55.1 s after the 3 warm-up frames, the builds themselves 11.78 s of it. At HD and Ultra the first 30 builds (all LOD 2) took 71.8 s and 131.5 s of span (6.43 s and 8.02 s of building); the full rooms there are measured through `buildAll()` at the poses. No phone was run. **Re-run after the repair:** Low 31 builds (26 LOD 2, 5 LOD 1) over 43.7 s of span (7.9 s of building); HD and Ultra's first 30 over 75.9 s and 121.8 s (6.93 s and 6.15 s of building). |
| O9 | The hidden casters and the per-light members ("Shadows in three.js 0.160.1") | Read from three.js 0.160.1's source in `node_modules/three` (`WebGLRenderer.js`, `WebGLShadowMap.js`, `GTAOPass.js`); not yet run on a page | S1: your avatar's shadow in first and third person at HD and Ultra, in screenshots and in `stats().maps`; S3a: each pool spot's members in `vis()` and its calls and triangles in `stats().maps`. If the hooks fail, the costed fallback (your avatar's LOD 0 casts itself; in first person no avatar shadow, logged) | S1, S3a | **S1's part: done.** Your avatar's hidden casters work at HD and Ultra, first and third person: at every budget pose the sun's map drops by the caster's own 11,762 triangles when the test turns its `castShadow` off, the caster draws 1 call and 0 triangles in the pass in first person and under the Ultra LOD 0, and no LOD 0 mesh casts; the shadow screenshots are in the progress log. S3a's part (the pool spots' people) is open; S1 checked the pool spots' own members: each map draws only its table and lamp (228 triangles; 684 since S1's repair gave the tables rails, cushions, pockets and sights), every other caster an empty call. **S3a's part: done.** At Ultra inside and overhead each pool spot's map draws its table and lamp and the people at its slots by their LOD 1 (`vis().people`: 1 to 4 people a table, a hidden LOD 1 under a LOD 2 where drawn at LOD 2), and nothing else: 11.5k to 46.4k triangles a map (row 98.8k) at every pose; frozen outside (684 triangles, the map last drawn). The sun's map takes the casting people (19 at Ultra, 2 to 5 at HD, the nearest outside the unit with a LOD 1 built) by their LOD 1 alone; `castingNotLod1` was empty at every pose (no LOD 2 or LOD 0 mesh casting). |
| O10 | The empty calls the per-light members and the hidden casters cost, and their CPU | Upper bounds: every mesh with `castShadow` on counted as tested in each pool spot's map (165 empty a map inside, 175 overhead), and every caster but your avatar counted as drawn at LOD 2 (a hidden LOD 1 in each colour pass: HD 5, Ultra up to 35); the CPU of an empty call (a program bind and its uniforms) is unmeasured | S3a and S4 measure each map at `door` and `overhead` against the sums and log the frame's CPU ms; if it runs over, Ultra's fourth fallback turns the pool spots' maps off | S3a, S4 | **S4's part: measured on the final look** (`tests/sportsbar-s4.mjs`, the `o38` group's O10 check, Ultra, Saturday 21:00, build 3638807f): each pool spot's map 49 to 51 calls at `door` and `overhead` (the plan's upper bounds 177 and 187); `vis()` listed 2 casting members a map at the sample (its table and lamp), so about 47 to 49 are empty calls; 684 to 28.2k triangles (the players at its slots when there). Every budget pose's frame within its row at every preset (the budgets group, 21 poses: the tightest Ultra portrait `overhead` 707 calls and 2.71M of 1,185 and 3.40M); the page's frame CPU 3 to 7 ms at Low, 6.5 to 23 ms at HD and Ultra in frames without a body build. The empty calls' CPU still isn't separated from the frame's. **S3a's part: measured** (`stats().maps`, the budget poses): each pool spot's map at Ultra is 52 to 57 calls inside and overhead (the plan's upper bound 177 and 187), of which 3 to 12 draw; the sun's map 37 to 41 calls at HD inside, 69 to 74 outside and overhead, 61 to 96 at Ultra; every pose's whole frame inside its row (the tightest: HD overhead 274 calls and 771.7k of 374 and 1,014.5k; Ultra overhead 686 and 2,664.5k of 1,185 and 3,396.7k). The empty calls' CPU isn't separated from the frame's: the page's frame CPU was 5 to 18 ms in frames with no build. S4 measures again on its final chains. **S3b's budget run** (groups talking, 5 or 6 guests' matches): each pool spot's map at Ultra 53 to 58 calls and 12.3k to 49.2k triangles inside and overhead (frozen at 684 outside), the sun's map 40 to 41 calls at HD inside and 69 to 74 outside and overhead, 66 to 97 at Ultra; every pose's frame inside its row (the tightest: HD `overhead` 278 calls and 759.9k of 374 and 1,014.5k; Ultra portrait `overhead` 706 and 2,664.1k of 1,185 and 3,396.7k). |
| O11 | The shadow maps drawn once a frame | three.js 0.160.1 redraws them in every `renderer.render`, and GTAO's normal pass is one; the bar's page turns `shadowMap.autoUpdate` off and asks for one update a frame | S1's check that a frame's `renderer.info` is the pass, each map once, GTAO's normal pass and the post | S1 | **S1: closed.** At every HD and Ultra pose, one frame's `renderer.info` equals the pass, at Ultra GTAO's normal pass as drawn (`stats().ao`: 59 to 117 calls, the pass less the lines, points, see-through overlays and meshes without normals it leaves out; see O34), each updating map once, and 14 post calls at HD or 18 at Ultra, within 1%. |
| O12 | S3a's span bound (1.7) for the background builds | Exact for frames at their median non-build time (a build, its gap and the frames it waits for are at most 5/3 of the reference); a frame-by-frame simulation gives 1.0 to 1.4 at a steady 30, 2 and 0.3 fps. The gap and "never idle" marks are exact at any frame rate | S3a runs the marks on its logs. If a run that passes the gap and never-idle marks still exceeds 1.7 only because its frames were irregular, the builder replays the rule on the logged frames, records the replayed ratio as that run's bound and says so in the progress log | S3a | **S3a: closed.** The marks pass on the logged frames with no replay: the span ratio (span over the sum of max(F, 3d)) 1.316 at Low, 1.083 at HD and 1.004 at Ultra from the load, and 1.133 for the timed Low-to-HD switch; no frame with two builds, the gap met at every build (at least 1.01, 1.52, 1.83 and 2.01 times the need), no idle frame. **Re-run after the repair:** 1.335, 1.183, 1.044 and 1.063 (the switch), the gap at least 1.04, 2.18, 4.94 and 1.73 times the need, no frame with two, no idle frame. |
| O13 | The run time of S3a's "A change of graphics" here | Six switches, each with 3 slow warm-up frames (O7), about 15 to 30 min under SwiftShader, an estimate | S3a logs it; the timed builds start after each switch's warm-up frames | S3a | **S3a: logged.** The six switches (and the join, the timed Low-to-HD run and a held guest's tap) took 8 min 9 s here (`s3a-switch-3.log`, 06:34 to 06:42 UTC); behind each sheet: 2.5 s to HD from Low, 2.5 s to Ultra from Low (plus your avatar's close-up), 4.7 s to Low from HD or Ultra, and 1 to 8 ms between HD and Ultra. **Re-run after the repair** (`s3a-r2-all.log`): the switch group's checks took 8 min; behind each sheet 2.4 s to HD from Low, 5.5 s to Ultra from Low, 5.4 s and 10.6 s to Low from HD and Ultra (a load of about 14), 0 to 1 ms between HD and Ultra. |
| O14 | Held guests and staff going off shift (the live cap on a switch, under "People are slow to build" and "Fillers") | New design in this plan; Lot 57's spec has nothing like it | S3a builds them and checks them (the crowd, filler and change-of-graphics checks) | S3a | **S3a: built and checked** (the switch group, 10 of 10): going down the farthest units are held (Ultra to Low held 59 guests 10.1 to 30.1 m away, 12 regulars and 19 standing among them; Ultra to HD 30, 19.4 to 30.1 m), never your party; going up held guests come back first (Low to Ultra: 59 back, no filler made live) and fillers after; the staff over Low's five go off shift (their jobs re-queued); a held guest tapped comes back as themselves under the cap. **S3a's repair:** the switch log records each held guest's unit distance, every live guest's after the hold and the room before anyone came back, and the check asserts the units' rule (the nearest held unit at least as far as the farthest live one: 9.22 m and 9.22 m to Low from Ultra and from HD, 19.24 m and 19.24 m to HD from Ultra, one table split at the cut) and, going up, every held guest back before any filler was made live (Low to HD 20 of 20, HD to Ultra 11 of 11, Low to Ultra 59 of 59). |
| O15 | The Retro style module (RS1) | Uncommitted on `claude/modes`; its API read at about 10:35 UTC (`style.ts` 5a1598bdd2), changed since (e606208d78, 10:53) | S1 re-reads the API; S4 turns Retro on after `claude/modes` merges, or ships Low with standard materials at full resolution and says so in the handoff | S1, S4 | **S1's part: done.** Re-read on 2026-11-02: still uncommitted on `claude/modes`; the API the bar uses holds (`RetroWorld` gains an optional `sun`). The S1 page's Low draws the standard materials at full resolution (render scale 1, pixel ratio 1 to 2, no shadow map), as this row allows; S4 turns Retro on or says so in the handoff. **S4: done another way.** RS1 still hasn't landed (`origin` has no `claude/modes`; `claude/modes-trim` has no `style.ts`). Lot 57's P1d built the same design as `lot57/retro.ts`, and the bar's Low draws through it (`engine/retro.ts`, `look.ts`): toon materials, ink, the banded sky, the palette and dither, at full resolution, so the two venues share one Retro look. The `look` check: at Low 140 meshes styled and 85 toon materials, pixel ratio at least 1, scale 1, no composer; at HD and Ultra detached (0 styled). RS1 replaces it for both pages at E0 when it lands. |
| O16 | The hair finding: a LOD 0's toon hair cap and hair cards wouldn't compile, so they're `retroSkip` | The hooks' text read and resolved against the toon shader; no GLSL compiled | S3a's forced LOD 0 run at Low fails on any shader error; the handoff asks RS1 to make the hook-fit test catch such a hook | S3a | **S3a: the shader half done.** At Low, after a 30 sim-minute fast-forward and every pose, one NPC forced to LOD 0 in view (17 calls, 65.8k triangles; its `hair-cap` and `hair-cards` marked `retroSkip`) compiled with no shader or `WebGLProgram` error (`renderer.debug.onShaderError` watched). The toon half can't run until the Retro module lands (O15); the handoff asks RS1 for the hook-fit test (item 13). |
| O17 | No NPC's face moves (no NPC LOD 0) | A LOD 0 is one synchronous build of 4.6 s or 7 to 9.5 s | Owner question 2 | The owner; S3a applies the answer | **S3a: applied as planned** (no answer yet): the build queue never builds an NPC LOD 0 and the draw rule never asks for one; `people()` and `vis()` report NPCs at LOD 0 (0 in every S3a check and pose). Only the Low shader check forces one, on purpose. |
| O18 | Low draws no sun shadows, unlike the game's `RETRO` preset and decision 15's "hard shadows" | The plan's choice, for Low's budget | Owner question 1 | The owner; S4 applies the answer | **S4: still open** (no answer): the bar's Low draws no sun map; Lot 57's P1d Low now draws a 1024 hard map, written up under the bar's Low row. |
| O19 | Our unit's extent (the arm's east 36 m) and the patio on unmapped paving | **Assumptions**: the data doesn't divide the building, and nothing is mapped on the strip | They stay ours and are built as planned; only the owner or new open data can change them | (stays an assumption) |
| O20 | The lot: S0-data's derived lot, 55 to 62 stalls, and the 0.84 fill bias | The derived lot, our stall layout and L6's fill rule as measured | S1 lays out the stalls, counts them and recomputes 0.84 from the re-measured rule | S1 | **S1: closed.** 55 stalls in four rows (every one facing 0 or pi; aisle 416's line keeps three of the south row out), your stall the north row's nearest the routes' end; L6's rule, unchanged, gives these stalls a mean bias of 0.834, which the page computes at load and divides by. |
| O21 | The walk grid, the lane path and the front's clearances | `sportsbar_zones.py`'s model of L12's grid, and shapely on the plan's numbers | S1 runs the same tests on the built colliders and Lot 57's real grid at the page's offset, and the front's from `layout()` | S1 | **S1: closed.** On the built colliders and Lot 57's real grid at the page's offset: all 137 stand points (the 103 modelled and the 34 standing, pool and darts spots) within 0.413 m of a reachable cell, H 0.052 m, no reachable cell in the lane or the flap (also with them painted back in); the lane path clears every collider but the gate by 0.10 m; the front from `layout()`: walk 0.40 m, ramp 0.41 m, bikes 0.81 m, planters 1.00 and 1.02 m, patio 1.88 m from aisle 416's ribbon, the ribbon 3.72 m from building 61. |
| O22 | The I-5's drawing: the bridge rule, piers left out over drawn ribbons, the Katella slab under the decks, and the ground the ramps meet (the 60 m terrain cells smear the embankments) | The script's rule on the slice | S1's "The I-5 is drawn" check on the built sets, and its street and door screenshots from the patio and Katella | S1 | **S1: closed.** "The I-5 is drawn" passes on the built sets (the five carriageway pieces 14 m and seven links 8 m wide, decks at 7.6 m, 98 piers built and 33 left out, 19 of them near, as the script prints; no built pier meets a drawn ribbon; 393 connectors with one height each; 58 crossings without a junction, all 5.5 m apart or in one of the 5 tunnel spans). Screenshots from the patio rail and from Katella are under S1 in the progress log. |
| O23 | Simulation CPU (2.5, 3 and 4 ms), the 6 decisions' 0.4 ms, the code size (180 KB), the first walkable frame (under 6 s) | Targets and estimates | S1 times the first frame; S3a reports simulation and decision ms; S4 the code size | S1, S3a, S4 | **S4's part: the code size measured.** The built page is 1,823,919 bytes (609,823 gzipped), its script 1,789,117 bytes with three.js, the slice and the people builder in it. The bar's own code, bundled and minified on its own (three.js and the JSON external): `venues/sportsbar/` 400.5 KB and the `engine/` code the bar wrote 113.8 KB, 514 KB together, against the 180 KB estimate (about 2.9 times); the whole bundle without three.js 848 KB (309 KB gzipped). Not cut in S4. **S1's part: logged.** The first walkable frame (`buildMs`, load to ready) took 11.5 s to 14.8 s at Low here, on the loaded machine; the 6 s target is a desktop estimate, not measured here. **S3a's part: logged** (the budget poses and the 30 sim-minute run): the crowd's step 0.1 to 0.9 ms a frame (one 4.3 ms), its drawing 0.4 to 2.8 ms a frame without the build in it; a frame's decisions (one batch of up to 6) 0.15 to 0.35 ms on average (the slowest batch 5.1 ms of 400 batches), against the 0.4 ms desktop target, under SwiftShader on this loaded machine; the page's whole frame CPU 5 to 18 ms in frames with no build, and 255 to 1,238 ms in frames a LOD 1 build landed in (the build log has each). **S3a's repair:** a batch 0.408 ms on average in the 30 sim-minute run (the slowest 5.3 ms of 400); the crowd's own frame, with the review's per-frame allocations gone, over many real frames: 0.9 ms median (3.1 ms at the 90th percentile) at Low's door and 2.2 ms (3.9 ms) at Ultra's, single frames up to 19 and 120 ms (`s3a-r2-crowdframe.log`). **S3b: with people's adverts** (up to 8 people and 48 of their adverts a decision, 43 adverts at most in 1,048 decisions), a batch took 0.52 to 0.53 ms on average at the budget poses (S3a's repair 0.41 ms; the desktop target 0.4 ms), the crowd's step 0.2 to 1.4 ms; this machine, under SwiftShader, at a load of 5 to 23 (`PROJECT_OC_PROGRESS.md`, S3b). **S3b repair:** with the pairs looked up by id (no key strings), the person adverts' log built only when a check asks, heads read into a scratch vector and the matches stepped without a copy, the mean of the last 400 batches was 0.306 to 0.308 ms at Low's seven budget poses and 0.328 ms at HD's and Ultra's (the same run of 21 poses after a 30 sim-minute fast-forward; the earlier S3b build's Low run gave 0.46 ms), under the 0.4 ms desktop target; this machine at a load of about 8 (`s3b-r2-budgets-shots.log`). |
| O24 | The utility arithmetic (about 99% choose a drink when thirsty) | The formulas as written | S3a's "needs drive choices" check, at 70% | S3a | **S3a: closed.** `engine/sim/autonomy.ts` reproduces the worked arithmetic exactly (`tests/sportsbar-crowd.mjs`: watching 70.46, the drink 28.94 without the urgent rule and 58.94 with it, water 47.35, watching plain 25.46, the bar screens 6.72, table service 73.57, 28.33 at thirst 45 and 24.36 at 50), and the top-three draw picks a drink-tagged action 0.9882 of the time over 20,000 seeded decisions (the plan's 0.988). On the page (Low, Saturday 21:00, `tests/sportsbar-s3a.mjs`, the checks group): 16 of 18 thirsty guests (88.9%), 5 of 5 hungry ones and 15 of 15 bored ones chose a drink-, food- or fun-tagged action within their next two decisions. |
| O25 | Lot 57's P1b and P1c (Order, Join, Leave, held items; NPCs, groups, the crowd, staff) | Not written yet | If they haven't landed by S2a and S3a, the bar writes them in `engine/` from Lot 57's spec and says so in the handoff | S2a, S3a | **S3b:** the talking groups now form and change across parties (`engine/sim/groups.ts` gains joining and leaving; the bar's `social.ts` keeps who's in which group); Lot 57's Join is the bar's own through `social.ts`. **S3a: P1c not adopted.** Its crowd (`lot57/npcs.ts`, `crowdview.ts`) is bound to Lot 57's venue and draws people its own way (per-person impostors, worker builds), so the bar keeps the plan's atlas eight and time budget and writes Lot 57's group rules into `engine/sim/groups.ts` (the handoff says so; E0 keeps one copy). Neither page has the murmur: no audio is built on either page. **S2a: landed** (`claude/onfoot` 7d94139 and 47c71a6, merged at a5ac3fd). The bar uses P1b's order sheet, captions and holding chip through `Hud`; it keeps its own instanced held items (`engine/sim/held.ts`: P1b's items are three meshes each) and its own ordering (the action queue and two scripted staff), since P1b's `doings.ts` is bound to Lot 57's venue and crowd (the module map's P1b and P1c row; the handoff says so). P1c's people are S3a's to adopt. |
| O26 | E0, the move into `engine/` | Waits for Lot 57's P1d to be committed | S4, or whoever next touches both venues | S4 or later | **S4: not run.** P1d is committed and merged (5c572f6), but this run's rules forbid edits to `lot57/`, `src/onfoot/main.ts`, `index.html` and `people/`, and the `claude/venues-in-game` lane is turning both pages' `main.ts` into mountable modules; E0 stays the first task of whoever next touches both venues (handoff item 15). |
| O27 | The names: "Stoppage Time" and the fictional leagues and teams | One web search each, not a trademark search; the blocklist | Searched again before anything ships; the blocklist test runs in every phase | S4, before release | **S4: searched again** (2026-11-09, three web searches, not a trademark search): no sports bar called "Stoppage Time" in Anaheim, Orange County or in general (the nearest, a bar called Extra Time in Sheffield, England); "Marigold League", "Canyon Gridiron Circuit", "Bluffside Undertow" and "Arroyo Kestrels" found nothing. The blocklist test ran (`tests/sportsbar-social.mjs`: no line offers a bet or odds or says LIVE). A trademark search before release is still open. |
| O28 | Lot 57's own shadow flaws: its first-person body on layer 1 casts nothing, and at Ultra its maps are drawn twice a frame (GTAO's normal pass draws them again) | Its `main.ts` as read (3ab822eb73, 11:09 UTC) and three.js 0.160.1 | Not the bar's to change before E0: the handoff carries both to Lot 57's owners | S1 writes the handoff note | **S1: closed.** The note is in `PROJECT_OC_HANDOFF.md` ("For Lot 57's owners"). |
| O29 | Ultra's entitlement (RS2) | Not landed; test hooks set Ultra in test builds | S4 reads the shared entitlement, with no price and no purchase path | S4 | **S4: read as far as it exists.** RS2's shared entitlement isn't on a kept commit (only a WIP `src/store/entitlements.ts` on `claude/wip-modes`), so `ultra.ts` reads, in order, the game's settings' owner flag, this device's owner flag and the test build's `?ultra=1`; RS2's reader goes first when it lands. Checked: a locked Ultra reads "Ultra · locked", a tap changes nothing, and no amount, "buy", "purchase", "price" or "subscribe" is on the page; the settings' owner flag unlocks it. |
| O30 | Phones | Nothing in this plan has run on a phone | The budgets stay targets until the owner runs one; the handoff asks for it | (the owner) |
| O31 | The exits and routes ("Joining the game later") | S0-data's `sportsbar-freeway-link.json`, still being refined when this was written | The file is authoritative; J1, in the game's workflow, reads it as it then stands | J1 (after S4) |
| O32 | Cards (fillers, held guests and unbuilt people) reading as people through the glazing and from above | A design claim, unseen | S3a's `door`, `stall`, `patio` and overhead screenshots are looked at; the mitigations are under "Risks" (8 directions, three poses, the promotion radius) | S3a | **S3a: looked at.** From the patio (`s3a-patio-low-844x390-r1.png`) the people inside, cards and bodies, read as people through the south windows; from overhead on a packed Friday (`s3a-overhead-friday-1280x720-r1.png`) the room reads as full; at the door (`s3a-door-low-844x390-r1.png`) the far end's cards read as a crowd. The `stall` pose faces the unit's north wall at its corner, so no glazing is in view from there (`s3a-stall-low-844x390-r1.png`). A first build sampled the atlas at the wrong cell size, so cards showed the next cell's legs (a guest seemed sunk to the shoulders); fixed before these shots. Shot again after the repair (`-r2`), looked at: the same reading. |
| O33 | The bar's new clips (drink, eat, dances, cheer, groan, clap, the game clips) looking right on a rig built for talking, walking and sitting | Procedural, unmade | S2a and S2b ship the clips that read well and write any that don't up in the handoff for the design review queue | S2a, S2b | **S2a's part: shipped, looked at** (`tests/out/sportsbar/s2a-clip-*.png`): cheer and arm pump read clearly, clap reads (the hands meet a little high), drink and eat bring the hand to the chin; sway and two-step read only in motion; groan reads more as hands behind the head than on it. The groan and the two quiet dances are written up in `PROJECT_OC_HANDOFF.md` for the design review queue. **S2b's part: shipped, looked at** (`tests/out/sportsbar/s2b-clip-*-r2.png`, from the side): the dart throw (the dart up by the eye, the elbow up) and the shuffleboard slide (a lean and a long forward reach) read well; the pool stance reads as a lean over the table but the cue arm hangs rather than drawing back, and the pool shot's forearm swing barely shows from the side (S2b's repair hides your own avatar in the pool camera's view, where it stood just under the camera; Rocío's are seen from your own view on her turns; the cue is drawn on its own, not in either player's hands, and goes to the same design pass). Each plays at LOD 0, 1 and 2 (`tests/sportsbar-s2b.mjs`), `people/` untouched. The pool stance and shot are written up in `PROJECT_OC_HANDOFF.md` for the design review queue. |
| O34 | GTAO and the ground's depth (found in S1's screenshots) | At Ultra, GTAO's normal pass drew the lot lights' pools and the game's mountain ring, which carry no normals, as surfaces facing nowhere: the lot under the pools went near black at noon and the mountains dark slate. At 844 x 390 on Low, the 3200 m ground quad drew over the lot's asphalt 4.2 cm above it from the spawn | Fixed on the bar's page in S1: the AO pass leaves out every mesh with no normals or no depth write (`applyQuality`), and the ground's material has a polygon offset pushing it back (`mats.ts`); `stats().ao` measures the AO pass as drawn, and the budgets check uses it. Lot 57's page shares both: the handoff tells its owners | S1 | **S1: closed** on the bar's page (`tests/out/sportsbar/probe/`, before and after); Lot 57's copy is its owners' (`PROJECT_OC_HANDOFF.md`, "For Lot 57's owners", items 3 and 4). |
| O35 | Guests' darts and shuffleboard matches on the physics (found building S3b) | S3b plays guests' pool on the table's physics while it's on screen or within 15 m and resolves it statistically otherwise, as planned; guests' darts and shuffleboard are resolved statistically on screen too (each turn's score from the thrower's skill, the throw and slide clips played; their pieces aren't drawn) | Put guests' darts (`DartsGame`, the house's throw with each side's competitiveness) and shuffleboard (`ShuffleGame`) on the spots' physics while on screen, with their pieces drawn, as the pool tables do | S3b (repair) | **S3b repair: closed.** Guests' darts and shuffleboard are on the spots' physics while on screen or within 15 m (`DartsSpot` and `ShuffleSpot` in `games.ts`: the house's throw model and the plan's NPC slide, each side's competitiveness; darts and pucks drawn as instances) and statistical otherwise, changing mode only between turns or frames. Checked on the page (`tests/sportsbar-s3b.mjs`, games group; `s3b-r2-low-*.log`) and seen in `s3b-npc-darts-1280x720-r2.png` and `s3b-npc-shuffle-1280x720-r2.png`. |
| O36 | Guests take every game spot on a busy night (found building S3b) | With people's adverts on, a Challenge advertises its game's deltas (pool's fun 40 x p) and outbids most adverts for the competitive: on a Saturday 21:00 room every pool table, board and the shuffleboard was in use within 3 sim minutes, and 5 or 6 matches were on at every budget pose (10 to 12 of Low's 31 guests). Your own game then waits for a spot (the radial offers Watch pool on a busy table) | Watch it in play; if it reads as too many, tune within the plan (the play adverts' 5 to 8 minutes, a cap on guests' matches, or a spot kept free for you), with the owner's view | S3b (repair) | **S3b repair: closed** (a spot kept free for you). Guests never take the last free pool table or dartboard (your own game of a kind counts), a spot you chose is held while you walk there, and a spot guests are using answers a tap with Watch and "you're next" (nobody else starts there when their match ends). Measured at Saturday 21:00 (Low, week 43, `seed(1)`): after 5 and after 15 sim minutes, pool-2 and darts-3 free for you (Play in their menus), the other four spots in guests' matches, and Challenge offered to 12 of 12 guests checked; your game started from the menu's Play on each kind with no guest moved (`s3b-r2-busy.log`, `s3b-r2-low-*.log`). Whether four matches read as too many is still the owner's to judge in play. |
| O37 | Friendship climbs fast within one visit (found reviewing S3b) | The plan's updates allow it: accepted Jokes one after another (+9 each, k 0.35) take a stranger to Good friend (friendship 90) in one visit; nothing limits repeats of one interaction | S4 weighs it with the owner: diminishing returns for the same interaction with the same person in a short time, or a per-visit cap on friendship's rise; the tests' hand-worked numbers move with any change | S4 | **S4: carried to the owner** as owner question 3 (no change made: it changes how the bar plays, and the plan asks S4 to weigh it with the owner, who wasn't available to this run). |
| O38 | Ultra's fillers and the listeners' facing (found reviewing S3b) | At S3b the review counted 99 fillers at Ultra (110 at S3a; the target 130) and listeners facing the speaker in 76% of samples (98% before visitors stood beside the person they came to; the floor 70%); the repair's runs measured 73% and 92% on two builds. The repair's S3a fillers check at Saturday 21:00 (passing): Ultra live 90 + held 0 + fillers 22 = 112 of 130, HD 60 + 2 + 59 = 121, Low 31 + 9 + 64 = 104, each with every free eligible slot filled (`s3b-r2-regress-s3a.log`) | S4 looks at where Ultra's fillers go once guests' games and circles take floor, and at where a visitor stands by a seated group (facing for the seated members), and logs both | S4 | **S4: looked at and logged** (`tests/sportsbar-s4.mjs --only=o38`, Ultra, Saturday 21:00, week 43, seed 1, 30 sim minutes in): live 100 + held 8 + fillers 2 = 110 of the target 130, both fillers on patio rail stools, none inside, with 4 guests' games and 27 talking groups (2 to 4 people) on the floor: once games and circles take floor, every free eligible slot is taken and Ultra's room sits 20 under its target. The listeners faced their speaker in 925 of 1,025 body samples (90.2%), sampled S3b's way (`door`, `tv-east`, `overhead`, 12 frames each); a first sampling with fast-forwards between the samples read 60.2% because heads hadn't turned yet (not S3b's method). Whether 110 reads as full enough at Ultra is for the owner's eye; no change made. |

## Ground rules

Lot 57's rules apply unchanged (`PROJECT_OC_ON_FOOT.md`, "Ground rules"). The bar adds these:

- **Our own sports bar.**
  - Our name, sign, facade, interior, menu, uniforms and trade dress.
  - The real bar's name, logo, sign, menu and look are never used. This plan was written from open map data alone; no
    photos of the real bar were used, so its interior can't be copied.
  - The name is one constant, so it can be swapped if the owner ever gets permission.
- **No real sports.**
  - The screens show our own fictional leagues and teams. There are no real leagues, teams, players, broadcasters,
    channel brands, tournaments or trophies.
  - No player names appear at all, only shirt numbers.
  - No betting: no odds, no lines and no wagering of any kind, on the screens or on the bar's own games.
- **Nothing is live.**
  - The crowd, the matches, the scores, the hours, the events and the people are simulated from the time of day and
    the day of the week.
  - Every screen and every chip says so. No broadcast graphic ever says "LIVE".
- **No real money.**
  - Ordering for yourself is free, as at Lot 57.
  - Buying a round costs house tokens. They are earned in the bar, can't be bought and have no cash value.
- **The player doesn't drink and drive.**
  - The player's menu is alcohol-free, because you drove here and you'll drive away.
  - NPCs may hold plain, unlabelled glasses as part of the scene.
  - Nothing rewards drinking, and nobody is ever shown drunk.
- **No borrowed game dress.**
  - "Sims-like" describes the genre in our own docs only. It never appears in the UI, the store copy or marketing.
  - None of that series' marks or signature looks are used: no diamond over heads, no invented gibberish language, no
    copied menu art.
- **Map data from OpenStreetMap through Overture only**, credited (ODbL). Never Google or Apple maps. The owner's
  screenshot only identified the place.
- **Made in code.** Every model, texture, animation and sound is generated in code. The page loads no downloaded
  models, textures, voices, fonts or motion capture.
- **Adults only, no romance.** Everyone is 21 to 75, as the people builder makes them. The relationships are
  friendships; there's no flirting, dating or romance system.

## The venue: Stoppage Time

### The name

Three original names, none of which can be confused with the real one:
- None uses a surname, an ampersand, the letter-pair alliteration of the real name, or any reference to left-handedness.
- None contains "Lopez", "Lefty" or "Southpaw".

| Candidate | Why it fits | Search (one web search each, 2026-10-21) |
| --- | --- | --- |
| **Stoppage Time** (default) | The soccer term for the minutes added at the end of a half. It's also where drivers stop for a while. The glyph writes itself: a lit added-time board reading "+3". Fútbol is big in Anaheim. | No sports bar of that name found in California. |
| The Overpass Sports Club | The I-5's Katella Avenue overpass is in view from the patio, and the game is about freeways. | None found in Anaheim, Orange County or California. Drawback: our docs already use "Overpass" for OpenStreetMap's Overpass API. |
| Fifth Down | A gridiron in-joke (there's no fifth down) and a nod to the 5 next door. | No bar of that name found. A "4th Down" bar existed in Brooklyn. Drawback: it's football-only. |

**Default: Stoppage Time.**
- **The constant.** It lives in one place, `src/onfoot/venues/sportsbar/brand.ts`:
  `export const BAR_NAME = 'Stoppage Time'` and `export const BAR_TAGLINE = 'Sports Bar · Patio · Games'`.
- **Where it's read from.** Every sign, menu, card, toast and line reads it from there.
- **The identifier.** The venue's id in code and data is the neutral `sportsbar`, as S0-data named the files.
- **Searching.** These were quick web searches, not a trademark search. Search all three again before anything ships,
  as for Lot 57.

### Character

It's a neighbourhood sports bar in the end unit of a one-storey commercial strip, a block off Katella. It's the place
people go to watch the match with friends, shoot pool and stay longer than they meant to.
- **Weekday afternoons** are a few regulars and the darts crowd.
- **Friday and Saturday nights** are loud: the featured match on the big screen at 20:00, goals that lift the whole
  room, and the floor in front of the screens turning into a dance spot after its final whistle (simulated; see "The
  featured match").
- **The patio** looks south-west over Anaheim Way to the I-5, so at night you watch the freeway's lights stream past
  while the game plays on the outdoor screens.

### Identity (ours; distinct from Lot 57 and from any real venue)

- **Palette:**

  | Name | Hex | Used for |
  | --- | --- | --- |
  | Night violet | `#1E1B3A` | Base, facade, uniforms |
  | Added-time lime | `#C3F23A` | LED and accents |
  | Kick-off coral | `#FF6B4A` | Booths, highlights |
  | Chalk | `#F1EFE7` | Line paint, lettering |
  | Oak | `#9A6B43` | Wood |

  Lot 57's teal, cream, signal red and patina green aren't used, and there's no gold-and-black.
- **The wordmark.** "STOPPAGE TIME" in wide, extended capitals: chalk letters with a lime halo at night. It's drawn in
  canvas at load and stretched horizontally, where Lot 57 squeezes its letters. The tagline sits below in small lime
  capitals.
- **The glyph.** A rounded rectangle "added-time board" showing **+3** in dot-matrix LED digits. It appears on the
  blade sign, the uniforms, the coasters and the loading screen.
- **The facade.**
  - Our unit (the east end of the strip, see "The site") is painted night violet, with a raised parapet sign band on
    our unit only.
  - The channel-letter wordmark is on the east parapet.
  - A double-sided LED blade sign at the south-east corner shows the "+3" board, cycling +1 to +5 slowly.
  - Black-steel storefront glazing with a double door faces the front drive aisle.
- **Inside:**
  - Polished concrete with a chalk centre-circle inlay in front of the big screen.
  - An oak bar top with a lime LED strip under its lip, and coral vinyl booths.
  - Pool tables in night-violet cloth. Dartboards with the standard generic segment layout, with no maker's marks.
  - A wall of fictional team scarves, our own neon (the "+3" board and a ball), and a chalkboard "On the screens
    tonight" listing fictional fixtures.
  - A house-rules board: "Be kind · Drink water · Get home safe".
- **Staff uniform:** a chalk tee with the lime "+3" on the back and a night-violet apron.

## The site

### What the data says

Measured from S0-data's outputs and the Overture cache; how is at the end.

| Feature | Where (game x, z) | From the data |
| --- | --- | --- |
| The bar's point | (-6621.5, -9342.6) | Overture place `67ef4633-…`: category `sports_bar` (basic `bar`), confidence 0.98, open. It's the only record at the address. Kept as point and id only. |
| Host building (slice `bld` 61) | x -6684.6 to -6607.4, z -9421.9 to -9333.8 | One commercial building of 2,949 m², 4.3 m tall (height from USGS lidar), class retail, subtype commercial, 8 vertices. The point stands inside it, and so do 11 other open place records: it's a multi-tenant strip. The next building is 37 m away. |
| Its shape | see "Site plan" | A hook opening to the east. A north wing (77 m × 18 m) and a west spine (19 m wide) wrap a courtyard. A diagonal arm runs 75 m from the spine's south end, 24.5° south of east, to a tip at x ≈ -6616. The arm is 15.2 to 16.5 m deep. The point is near the tip. |
| Ground height | 44.5 m at the point | The game's own terrain. 44.4 to 45.1 m over the whole building and the derived lot: flat. Outside it, the grid rises about 3 m toward the freeway to the south-west; the 60 m terrain cells smear the embankments. |
| The lot | courtyard plus the drive round the tip | **No parking area is mapped here.** The nearest mapped parking area is 216 m from the building. S0-data derived the lot, about 3,000 m² (3,018 to 3,031 m² across its runs), from the building's courtyard faces, the kerb of S Claudina Way and the mapped aisles. No stalls are mapped. |
| Lot aisles (slice `seg` 415, 416) | 415 loops through the courtyard; 416 wraps the tip | Both are class `service` with no subclass and no one-way tag. 415 enters from S Claudina Way at z ≈ -9395 and z ≈ -9375. 416 runs north-north-east in front of the tip's east face (x ≈ -6613). Its centreline is 4.4 m out from the wall's outer face at the south-east corner, 3.7 m at the door's centre and 3.0 m at the north-east corner. It curves round the tip about 11 m south of it and ends at a driveway (`seg` 418, one-way, entry only) that joins Anaheim Way at (-6656, -9316), so cars leave by Claudina Way. Lot 57's street builder draws an unsubclassed service way 6 m wide (L14 in "Lot 57's numbers, as measured"). That would put 416's edge 1.4 m from the wall at the south-east corner and on the wall line at the north-east corner, so we redraw it (see "The front"). |
| South Claudina Way | centreline x ≈ -6596 east of the building | Residential. Runs north to z ≈ -9745. At (-6595.5, -9351.7) a leg bends south-west to Anaheim Way at (-6654, -9314); the main leg continues south to Anaheim Way near Katella at (-6596.5, -9259). A footway runs along its east side. No sidewalk is mapped on its west (our) side. |
| Anaheim Way | 43 m south-west of the point | Primary, 40 mph in the data. A frontage road running north-west to south-east beside the I-5. |
| I-5, Santa Ana Freeway | about 100 m south-west | Motorway, 65 mph (55 for heavy goods vehicles). Where it crosses Katella there's a bridge polygon of about 6,350 m², about 105 m south. |
| East Katella Avenue | centreline z ≈ -9225, 117 m south | Primary, 35 mph. Mapped signals at Anaheim Way, (-6565.7, -9226.4) and (-6550.0, -9208.0). |
| The rest of the frame | | E Cerritos Ave 676 m north; S Lewis St 333 m east; a railway 150 m east. |
| Across the street | x -6587 to -6509, z -9379 to -9283 | An electrical substation polygon of 7,272 m², named in the data; the name isn't shown. Transformers, two small buildings and power lines are inside it. Power poles line Claudina Way at x ≈ -6605. |

The 1.2 km slice (`sportsbar-slice.json`) covers game box (-7222, -9943, -6022, -8743). It holds:
- 615 segment pieces, 904 connectors and 426 buildings (342 with heights);
- 67 land-use areas, 205 infrastructure shapes and 536 infrastructure points;
- 25 street names.

It is 133 KB, or 47 KB gzipped. The places file (`sportsbar-slice-places.json`, category and point only) is for analysis
and never loads in a page.

### The building frame

The arm doesn't line up with the world axes, so the bar is laid out in its own frame. It is derived from building 61:
- **The origin O** is the arm's south-east corner, (-6616.5, -9333.8).
- **u** runs west-north-west along the arm, from the tip toward the spine: `A = (-0.9098, -0.4151)`. That's the mean
  direction of the arm's two long walls; they differ by 1.2°.
- **v** runs north-north-east, from the arm's south wall toward its courtyard wall: `B = (0.4151, -0.9098)`.
- `game(u, v) = O + u·A + v·B`, so `u = (g - O)·A` and `v = (g - O)·B`.

These give:

| Point | Game (x, z) | Frame (u, v) |
| --- | --- | --- |
| South-east corner of the arm | (-6616.5, -9333.8) | (0, 0) |
| North-east corner (the front wall is slanted) | (-6615.5, -9351.5) | (6.4, 16.5) |
| The bar's point | (-6621.5, -9342.6) | (8.2, 5.9) |
| Inner corner where the arm meets the courtyard | (-6665.2, -9373.5) | (60.8, 15.9) |
| South-west end of the arm | (-6684.6, -9365.8) | (75.2, 0.9) |

The S1 builder computes O, A and B from building 61's ring at load, rather than copying these numbers, and checks them
against this table.

### Our unit

**Assumption:** the data doesn't divide the building into units, and the real bar's extent is unknown. We take the
**east 36 m of the arm** (u 0 to 36, measured along the south wall) as Stoppage Time:
- **Size.** 529 m² gross (measured from the frame, and wholly inside building 61), or 505 m² inside the walls.
- **Walls (ours).** The footprint ring is the outer face of the walls. Exterior walls are 0.25 m thick, measured inward
  from it. A 0.2 m party wall at u 35.8 to 36.0 separates our unit from the next one.
- **The front.** It faces east, onto aisle 416 and Claudina Way, and is slanted: it runs from (0, 0) to (6.4, 16.5).
- **The rest of building 61** stays as the data has it: generic unnamed units with blank sign bands, roll-up doors on
  the north wing and a few lit windows at night. The real bar's point falls inside our unit; that's the point of the
  exercise.

## Site plan (exterior)

North is up. Schematic, not to scale. The coordinates in the table are exact.

```
                                                          N ^
   x -6691                                                  x -6596 (S Claudina Way)
     +--------------------------------------------------------+ z -9422   north wing: generic units
     |  unit    unit    unit    unit    unit    unit    unit  |
     +------+-------------------------------------------------+ z -9404
     | west |   COURTYARD LOT (aisle 415)                <======== driveway, z -9395
     | spine|     our stalls along the aisles                 |
     | units|                                     your stall <======== driveway, z -9375 (routes end here)
     |      +.                                                |
     +-.      '.    the arm: generic units    .-- STOPPAGE TIME --.  entrance faces east;
        '.      '----------------------------'       36 m         |> front walk, then aisle 416 (ours: 4.5 m, one-way)
          '.                                      [ PATIO ]       |
            '._____ aisle 416 round the south side ______________/    S Claudina Way bends SW
                     \ driveway from Anaheim Way (-6656, -9316)           to Anaheim Way
   ========= Anaheim Way (primary, 40 mph), 43 m south-west of the bar =================
   =========== I-5 Santa Ana Freeway, about 100 m south-west ===========
                                                   ===== East Katella Ave, 117 m south =====
```

| Part | Where | Contents (ours unless noted) |
| --- | --- | --- |
| Stoppage Time | building frame u 0–36 | See "Inside". Floor slab 0.15 m up, level with the raised front walk; the kerb ramp is on the walk (see "The front"). Ceiling 3.6 m inside the 4.3 m building (the lidar height). The parapet sign band on our unit rises to 5.4 m (ours). |
| Front walk | along the east face | A raised walk 3.3 m deep with a 1.5 m clear path along the glazing, then the door ramp, a bike rack and two planters. See "The front" below. |
| Aisle 416 | round the tip and along the front | Mapped centreline, but drawn by us: 4.5 m wide, one-way, and moved out to 6.0 m from the front wall in front of the unit. See "The front". |
| Patio | u 2–27, v -5.5–0 (outside the south wall; u 2–24 and 121 m² until 2026-11-16) | 140 m² (2026-11-16), on the strip between the arm and aisle 416 and, west of u 20, the driveway from Anaheim Way (seg 418). **Assumption:** the strip is open paving; nothing is mapped on it, and S0-data's derived lot covers its east end (25 m²). Its outer edge is 4.17 m from aisle 416's centreline at the closest point (u 20, where 416 meets 418), so 1.9 m from our 4.5 m aisle's edge and 1.2 m from 418's 6 m ribbon. It runs to u 24, not u 20 as in earlier rounds, so that its six tables and rail have walkable passages (see "Inside"). It's entered only from inside. |
| Courtyard lot | the derived lot polygon | Stalls are ours, 2.75 m × 5.5 m, in four rows on aisle 415's two east-west legs, all facing north or south (the module map's `lot.ts` row says why). **Estimate:** 55 to 62 stalls. "Your" stall is the courtyard stall nearest the routes' end at (-6613.2, -9374.9), about 30 m from the door. 6 m pole lights (ours; no lamps are mapped here). |
| Perimeter | aisle 416 round the arm and spine | A drive aisle (mapped) with landscape strips (ours) between it and Anaheim Way. |
| Street trees (ours; nothing is mapped) | the strips in front of and south of the unit | **10 trees:** 6 palms on the strip between our aisle 416 and Claudina's south-west leg, 10.1 m out from the front wall, every 6 m from s -6 to s 24 (frame (-11.6, -1.9) to (-0.7, 26.0)); 4 shade trees on the strip south of the arm, between aisle 416 and the south-west leg, at v -19, every 6 m from u -2 to u 16. The rule drops any spot within 1.0 m of a road or aisle edge, 1.5 m of a power pole, or 1.0 m of the building or patio: a fifth shade tree at u 22 falls on the driveway's ribbon. All 10 stand in the glazed sectors within 210 m, so they're in the near set (see "The allocations"). `tools/anaheim/sportsbar_sets.py` places and checks them. |
| The rest of the frame | the slice | Streets, the I-5 and its Katella bridge, the substation behind a chain-link fence with its transformers and power poles, the railway and buildings, from the data. Building colours by class, as at Lot 57. |

### The front (ours)

All of this is our layout. Positions are measured out from the front wall's outer face (d) and along it from the
south-east corner (s, 0 to 17.7 m). In the building frame, `(u, v) = d·(-0.932, 0.362) + s·(0.362, 0.932)`. The door's
centre is at s 8.95, and the door spans s 8.05 to 9.85.

| d (m) | What | Details |
| --- | --- | --- |
| 0 to 3.3 | The front walk, s -0.5 to 18.2 | Concrete, raised 0.15 m to the slab's level, so the door has a flush threshold. |
| 0 to 1.5 | Its clear path | Nothing stands in it. |
| 1.5 to 3.3 | Its furniture strip | The door ramp, two planters and the bike rack (below). |
| 3.3 | The kerb face | |
| 3.3 to 3.75 | A gutter | Nothing stands in it. |
| 3.75 to 8.25 | Aisle 416, as we draw it | 4.5 m wide and one-way, in the direction of its mapped points: from the Anaheim Way entry, round the tip, to the courtyard junction. That matches the entry-only driveway. The ride-share pick-up box is painted on it opposite the door (s 6 to 12). |

**What stands in the furniture strip:**
- **The door ramp:** a kerb ramp 1.8 m wide (s 8.05 to 9.85). It rises 0.15 m over the strip's 1.8 m (1:12), with 0.5 m
  flares (s 7.55 to 10.35), and lands on the clear path at the door. Lot 57's walk grid has two heights, 0 and 0.15 m
  (its `raised` layer; L12), so the ramp is a sloped mesh that the body walks as one step at its midline, as at Lot
  57's kerbs.
- **Two planters with agave,** 1.2 m × 0.6 m, at d 2.1 to 2.7: one at s 2.5 to 3.7, one at s 16.4 to 17.6.
- **A four-hoop bike rack** along the kerb. Parked bikes take d 1.9 to 2.9, s 12.5 to 15.5.
- **The blade sign** hangs from the wall at the south-east corner, 2.8 to 4.0 m up, so it's over the walk, not in it.

**Aisle 416's line (ours).**
- **Kept as mapped:** the south side of the arm and the curve round the tip, as far as the mapped point
  (-6616.2, -9323.6).
- **Then eased out** through (-6613.4, -9324.8) and (-6611.6, -9327.3).
- **In front of the unit:** parallel to the front wall, 6.0 m out, from 3 m south of the south-east corner to 6 m past
  the north-east corner, that is from game (-6610.7, -9330.5) to (-6609.2, -9357.2).
- **Then straight** to the courtyard junction at (-6613.2, -9374.9), where the routes end.

The street build drops the mapped 416 (`site.dropSegs`) and the bar's lot builder draws this line instead. Measured
against the slice:
- The aisle's edge is 3.75 m from building 61 and 1.9 m from the patio's outer edge.
- It's 2.7 m from the mapped power pole at (-6605.0, -9361.3).
- It's 5.9 m from South Claudina Way's kerb and 3.7 m from the kerb of its south-west leg. Both use Claudina's 11 m
  class width.
- In front of the tip it runs up to 2.8 m east of S0-data's derived lot, onto ground with nothing mapped on it. The
  derived lot is our starting point, not mapped fact.
- The walk is 0.45 m from it, the ramp 0.45 m, the bike rack 0.85 m and the planters 1.05 m.

Fictional hours: Monday to Thursday 11:00 to 24:00, Friday 11:00 to 02:00, Saturday 09:00 to 02:00, Sunday 09:00 to
24:00. Saturday and Sunday open at 09:00 for weekend brunch; the first fixtures are Sunday's 10:00 gridiron and
Saturday's 12:00 Marigold (see "The games on the screens").

When it's closed:
- the bar is dark except the exit signs;
- the door is locked, and the blade sign reads "Closed · opens 11:00";
- you can still walk the lot and the front walk.

## Inside

Building frame, metres. The tip (front, east) is on the right and the courtyard wall (north) is on top. The real arm
runs 24.5° off east-west. Schematic; the table is exact.

```
  u = 36 party wall          u = 27                       u = 14             u = 6.6   front wall, glazed, slanted
  +-----------+--------+-------------------------------------+---------------+
  |  KITCHEN  | REST-  |  back bar · taps · 4 screens above  |  DARTS        \
  | (doors    | ROOMS  |f- - - - - lane path (staff) - - - - |  3 boards      \
  |  only)    | 2 doors|f=============== BAR, 12.8 m =======|  oche  ::::::   \
  |           |        | P  g g g  o  o  o  o  o  o  o  o  o |                 \
  |      PASS +--d--d--+H  (9 stools o, 4 gaps g, pick-up P, |                  \
  |                        staff flap f, hand-off H)         |                   \
  |      PASS    w                                                     host h     > ENTRY (east face,
  +--d--------+         HT       HT       HT            POOL 2   POOL 1          /   double door, ramp)
  T standing  |                                          [##]     [##]          /
  T and dance |         HT       HT       HT                           rail r  /
  T spot      |                                                              /
  T BIG SCREEN|  [B]  [B]  [B]  [B]  [B]                   %%% SHUFFLEBOARD %%/
  +--J--------+---------------------------------------[door]------------------+  south wall, windows
                                             PATIO u 2-24, 5.5 m deep: 6 bench tables along the wall, a
                                             passage, a 6-stool rail on the fence facing Anaheim Way and
                                             the I-5, 2 heaters, 4 planters, 2 screens on the wall
```

| Zone | u | v | Contents |
| --- | --- | --- | --- |
| Walls | | | Exterior walls 0.25 m, measured inward from the footprint ring. The south wall's inner face runs from v 0.27 at u 2 to v 0.65 at u 35.8, because the arm's south wall isn't exactly on v = 0. The north (courtyard) wall's inner face runs from v 16.2 at u 14 to v 15.9 at u 35.8. Party wall u 35.8 to 36.0. Every zone and slot below lies inside the inner faces, and none overlaps another (measured: see "How these numbers were measured"). |
| Entry | front wall, centre (3.6, 8.2) | | A 1.8 m double door with a flush threshold: the front walk outside is raised to the slab's 0.15 m, and its kerb ramp is outside (see "The front"). A host stand, 0.6 m × 0.5 m, at (6.8, 6.4), off the door's line (it stood at (6.8, 8.2) until 2026-12-01: on a phone the first thing seen on walking in was the host and the stand), the host's spot behind it at (7.5, 6.4), facing the door. |
| Window rails | along the front wall | 2.5–6.3 and 10.0–15.0 | Drink rails with 8 stools, 4 each side of the door, every 1.05 m (south of the door at v 2.9, 3.95, 5.0 and 6.05; north of it at v 10.6, 11.65, 12.7 and 13.75), each stool's centre 0.6 m in from the front wall's inner face (the first is at (2.04, 2.9)), looking out at the drive and Claudina Way. The south rail starts at v 2.5, clear of the shuffleboard's standing slot. |
| Darts | 7.6–12.6 | 11.5–15.8 | Three boards at u 8.4, 10.1 and 11.8, bullseye 1.73 m up, on an oak dart surround (backboards and cabinets) fixed to the north wall, its face at v 15.75 (the wall's inner face is at about v 16.2 here). Oche line at v 13.38 (2.37 m). A code-drawn chalk scoreboard beside each board. |
| Pool | 8.9–17.4 | 4.3–9.5 | Two 7 ft tables, long axis along v, centres (11.0, 6.9) and (15.3, 6.9). 1.45 m cue clearance all round. A pendant lamp over each. |
| Shuffleboard | 3.2–9.9 | 1.15–1.75 | One 22 ft (6.7 m) table along the south wall, scored at the west end. Players stand at the east end (u 2.2–3.2; the thrower's spot at (2.7, 1.45) is 1.59 m from the south rail's first stool) and along its north side (v 1.75–2.5, spots at (5.0, 2.1) and (7.0, 2.1), 1.8 m clear of the pool cue zone at v 4.3). |
| Bar | 14.0–27.6 | 13.3–15.8 | A 12.8 m oak counter, u 14.0 to 26.8, with a return at its east end (u 14.0–14.15) that closes the lane. Customer edge at v 13.3, counter to 14.05, bartenders' lane to 15.2 (u 14.15 to 27.6), back bar to 15.8 (u 14.0 to 27.6). 9 stools at v 12.85, every 1.05 m from u 14.6 to 23.0. 4 standing gaps at v 12.95, where standing guests order: one at the counter's east end (u 13.75) and three west of the stools (u 23.8, 24.45 and 25.1). Brass foot rail. Server pick-up at the west end (u 25.5–26.8), its spot at (26.15, 12.95). **The staff flap** is the 0.8 m gap at u 26.8–27.6 between the counter's west end and the restroom block, closed at v 13.3 by a waist-high swing gate. Four 65-inch screens above the back bar at u 15.5, 18.7, 21.9 and 25.1. A tap wall with plain coloured handles and no marks. **The lane is staff only:** see "The bartenders' lane path" below. |
| Restrooms | 27.6–31.0 | 11.6–15.8 | A block with two doors on its south face at u 28.4 and 30.2, each with our own "Restroom" pictogram. **Doors only:** not enterable. A water station between them, against the block's south face (u 29.0–29.6, v 11.2–11.6), its standing spot at (29.3, 10.85). |
| Kitchen | 31.0–35.8 | 9.0–15.8 | **Doors only.** A 2 m pass window on its east face (v 9.3–11.3): stainless shelf, heat lamps, ticket rail and bell, with the lit kitchen visible behind. Two server spots in front of it, at (30.6, 10.35) and (30.6, 11.0), north of the high-tops. A staff swing door on its south face at u 33–34. |
| TV wall | on the party wall's inner face, u 35.6–35.8 | 0.8–9.0 | The big screen, 3.2 m × 1.8 m, centred at v 4.75, 1.3 to 3.1 m up. Four 50-inch screens, two stacked each side, so the screens span about v 1.9 to 7.6. A lime LED score ticker below the big screen. |
| Standing floor and dance spot | 31.5–35.5 | 0.8–8.6 | Clear floor, 31 m², with the centre-circle inlay. 20 standing spots at about 0.9 m spacing for the big match. During `gameNight` 12 of them are the dance spot. The jukebox stands against the south wall at (32.0, 0.95). |
| Booths | 20.5–31.3 | 0.75–2.35 | 5 coral booths of 4 seats along the south windows, 2.15 m apart. Their backs stand 0.15 m (at u 31.3) to 0.27 m (at u 20.5) off the south wall's inner face. Table across the booth, a bench each side: half the seats face the TV wall. Two seats to a bench, at v 1.15 and 1.95, each 0.35 m in from its booth's end; neighbouring booths' benches stand back to back on one backrest. |
| High-tops | 19.5–31.0 | 3.0–10.0 | 6 round oak high-tops with 4 stools each, centred at (21.0, 4.6), (24.6, 4.6), (28.2, 4.6), (21.0, 8.6), (24.6, 8.6) and (28.2, 8.6). The stools stand 0.7 m from each table's centre along u and v, so they reach v 9.75; the zone stops at v 10.0, south of the water station's and the pass's spots. |
| Patio door | south wall, u 18.0–19.8 | | Glass double door. |
| Patio | 2–24 | -5.5–0 | A steel pergola with louvres and warm linear lights, its posts in the fence line, and a 1.1 m glass and steel fence (inner faces at u 2.05, u 23.95 and v -5.45). The layout is below the table. Two outdoor screens on the building wall at u 6 and u 14. |

**Seats:**
- Bar 9, booths 20, high-tops 24 and window rails 8: 61 inside.
- The patio: 24 at tables and 6 at the rail: 30.

**Standing spots:** 20 on the standing floor, 4 gaps at the bar, 8 pool watchers, 6 darts watchers and 3 at the
shuffleboard: 41.

**Fictional capacity: 130.** The 91 seats and 41 standing spots make 132 places, so a full room never runs out of
places. Capacity is never shown as a number.

**Screens:** 12 in all: the big screen, 4 beside it, 4 over the bar, 2 on the patio and 1 above the darts. They show
three channels (see "The games on the screens").

### The patio's layout (ours)

**Replaced on 2026-11-23** (Vega & Vinnie's repair, the owner's patio-night photos): the table below is S1's layout
as it was written; the patio now runs to u 27 and holds seven round tables, a high-top and three heaters (the note at
the top of this document has the numbers; `layout.ts` and `sportsbar_zones.py` are the source).

Frame metres, outside the south wall. From the wall south: the tables, then a passage, then the rail on the fence.

| Piece | u | v | Details |
| --- | --- | --- | --- |
| 6 bench tables | centred at 4.2, 7.1, 10.0, 12.9, 15.8 and 20.95 | -2.1 to -0.5 | Each a 0.75 m × 1.6 m table, long axis along v (out from the wall), with a bench each side (east and west), 1.5 m across benches and table. Two seats a bench, at (u ± 0.6, -0.9) and (u ± 0.6, -1.7), Lot 57's `'picnic'` seat kind. You stand to sit 0.55 m outside the bench, at (u ± 1.3, the seat's v). Between neighbouring tables a 1.4 m slot runs from the passage to the wall. |
| The door's approach | 18.0–19.8 | -1.5–0 | Kept clear: the patio door opens into the 3.65 m gap between the fifth and sixth tables. |
| The passage | 2.05–23.95 | -4.3 to -2.15 | 2.15 m wide, along the whole patio. The two heaters stand in its south half. |
| Drink rail | 3.0–9.5 | -5.45 to -5.15 | A 0.3 m shelf on the fence. 6 stools at v -4.75, every 1.05 m from u 3.6 to 8.85, facing the freeway. You stand to sit at v -3.95. |
| 2 heaters | (12.9, -3.95) and (20.95, -3.95) | | Tall patio heaters, 0.6 m across. Their +2 night mood reaches 2.5 m, so the south seats of tables 4 and 6. |
| 4 planters (agave and grasses) | 2.1–2.9; 9.9–11.7; 14.1–15.9; 22.0–23.9 | against the fence: -5.4 to -4.4 (the first), -5.45 to -4.95 (the rest) | |

**Checked** by `tools/anaheim/sportsbar_zones.py`: 14 patio zones and 30 seats, none overlapping (the rule under S1's
checks), every one inside the fence, and every stand point reached on Lot 57's walk grid (next).

### The bartenders' lane path (ours)

Lot 57's walk grid (L12 in "Lot 57's numbers, as measured") is world-aligned, 24.5° off the bar's frame, and a cell is
free only when it and its four neighbours are in the grid's region and its centre is 0.32 m from every collider. A
1.15 m lane or a narrow flap doesn't hold a connected run of free cells on it:
the round-4 review found the lane split into 6 to 9 pieces, and this plan's own grid model gives 7 to 10. So staff
don't walk the lane on the grid. They walk **a bar-aligned lane path**, a polyline in frame coordinates that the bar's
`venues/sportsbar/staff.ts` moves them along directly, with no collision test:
- **The path:** from (14.6, 14.625) west along the lane's centre line, v 14.625, to (27.2, 14.625); then south through
  the flap's centre, u 27.2, to the hand-off point **H (27.2, 10.9)** on the floor. It's 16.3 m long.
- **Clearance.** The 0.3 m body on it clears the counter, its return, the back bar, the restroom block and the stools
  by at least 0.10 m: 0.275 m each side in the lane, 0.1 m each side in the 0.8 m flap.
- **The hand-off.** H is 0.81 m from every wall and collider. That's more than 0.32 m plus half a cell's diagonal
  (0.35 m), so at any grid offset the cell under H is free; staff step off the path there and walk the floor on the
  walk grid like anyone else (to the pass, the tables, the empties). Coming back, they walk to H and take the path.
- **Posts and passing.** The four bartenders' posts are on the path under the four bar screens, at u 15.5, 18.7, 21.9
  and 25.1. The lane is too narrow for two bodies side by side, so bartenders never pass each other: each serves a
  section of the counter, in order along u, and the sections are re-cut when the count changes. Only the westmost
  bartender leaves by the flap; while they're out, the next one covers their section.
- **Closed to guests and the player.** The lane and the flap are outside the walk grid's region, and the swing gate
  is a collider across the flap at v 13.3, so the player's body and every guest's path stop at the counter. Staff on
  the path ignore colliders, so the gate opens for them (a 0.3 s swing).
- **The grid's region (ours).** S1 paints the region over the walls and the patio fence, to 0.5 m past their inner
  faces, and cuts the lane and the flap out of it. The walls and the fence are colliders, so they set the clearances
  beside them, and L12's four-neighbour rule binds only at the cut. Painted only to the inner faces, that rule would
  leave patio table 1's east stand points 1.75 m from the nearest reachable cell at the worst grid offset (measured).
- **Checked** by `tools/anaheim/sportsbar_zones.py` on a model of Lot 57's walk grid with every one of L12's conditions
  (the four-neighbour rule included) and the region painted as above, at 25 grid offsets: the path clears every
  collider; from just inside the front door, H and all 103 stand points of the modelled seats and spots, inside and
  on the patio, are reached within 0.45 m at every offset; and with the lane and the flap put back in the region, so
  that only the colliders close them, no reached cell lies in either.
  S1 builds the path and runs the same test on the built colliders and the real grid (see S1's checks).

## One engine with Lot 57

The bar is built on the on-foot machinery that Lot 57's Phase 1 is building, not on a fork of it. There is one engine,
with two venues described as data, and the bar's new life-sim layer is written into the engine so that Lot 57 can
adopt it later. Until the move (E0, below):
- the bar imports Lot 57's modules unchanged;
- it adds its own pieces beside them;
- it copies three small things, each marked for E0: the quality presets, the page loop and the single-file plugin.

### Lot 57's modules: the contracts (read-only, `claude/onfoot`, uncommitted)

Lot 57's code is uncommitted in the `tsu-foot` worktree and its builder is still editing it, so its constants move
from hour to hour. This table says only what the bar relies on: each module's names, signatures and what they
promise. The numbers are in the next table, not here.

| File | The contract the bar relies on | Tied to Lot 57? |
| --- | --- | --- |
| `lot57/geom.ts` | `Batch`, `Kit` (batches by name and material, `kit.get(name, mat, opts)`, `kit.light(...)`, `Kit.finish` running `Batch.bake`, the baked vertex light), `Emitter`; `offsetLine`, `polyLen`, `along`, `pointInPoly`, `rand`, `canvasTex` | No |
| `lot57/collide.ts` | Colliders (`seg`, `box`, `boxMM`, `circ`, `poly`, each with a tag and an on/dynamic flag); `ColliderSet` with `add`, `rebuild` and `ray` | No |
| `lot57/walkgrid.ts` | `WalkGrid(x0, z0, x1, z1)`, world-aligned, with `CELL` and `RADIUS`; the `region`, `raised` and `road` layers (public `Uint8Array`s) and the methods that paint them, `fillPoly(layer, ring, v = 1)`, `stroke(layer, pts, w, v = 1, clip?)`, `rect(layer, x0, z0, x1, z1, v = 1)` and `clipRegion(x0, z0, x1, z1)`, where a value of 0 cuts cells out (S1 paints the region over the walls and the patio fence with `fillPoly`, and cuts the lane and the flap out of it with `fillPoly(grid.region, ring, 0)`); `inRegion`, `height` and `isRoad`; `computeFree(set, dynamicOnly?)`, which frees the region's cells clear of every collider by a margin; `isFree`, `nearestFree`, `clear`; and `path(ax, az, bx, bz)`, A* over free cells with the path pulled tight, which snaps an end that isn't free to a free cell near it | No |
| `lot57/driver.ts` | `readDriver`, `driverPerson`, `eyeHeight`: your driver, from the game's own settings | No |
| `lot57/player.ts` | `Player`, constructed as `(set: ColliderSet, grid: WalkGrid, roadAt)`; public `x`, `z`, `yaw`, `pitch`, `eye`, `view`, `seat`, `person`; walking and jogging with push-out; `goTo(x, z, goal?)` (a path on the grid, then `sit(seat)` on arrival when the goal is a seat); `sit(seat)`, which puts the body on the seat; `stand()`, which puts it back at the seat's stand point or the nearest free cell; `place`; `look`; and `camera(cam)`, which places the first- or third-person camera and returns `{ dist, hide }`. `View = 'first' \| 'third'`. Also `WALK`, `JOG`, `STEP` and `Stick`. | Yes: `get indoors()` calls Lot 57's `inShed(x, z)` |
| `lot57/input.ts` | `Input`: the floating stick, the look drag, taps, keys and the gamepad, with an `enabled` switch and a fixed `Action` union (L18) | The key map and the action union are fixed |
| `lot57/hud.ts` | `Hud`: the action buttons, toasts, the hint, the pause sheet (quality, clock and motion controls) and the crowd chip, `setPlace(clock, hours)` for the place panel (S1: read at ab9fbe1); `loading()` and `doneLoading()`; `setView(View)`; `setQuality`; `onView: (v?: View) => void`, called with no argument by the view button (cycle) and with the clicked button's `data-v` by the view segment. S2a (47c71a6): P1b's `caption(who, text, s)`, `replies()`, `openOrder(counter, staff)` with `onOrderPick` and `onOrderClose`, `closeOrder()`, `status(text, kind, frac)` (the order and holding chip), `sheet(id, on)` and `clearToast()`; the bar uses the order sheet, the captions and the chip | It binds fixed element ids in Lot 57's `index.html` (L17) |
| `lot57/lot.ts` | `Stall` (`x, z, face, row, mine, ada`); `ParkedCars`, constructed as `(stalls, quality: 'phone' \| 'high', nearCount, farDetail = false)` (S1: the fourth argument is new at ab9fbe1; the bar passes false), with `fill(share, seed)`, `update(x, z, force?)` (the nearest `near` cars detailed, the rest stand-ins, every instanced mesh's bounding sphere recomputed), `dispose()`, and public `near`, `count`, `colliders`, `group` and read-only `quality`. Per traffic kind, one `InstancedMesh` for each detailed part and one for the stand-ins, so three.js culls each as a whole. `yourCar(stall, car, paint, quality)` returns `{ group, collider }`. `buildLot`, `LotInfo` (with `door`), `MEDIAN`, `WALK_GAP`. | It reads Lot 57's `PLAN` (from `coords.ts`). `buildLot` builds Lot 57's rows; `fill()` biases toward Lot 57's gate and pulls cars along world z (L6) |
| `lot57/mats.ts` | `Quality` (`'low' \| 'hd' \| 'ultra'` since P1d, S4's merge; `'high'` before), the `GLOW` channels, `glowify`, `makeMats(board)`, `setNight` (S1: and `setUltraMaps`, Lot 57's own) | `makeMats` also builds Lot 57's sign atlas, reader board and surfaces |
| `lot57/tex.ts` | Code-painted surfaces (asphalt, concrete, pavers, turf, dirt, wood, brick, glow, blob, picket, chain); Lot 57's `PAL`, `tiltupTex`, `rollDoorTex`, `ATLAS`, `labelsAtlas`, `readerTex` | In part |
| `lot57/clock.ts` | `DAYS`, `ClockState`, `CrowdLevel`, `anaheimDate`, `pacificOffset`, `liveClock`, `fmtClock`, `parseDay`; `CAPACITY`, `isOpen`, `closesAt`, `opensAt`, `crowdShare`, `crowdLevel`; a private seeded noise on the weekday and hour (L15) | The hours, curve and capacity are Lot 57's |
| `lot57/coords.ts` | `ORIGIN`, `ANCHOR`, `GROUND_M`, `toLocal`, `toGame`, `SITE`, `PLAN`, `inShed`, `inVenue`, `EDGE` | All of it |
| `lot57/data.ts` | `buildStreets`, `decode`, `DATA_ATTRIBUTION`, the class road widths (`ROAD_W`, L14; module-private, so the bar copies it, marked) | It statically imports Lot 57's `slice.json` |
| `lot57/venue.ts` | The `Seat`, `Spot`, `Venue` and `Tree` types; `buildVenue`. `Seat` is `{ id, x, z, y, face, kind, at, ax, az }` (`ax, az`: where you stand to sit); the kinds are in L19. | `buildVenue` is Lot 57's |
| `main.ts` | The page: the `PRESET` table (L1), `applyQuality` (the composer, bloom, GTAO, the real lights, the parked cars' quality and count, the avatar's level of detail, every mesh's `castShadow` put back from `userData.cast`: L2, L3, L9, L10), the loop, tap handling, `plantTrees` (L11), `window.__onfoot`. It imports the game's own `Environment` (sun, sky, shadows, flare), `configureTextures`, road `Props` and the records board from `src/game/`. Its hooks include `look(yawDeg, pitchDeg)`, `camera(p)`, `tapScreen`, `actions`, `clock`, `liveClock`, `hint` and `breakdown()` (triangles by mesh, instances counted). | Module-local; importing it would run Lot 57's page |
| `index.html`, `vite.config.ts` | The HUD's elements; the single-file build to `dist/onfoot/` | Lot 57's |
| `src/onfoot/people/` (committed, shared) | `buildPerson(opts)` returns a `Person` with `group`, `update(dt)`, `setLod(0 \| 1 \| 2)` (builds a level the first time it's asked for, in one synchronous call, and keeps it), `play(anim)`, `lookAt(target)`, `setExpression(name, w)`, `say(line, s)`, `stats()` and `dispose()`. **Only LOD 0 has a moving face:** its face meshes carry the morph targets that `setExpression` (smile, laugh, listen and the rest), the blinks and `say`'s mouth drive, and only LOD 0 shows the eyeballs the gaze turns. LOD 1 and LOD 2 are each one `lodMaterial` mesh with the eyes, brows and lips painted on, so their faces never move. What works at every level is the body: the clips (`play`, and the laugh clip `setExpression('laugh')` starts), the talk gestures `say` drives, and `lookAt`'s head turn. `skinMaterial`, `clothMaterial`, `hairCapMaterial`, `cardMaterial` (hair cards, lashes, brows), `eyeMaterial`, `accMaterial` and `lodMaterial` make its materials; the builder casts LOD 0 and LOD 1 bodies and not LOD 2 ones. **Internals the bar also relies on** (not API, so S1's re-measure checks them in `person.ts`): each built level is a child group of `group`, LOD 1's holding one mesh named `lod1` and LOD 2's one named `lod2`; `setLod(n)` sets every other built level's group `visible = false`; every level is bound to one shared skeleton, so a hidden level shown again takes the same pose; LOD 0's hair are the meshes `hair-cap` (`hairCapMaterial`, program key `haircap-`) and `hair-cards` (`cardMaterial` with its hair hook, key `card-<quality>-1-`). | Not Lot 57's: F5's builders and Lot 57's P1d own it |

**P1b and P1c have landed** (`claude/onfoot` 7d94139 and 47c71a6, merged into `claude/sports-bar` at a5ac3fd on
2026-11-08): P1b's Order, Join and Leave, its order sheet, captions, reply chips and holding chip (`lot57/doings.ts`,
`lot57/items.ts`, `lot57/talk.ts`, more of `lot57/hud.ts`), and P1c's forty people, groups, crowd curve, staff and
their drawing (`lot57/npcs.ts`, `lot57/crowdview.ts`, `lot57/crowd-worker.ts`). What the bar takes from them in S2a is
under the module map's P1b and P1c row.

**S1's re-read (ab9fbe1, 2026-11-02):** every contract above holds. Additive changes: `ParkedCars`'s fourth argument
(L2), `Hud.setPlace`, `setUltraMaps`, and two new Lot 57 modules the bar doesn't use (`lot57/trees.ts`, its olive and
shade trees in code, and `lot57/wheels.ts`, its trucks' wheels). The `people/` internals were read again in
`person.ts` (unchanged since the plan: each built level a child group of `group`, LOD 1 and LOD 2 one mesh each named
`lod1` and `lod2`, `setLod` setting every other level's group `visible = false`, one shared skeleton,
`frustumCulled = false` and `castShadow` per level at lines 447 and 538, the hair meshes `hair-cap` and `hair-cards`),
so the hidden casters stand on them as planned (O2).

**S2a's re-read (47c71a6, 2026-11-08):** every contract above holds, with additive changes, and one of them breaks the
bar's page in practice: `Hud` now also binds the P1b elements (L17 below) in its constructor without a null check, so
a page without them throws at `new Hud()`. S1's committed `sportsbar.html` didn't carry them; S2a's does, so the bar's
wrapper is unchanged. The other additions: `Player` gains a `Goal` type (`seat`, `spot`, `join`, `counter`), an
`onArrive(goal)` callback when a walk with a goal other than a seat ends (S2a's action queue uses it), and `soft`
people it eases past; `WalkGrid.computeFree` takes an optional list of people to plan round; `Collider` gains `see`
(a window stretch); `Venue` gains `counters` (`CounterSpot`); `ParkedCars` gains `nearDist` (Lot 57 sets 45 m on Low;
the bar leaves it at its default, no limit). The `people/` internals are unchanged (no diff in `src/onfoot/people/`
since ab9fbe1), so O2 holds.

### Lot 57's numbers, as measured

**Measured at the `tsu-foot` worktree's uncommitted files over commit `022f988` on 2026-10-21 at about 06:00 UTC (the
blob ids below, unchanged when re-hashed at about 06:45 UTC), except L14, L20 and L21, which carry their own marks
(measured at about 10:33 UTC); the S1 builder re-measures and updates this table before building.** Every number in
this plan that
comes from Lot 57's code is here, and wherever the text uses one it cites the row (L1, L2…), so it reads as a
measurement that may move, not as a fixed fact. If a row has
moved by S1, the builder updates it and every place that cites it, re-runs the sums, and records the change in
`PROJECT_OC_PROGRESS.md` before writing code. A row that moves is not a defect in this plan; a plan sentence that
can't hold whatever the row says is.

Files as measured (`git hash-object`, first 10 characters): `main.ts` d777b7de58 (05:41 UTC), `lot57/lot.ts`
0012f65fc2 (05:09), `lot57/data.ts` 27e7a09ada (05:21), `lot57/mats.ts` dcfd363a78 (05:21), `lot57/player.ts`
11471a2675 (04:53), `lot57/venue.ts` 9a7757f46b (04:49), `lot57/walkgrid.ts` 671715d7a0 (00:20), `lot57/hud.ts`
7778cc9519 (01:42), `lot57/input.ts` 23e35f1df7 (00:17), `lot57/clock.ts` d0acb2b759 (04:30), `lot57/coords.ts`
426faea169 (04:29), `lot57/geom.ts` 719747b603 (00:07), `lot57/collide.ts` cba030dc06 (04:32), `lot57/driver.ts`
80a76cf51f (00:17), `lot57/tex.ts` c5f8a7d2ba (02:21).

**Since that read.** Re-hashed at 10:32 UTC, eleven of those files had changed: `main.ts` (a48f2e3bfb, 10:31),
`lot.ts` (556c325abd), `data.ts` (59611bda6d), `mats.ts` (34b6f0824d), `player.ts` (7e31264c0f), `venue.ts`
(09318d85aa), `input.ts` (7a330e13fe), `coords.ts` (e806ec2e74), `geom.ts` (4e40776caa), `collide.ts` (4b9c998737)
and `tex.ts` (d13a6672c5); `walkgrid.ts`, `hud.ts`, `clock.ts` and `driver.ts` hadn't. Only L14, L20 and L21 were
measured again for the round-6 revision. For this one, `main.ts` was re-read at 3ab822eb73 (11:09 UTC) for L9's
first-person layer only, and `walkgrid.ts` (still 671715d7a0) for its painting methods in the contracts table. Under the
drift rule the rest stay as measured, and the S1 builder's re-measure covers every row.

**S4's re-measure (2026-11-09, about 20:00 UTC).** Lot 57's P1d is committed (`claude/onfoot` 3386549) and merged into
`claude/sports-bar` at 5c572f6; `git diff 47c71a6 3386549` was read on `lot57/`, `main.ts`, `index.html` and `people/`.
**Moved:** L1 (in its row: the ids `low`, `hd`, `ultra`, and Lot 57's Low now the Retro look at full resolution with a
1024 hard sun map); L7 (`yourCar` at `'phone'` now builds the car without the garage wheels and puts a simple tyre and
rim in their place, about 28k of the GT's 62k triangles saved; the bar inherits it at Low, its sums still counting the
full car, so Low's sums are high by that much); L17 (`Hud`'s quality segment reads `data-q` through
`closest('button')`, and its `onQuality` is typed `'low' | 'hd' | 'ultra'`). **Contracts:** additive (`mats.ts` gains
`RIM`, `RIM_GAIN`, `CANOPY`, `TICKS` and a third `setUltraMaps` argument; new Lot 57 modules the bar doesn't use but
`retro.ts`, which it now shares through `engine/retro.ts`: `look.ts`, `surfaces.ts`, `dress.ts`, `sky.ts`, `glass.ts`);
`Quality`'s rename is the one break, handled in the merge commit. **Unchanged:** `people/` (no diff), and the rest of
the rows. No sum moved upward, so neither the sums nor the scripts were re-run.

**S3a's re-measure (2026-11-09, about 04:30 UTC).** `git fetch origin claude/onfoot` found nothing newer than 47c71a6,
merged at a5ac3fd, so no merge was made. `git diff 47c71a6 HEAD` on `lot57/`, `main.ts`, `index.html`, `vite.config.ts`
and `people/` is empty, and the blobs read as S2a's (`main.ts` bd91c72b38, `lot57/lot.ts` 89c14a9be3, `player.ts`
47fa3b893d, `venue.ts` 950d5b337a, `walkgrid.ts` e8111a175d, `hud.ts` 0e34bd2fb8, `collide.ts` 7b5ae9a25b,
`index.html` f7a1c87dff): every row, the contracts and the `people/` internals hold, and no sum moves. The Retro module
is still only on `origin/claude/wip-modes` (its WIP snapshot 94b0d52, `style.ts` 9bfd9da822, the same blob as S1's
read) and not on `claude/modes`, so O15 stands. Seen, not measured (it isn't committed): the `tsu-foot` worktree has
uncommitted P1d work (`lot57/retro.ts`, `look.ts`, `sky.ts` and others new; `hud.ts` reads the quality segment's
`data-q` through `closest('button')` and names HD `hd`, which would move L17 and the bar's `onQuality` when it lands).

**S2a's re-measure (2026-11-08, about 23:10 UTC).** Lot 57's P1b and P1c are committed: `claude/onfoot` 47c71a6, merged
into `claude/sports-bar` at a5ac3fd. Every row was read again there. Moved since ab9fbe1: `main.ts` (bd91c72b38),
`lot57/lot.ts` (89c14a9be3), `player.ts` (47fa3b893d), `venue.ts` (950d5b337a), `walkgrid.ts` (e8111a175d), `hud.ts`
(0e34bd2fb8), `collide.ts` (7b5ae9a25b) and `index.html` (f7a1c87dff); new: `items.ts`, `doings.ts`, `talk.ts`,
`npcs.ts`, `crowdview.ts`, `crowd-worker.ts`; the rest unchanged (`data.ts`, `mats.ts`, `input.ts`, `clock.ts`,
`coords.ts`, `geom.ts`, `driver.ts`, `tex.ts`, `vite.config.ts`, `trees.ts`, `wheels.ts`). **Moved:** L17 (the new ids);
L3 and L12 gained additive members (in their rows). **Unchanged:** L1, L2, L4 to L11, L13 to L16 and L18 to L21. No row
the sums use moved, so the sums and both scripts stand (L12's grid rule is unchanged).

**S1's re-measure (2026-11-02, about 06:00 UTC).** Lot 57's P1a is committed: `claude/onfoot` ab9fbe1 (05:21 UTC),
merged into `claude/sports-bar` at ce67d8f. Every row was read again there (blobs: `main.ts` f0fe075d93, `lot57/lot.ts`
81b3e3ae80, `data.ts` b79ce775b0, `mats.ts` 20663b80bd, `player.ts` 7e31264c0f, `venue.ts` e23389c3a3, `walkgrid.ts`
671715d7a0, `hud.ts` 7778cc9519, `input.ts` 7a330e13fe, `clock.ts` d0acb2b759, `coords.ts` 892d8561a0, `geom.ts`
6a1076c08d, `collide.ts` 4b9c998737, `driver.ts` 2134e52a54, `tex.ts` 4d47113eb4, `index.html` 2b74676c70,
`vite.config.ts` 7bf87eb386; new since the plan: `trees.ts` 2dd2efbc92 and `wheels.ts` 23081a0a79). **Moved:** L2 (a
fourth `ParkedCars` argument), L3, L5 (the far detailed cars at Ultra), L7 (your car's lamps off), L9 (LOD 0 at High
too, built at load), L11 (only palms instanced) and L20 (a slice-trimming plugin). **Unchanged:** L1, L4, L6, L8, L10,
L12 to L19 and L21. No contract the bar relies on broke: each move is additive or in Lot 57's own choices, and the bar
states its own choices for every one (the module map). The rows below carry the S1 values; the earlier reads stay in
the plan's history.

| Row | What | As measured | Where the plan uses it |
| --- | --- | --- | --- |
| L1 | `PRESET` (`main.ts`) | Low: no shadow map, no post, no bloom, no GTAO, MSAA 0, pixel ratio up to 1, render scale 0.85, 0 point lights, people `'phone'`, textures 512. High: 2048 map, post, bloom, no GTAO, MSAA 4, pixel ratio up to 2, scale 1, 4 lights, people `'high'`, 1024. Ultra: as High with a 4096 map, GTAO and 8 lights. **S4 (P1d, `claude/onfoot` 3386549, merged at 5c572f6; `main.ts` read there): the ids are `low`, `hd` and `ultra` (`'high'` still read as HD). Low moved: a 1024 sun map (hard one-step texels, `BasicShadowMap`, a short list of casting batches in `lot57/look.ts`), no post, bloom, GTAO or MSAA, pixel ratio up to 2, render scale 1, 0 lights, people `'phone'`, 512, and the Retro look (`lot57/retro.ts`). HD (High renamed) and Ultra are unchanged field for field.** | The bar's `PRESET` copy (module map, `main.ts` row) |
| L2 | Parked cars' quality (`main.ts`, `carQuality`) | `'phone'` on Low and High, `'high'` on Ultra; when the quality changes, `applyQuality` disposes the `ParkedCars` and builds a new one, refills it with the same share and seed, and refreshes the colliders. **S1 (ab9fbe1):** the same, and `ParkedCars` takes a fourth argument, `farDetail` (default false), which Lot 57's page sets on Ultra: the cars beyond `near` are then the game's phone-quality traffic models, not casting, instead of 152-triangle stand-ins. The bar passes false (its sums count stand-ins) | The bar's own choice, which matches it (module map, `lot.ts` row) |
| L3 | Detailed parked cars (`main.ts`, `nearCars`) | 12 on Low, 36 on High and Ultra, set in `applyQuality`. **S1 (ab9fbe1): 12 on Low, 24 on High, 40 on Ultra.** S2a (47c71a6): the same counts; new, Lot 57's own: `parked.nearDist = 45` m on Low, and a give-way rule that lowers `near` while a frame runs over its preset's triangle budget | Not used: the bar sets `near` per state |
| L4 | `NEAR_CAP` (`lot.ts`) | At most 40 detailed cars, whatever `near` says | The bar's `near` never passes 36 |
| L5 | The stand-in (`lot.ts`, private `proxyGeometry`) | Two boxes and four 8-sided wheels: 152 triangles. Stand-ins cast (`castShadow = true`), and of the detailed parts only paint and trim do. S1: unchanged; the new far detailed parts (L2's `farDetail`) don't cast | "What things cost"; `visibility.ts`'s casting rule |
| L6 | `fill(share, seed)` (`lot.ts`) | A stall fills when a seeded draw is under `share × (0.75 + 0.5 × max(0, 1 - d / 90))`, d the distance to Lot 57's gate at local (-5, 20); each car is pulled toward its wheel stop along world z by `(stallD - car length) / 2 - 0.2`, with `stallD` 5.5 from `coords.ts`. `main.ts` passes share `0.12 + 0.92 × crowd share` (at most 0.96; 0.05 when closed) and seed `day × 100 + hour`. | The bar's stalls face 0 or π, 5.5 m deep, and it passes `min(1, share / 0.84)` (module map, `lot.ts` row); the poses' fill seed 621 |
| L7 | `yourCar` (`lot.ts`) | The car at (x, z - 0.15), turned by the stall's `face`, every mesh casting. S1: the same, and parked with its lamps off (its lit lamp materials are copied unlit) | The bar's door and spawn (module map, `lot.ts` row) |
| L8 | The door and the spawn (`lot.ts` `buildLot`, `main.ts`) | The driver-door point at (x - 1.25, z + 0.6) from your stall; the page places you at (door.x, door.z - 0.2) | The same |
| L9 | Your avatar's level of detail (`main.ts`) | **S1 (ab9fbe1):** built at LOD 1 at the preset's people quality, and **LOD 0 on High and Ultra**, built during loading (or, after a switch from Low, two frames after a "Building your driver up close…" toast); third person shows LOD 0 once it's built; on High the LOD 0 doesn't cast and its LOD 1 is kept visible on layer 1 to cast; on Ultra the LOD 0 casts itself; a change of people quality rebuilds the avatar. (Read at 3ab822eb73 and before: LOD 0 only on Ultra, set 800 ms after you switch to third person, one synchronous build in the loop; leaving Ultra sets LOD 1.) In first person it puts the body on layer 1 alone, and at setup it enables layer 1 on the sun's shadow camera (`env.sun.shadow.camera.layers.enable(1)`). That records **Lot 57's intent**, a body the main camera doesn't draw that still casts, not what happens: in three.js 0.160.1 the shadow pass tests layers against the main camera, so the body casts into no map (see "Shadows in three.js 0.160.1"). Re-read at `main.ts` 3ab822eb73 (11:09 UTC), that part is unchanged. | "Who is at which LOD": the bar builds it differently, on purpose, and casts with a hidden caster instead |
| L10 | Casting (`main.ts` `applyQuality`) | Each mesh's first `castShadow` is kept in `userData.cast`; `applyQuality` puts every mesh back from it when there's a map (Lot 57's `venue-plants` only on Ultra) | `visibility.ts`'s casting rule |
| L11 | `plantTrees` (`main.ts`) | **S1 (ab9fbe1):** palms only, from the game's `Props`: `palmTrunk()` and `palmCrown(low ? 0 : 1)`, in up to 4 `InstancedMesh`es (the palms within 120 m of the venue casting, the rest in `-far` meshes that don't); the bounding sphere computed once after placing; rebuilt on a change of people quality. Lot 57's olive and shade trees are now built in code by `lot57/trees.ts` into its world batches. (Before: palms and shade trees, `treeCanopy(low ? 1 : 3)` and `treeTrunk()` too, all casting.) | Our street trees: the bar instances its 6 palms and 4 shade trees from `Props` itself (`palmCrown(low ? 0 : 1)`, `treeCanopy(low ? 1 : 3)`, `palmTrunk()`, `treeTrunk()`, all casting, spheres after placing), its own choice, as the costs row states |
| L12 | The walk grid (`walkgrid.ts`) | `CELL` 0.5 m, world-aligned; `RADIUS` 0.3 m; a cell is free when it and its four neighbours are in the region and its centre is at least `RADIUS + 0.02` from every collider; A* is 8-connected with no corner cutting; `path()` snaps an end that isn't free to the nearest free cell within 3 m; two heights, 0 and 0.15 m (`raised`). S2a (47c71a6): unchanged; `computeFree` takes an optional list of people (P1c's soft people) | The bartenders' lane path, the patio, the front's ramp, S1's walk checks, `sportsbar_zones.py` |
| L13 | The camera and seating (`player.ts`) | Third person 2.4 m behind, 0.45 m right, 1.75 m up, pulled in by walls; `hide` under 0.7 m; pitch -55° to 45°; seated, the look turns at most 100° either side of the seat's facing; seated eye `seat.y + 0.68` | "Camera"; `BarPlayer` |
| L14 | `ROAD_W` and the motorways (`data.ts`; measured again at blob 59611bda6d on 2026-10-21 at about 10:33 UTC) | Primary 12 m one-way, 24 m otherwise; secondary 11.5 and 30; tertiary 14; residential, unclassified and living street 11; service 6 (parking aisle 7, driveway 6, alley 5); 0 for other classes, motorways among them. Of the motorways it draws only the CA-57's pieces over Orangewood, picked by position, as a raised slab 12.5 m wide one-way (25 m otherwise) from 6.6 to 7.6 m up, with a pier every 28 m; it skips every other motorway piece and reads no `br`, `lv` or `tn` | `engine/streets.ts` copies the widths and adds its own motorway widths and bridge rule (module map, `data.ts` row); the front's clearances; the trees' rule |
| L15 | `clock.ts` | `CAPACITY` 220; the noise is ±10%, hashed from the calendar weekday and whole hour | The bar's `Schedule` (its own capacity and `noiseSeed`) |
| L16 | `coords.ts` | `ORIGIN` (-5100, -8350); `PLAN.lot` stalls 2.75 m × 5.5 m | E0's Lot 57 def; L6 |
| L17 | The ids `Hud` binds (`hud.ts`) | `hud`, `act`, `act2`, `car`, `stick`, `knob`, `toast`, `hint`, `viewBtn`, `viewLabel`, `menu`, `crowd`, `crowdText`, `about`, `pause`, `segView`, `segQ`, `segClock`, `segMotion`, `day`, `hour`, `hourOut`, `clock`, `hours`, `loading`, `status` and the canvas `view`; a `[data-close]` button inside `about` and inside `pause`, bound without a null check; `data-v`, `data-q`, `data-c` and `data-m` buttons in the segments; `bar` with an `i` inside for the loading bar. **S2a (47c71a6): also `caption`, `chips` with `reply0` and `reply1`, `status2` with `status2Text`, and the sheet `order` with `orderTitle`, `orderWho`, `menuItems` and a `[data-close]` button, bound in the constructor without null checks** (S1's page lacked them; S2a's carries them) | `sportsbar.html` (module map, `hud.ts` row) |
| L18 | `Action` (`input.ts`) | `'act' \| 'act2' \| 'view' \| 'car' \| 'carSkip' \| 'pause' \| 'stand'` | `BarAction` |
| L19 | Seat and spot kinds (`venue.ts`) | `Seat.kind`: `'bench'`, `'stool'`, `'hightop'`, `'picnic'`, `'lawn'`; `Spot.kind`: `'bar'`, `'truck'`, `'game'` | The bar's seats; `Slot` |
| L20 | The page's build and dev server (`vite.config.ts`; blob 7bf87eb386, measured on 2026-10-21 at about 10:33 UTC, the same blob at ab9fbe1) | Port 5757; `json: { stringify: true }`; output to `dist/onfoot/`; a `trimSlice` plugin trims Lot 57's slice at build time to its view box and the fields it reads | The bar's own config and its port, 5758 (module map, `index.html`, `vite.config.ts` row) |
| L21 | Friday's and Saturday's hours (`clock.ts`; blob d0acb2b759, the 06:00 read, unchanged at 10:32 UTC) | Open 11:00 to 01:00, so `[11, 25]` in a `Schedule`'s 0-to-26 hours, with the 00:00 to 01:00 hour counted for the evening before: a 24-to-25 band | E0's Lot 57 `Schedule` ("A venue is data") |

The people builder's costs and build times (the LOD rows under "What things cost") aren't from Lot 57's code: they're
Lot 57's plan's measurements of `people/` (`PROJECT_OC_ON_FOOT.md`, 14 October), quoted with that date. S1's
re-measure covers them too, with `stats()` on a person built at each level.

Sit works, and the crowd chip shows the level from `clock.ts`. `src/onfoot/people/` (the people builder) is committed
and shared.

### The module map

Before E0 the bar never edits `lot57/`, `main.ts`, Lot 57's page or `people/`. Instead:
- it imports through `src/onfoot/engine/`, a facade of one-line re-exports;
- it adds new `engine/` files;
- it puts its own files in `src/onfoot/venues/sportsbar/`.

| Lot 57 today | Before E0 (S1 to S4): what the bar does | At E0 |
| --- | --- | --- |
| `geom.ts`, `collide.ts`, `walkgrid.ts`, `driver.ts` | `engine/geom.ts` and so on: `export * from '../lot57/geom'`. Used as they are. The bar uses `raised` for its slab, front walk and patio. | Moved into `engine/`; `lot57/*.ts` become re-export shims. |
| `player.ts` | `engine/player.ts` re-exports `Player`, `STEP`, `WALK`, `JOG`, `Stick` and `View`. `venues/sportsbar/player.ts` declares `class BarPlayer extends Player`, which overrides two members. (1) `get indoors()`: `def.indoor(u, v)` at the player's frame position, so walking-only applies inside the bar. (2) `camera(cam)`: it calls `super.camera(cam)`; indoors in third person it then pulls the camera toward the head, along the same line, until it's at most 3.3 m above the floor (0.3 m under the ceiling), keeping Lot 57's look target, and returns Lot 57's `{ dist, hide }` with `dist` measured after the pull. Its constructor takes Lot 57's three arguments (`set`, `grid`, `roadAt`), passes them to `super`, and then takes the venue def and frame. `View` stays `'first' \| 'third'`; the overhead view isn't a `Player` view (next row). | `Player` takes an `indoor(x, z)` predicate and a ceiling height; `BarPlayer` goes. |
| (the camera, on `Player`) | New `engine/overhead.ts`, written by the bar: an `OverheadCamera` with a target, yaw, pitch (35° to 75°), distance (8 to 35 m), the clamp box and the wall cutaway. The bar's `BarView = View \| 'overhead'` lives in `venues/sportsbar/views.ts`. In overhead the page calls `overhead.update(cam)` instead of `player.camera(cam)`. `player.view` keeps the last person view, so V goes back to it. | `engine/camera.ts` holds all three views, and Lot 57 can use the overhead too. |
| `input.ts` | `engine/input.ts` re-exports `Input` and `Action`. `venues/sportsbar/input.ts` defines `BarAction = Action \| 'overhead' \| 'needs' \| 'guide' \| 'radial' \| 'menu1'` … `'menu6' \| 'rotL' \| 'rotR'`. It also defines a `BarInput`, which holds one Lot 57 `Input` and adds its own listeners: O, Tab, G, 1 to 6, the wheel and the gamepad's LB (button 4). In overhead view it sets `input.enabled = false`, so Lot 57's stick and look stop, and handles pointers itself: one-finger pan, pinch zoom, two-finger twist, tap. E and Q still arrive as Lot 57's `'act'` and `'act2'`; in overhead the bar treats them as rotate ±45°. While the radial menu is open, `Input` is disabled and the right stick picks. | `Input` takes a key map and extra actions; `BarInput` goes. |
| `hud.ts` | Used as it is. `sportsbar.html` carries every element id, close button and segment button that Lot 57's `Hud` binds (L17 as measured; S1's re-measure lists them again from `hud.ts`), with the bar's own text. So the toasts, hint, pause sheet, quality and clock controls, action buttons and crowd chip work unchanged. The bar's `venues/sportsbar/hud.ts` (`BarHud`) adds the needs strip and panel, the mood face, the queue icons, the radial menu, the person card, the TV chip and guide, the Cheer button and the three-way view control. `Hud.setView()` is only ever called with `'first'` or `'third'`; for overhead, `BarHud` sets `viewLabel` and the three buttons' `aria-pressed` itself. No extra listener is needed: Lot 57's `segView` listener already passes the clicked button's `data-v` to `onView(v)`, so the bar's third button, `data-v="overhead"`, arrives as `onView('overhead')` (typed `View` by Lot 57, a string at run time). The bar's `hud.onView` widens its argument to `BarView` and goes to that view; called with no argument, from `viewBtn`, it cycles first, third, overhead. The quality segment's labels read Low, HD and Ultra over Lot 57's `data-q` values `low`, `hd` and `ultra` (P1d's; `high` before; see "Graphics: Low, HD, Ultra"). | `Hud` takes its ids and views as options. |
| `lot.ts` | `engine/lot.ts` re-exports `Stall`, `ParkedCars` and `yourCar`; the bar never calls `buildLot`. `venues/sportsbar/lot.ts` builds the bar's asphalt, aisle 416 (see "The front"), the stall striping and wheel stops along aisle 415, the pole lights and the front walk. Its stalls are data, `def.parking.stalls`, in Lot 57's `Stall` shape (local metres). **The parked cars' quality is the bar's own choice per preset:** `'phone'` at Low and HD and `'high'` at Ultra, the same as Lot 57's page as measured (L2), so Ultra's detailed parked cars are the game's high-quality traffic models (5.58k to 5.60k triangles each; see "What things cost"). Like Lot 57's page, when the quality changes between those two the bar disposes the `ParkedCars`, builds a new one at the new quality, refills it with the same share and seed, and refreshes the colliders. `fill(share, seed)` runs when the clock changes and `update(x, z)` each frame. `near` is the bar's visibility rule's, by preset and by inside, outside or overhead (0 to 36; see "Inside, outside and overhead"), never Lot 57's own per-preset count (L3), and under `NEAR_CAP` (L4); then `update(x, z, true)`. Your car is `yourCar(stall, car, paint, quality)` at the preset's people quality (`'phone'` on Low, `'high'` on HD and Ultra), plus the bar's own 152-triangle stand-in of it, built the way Lot 57's stand-in is built (L5), in your paint. **What `fill()` and `yourCar()` do as measured (L6, L7) shapes the bar's stalls until E0;** S1 re-checks these three after its re-measure. (1) **Every stall faces 0 or π and is 5.5 m deep,** because `fill()` pulls cars in along world z by Lot 57's stall depth. The courtyard allows it: all the bar's stalls stand perpendicular to aisle 415's two east-west legs (58.8 m at z ≈ -9395 and 42.7 m at z ≈ -9375), none on its 13 m north-south leg or its 18 m diagonal. (2) **The courtyard would fill at about 0.84 of the share** (0.75 to 0.94 by stall), because `fill()` favours stalls near Lot 57's gate point (L6). For the bar that point is game (-6621.5, -9313.8), south of the tip and 55 to 92 m from the stalls. So the bar passes `min(1, share / 0.84)`, with 0.84 recomputed from the re-measured rule. (3) **Your car sits 0.15 m off its stall's centre** along the stall's axis (L7). **Your door and the spawn.** Lot 57's `buildLot` puts the driver-door point at a fixed world offset from your stall (L8), which suits only its own row facing 0, and the bar never calls `buildLot`. So the bar's `lot.ts` turns the offset with the stall: the door point is your car's centre, (x, z - 0.15) where `yourCar` puts it, plus the offset (-1.25, +0.75) turned by the stall's `face` f as three.js turns the car (an offset (a, b) turns to (a cos f + b sin f, -a sin f + b cos f)). Facing 0 that's L8's (x - 1.25, z + 0.6); facing π it's (x + 1.25, z - 0.9). The spawn is 0.2 m from the door point along the same turned axis, as Lot 57's page places you (L8): (x - 1.25, z + 0.4) facing 0, and (x + 1.25, z - 0.7) facing π. If the re-measure moves L7 or L8, these follow it. The `yourCar()` hook returns your stall and the door point, as on Lot 57's page. | `fill()` takes a "near" point and offsets along each stall's own axis. |
| `mats.ts`, `tex.ts` | The bar doesn't call `makeMats`: it would build Lot 57's sign atlas, reader board and a dozen textures the bar doesn't use. `venues/sportsbar/mats.ts` builds the bar's own materials from `tex.ts`'s generic texture functions and from `mats.ts`'s `glowify` and `GLOW` channels: a is the venue's own lights, b the street and lot lights, c the interior. It has its own `setNight`. | A shared base in `engine/mats.ts`, plus each venue's own set. |
| `clock.ts` | `engine/clock.ts` re-exports the generic part: `DAYS`, `ClockState`, `CrowdLevel`, `anaheimDate`, `pacificOffset`, `liveClock`, `fmtClock` and `parseDay`. New `engine/schedule.ts` has `isOpen`, `closesAt`, `opensAt`, `crowdShare` and `crowdLevel`. Each takes a `Schedule` and an optional `extra(day, hour)` factor (below). The bar never calls Lot 57's own `isOpen` or `crowdShare`. | `lot57/clock.ts`'s functions become wrappers over Lot 57's `Schedule`. A unit test compares the old and new functions at every half hour of a week. |
| `coords.ts` | Not imported: it's Lot 57's `ORIGIN` and `PLAN`. New `engine/frame.ts`: `makeFrame(originGame, axisU, axisV)` returns `toLocal` and `toGame`, `toFrame` and `fromFrame`, `dirToLocal` and `yawFromFrame`. `toLocal` and `toGame` convert between game and local coordinates; local is world-aligned with its origin at the frame's origin, so the game's sun and sky stay right. `toFrame` and `fromFrame` convert between local and (u, v). The bar's origin is O. | Lot 57's coords use a world-aligned frame from `engine/frame.ts`. |
| `data.ts` | Never imported, directly or through a re-export, because it statically imports Lot 57's `slice.json`. New `engine/streets.ts`: `buildStreets(kit, mats, slice, frame, opts)`, written for the bar on `data.ts`'s approach. It handles sidewalks, crosswalks, buildings and land use, and copies the class road widths (`ROAD_W`, L14, marked as a copy). **Motorways and bridges (ours; `data.ts` draws no motorway but its own CA-57 bridge and reads no `br`, `lv` or `tn`: L14).** Motorway carriageways are drawn 14 m wide one-way (28 m otherwise; every I-5 piece here is one-way), the width the trees' rule already uses, and motorway links 8 m one-way (16 m otherwise); other links take their class's width. Every drivable piece lies on the ground, as `data.ts` lays its ribbons, except in three cases. (1) Over its `br` spans it's a deck: a 1 m slab whose top is 7.6 m up, its ribbon on top, on round piers (the deck `data.ts` gives its CA-57, L14). The piers stand every 28 m along a span, the first 14 m in, 0.9 m in radius, as `data.ts` places its CA-57's (`along(pts, 28)`, a 0.9 m cylinder), except that a pier whose footprint meets the ribbon of a piece drawn beneath the deck there (lower by at least the 5.5 m clearance, Katella's 24 m carriageway among them) is left out. (2) Between ground and deck it ramps at 5%, so over 152 m, along the drivable network: a point's height is 7.6 × max(0, 1 − D / 152) m, D being its distance along the network to the nearest `br` span, so every piece that meets at a connector has the same height there; a ramp's sides run down to the ground as an embankment. (3) Its `tn` spans aren't drawn (the underpasses of Disney Way, seg 221, and of link 562). On this slice 29 drivable pieces have `br` spans and are drawn as decks over them: 21 motorway pieces and links (the I-5's carriageways 222, 232, 358, 438 and 560 among them), and 8 tertiary pieces of East Gene Autry Way (447, 470, 566, 574, 576, 578, 598 and 600), all 8 in the far set, beyond 210 m. A ramp raises only four pieces without a span of their own, all motorway: the I-5's 183, 244 and 362 and link 591. Every crossing without a junction is at least 5.5 m apart in height (a 1 m deck over 4.5 m of headroom) or in a tunnel span (5 of them). `sportsbar_sets.py` checks both and counts the piers the rule leaves out. The Katella bridge polygon (infra 92) is a slab under the decks, from 6.5 to 7.55 m: its top is 5 cm under the decks' tops (7.6 m) and its underside 0.1 m under theirs (6.6 m), so neither face fights a deck's where they overlap. So the I-5's five near carriageway pieces (560, 362, 222, 358, 438) and seven near links (360, 361, 365, 424, 425, 561, 562) are all drawn in the near set, and the light streams run on the carriageways at their drawn height. `opts` are the view box, the glazed sectors and the near radius (210 m) that pick the near set, `dropSegs`, `dropBld`, `keepHost`, the kerb rules, the far set's detail (`'simple'` at Low and HD, `'full'` at Ultra; switching to or from Ultra rebuilds the far batches) and an `extras(slice, frame)` hook. It builds two sets of batches, and both are drawn in every state: **the near set** in detail, every feature on every layer with any part in the glazed sectors within 210 m of the unit's centre; and **the far set**, the rest of the slice, simple (untextured, in vertex colour, merged into 4 batches) at Low and HD, full at Ultra (see "The allocations"). They're built apart because they're drawn at different detail. `tools/anaheim/sportsbar_sets.py` counts both from the slice, and S1 checks the built sets against that count. | `data.ts` becomes Lot 57's call to `engine/streets.ts`, with its extras: the Dupont block ring, the construction fence and the light towers. |
| `venue.ts` | `import type { Seat, Spot, Tree }` only. Types are erased, so no code comes with them. `Seat` and `Spot` are the base of the smart objects' slots. The bar's seats use Lot 57's seat kinds (L19: booth benches `'bench'`; the patio's bench tables `'picnic'`; bar, window-rail and patio-rail stools `'stool'`; high-top stools `'hightop'`), so `Player.sit()` and `goTo()` take them unchanged. Its standing spots widen `Spot.kind` in the bar's own `Slot` type. | The types move to `engine/venue-types.ts`. |
| `main.ts` | Can't be imported. `venues/sportsbar/quality.ts` holds a copy of `PRESET`, marked `// COPY of lot57 main.ts PRESET: E0 replaces it with engine/quality.ts`, and is re-synced at S4. Its High and Ultra rows are L1 as measured, re-synced by S1's re-measure and again at S4; its Low row differs from L1 on purpose, per decision 15 (below the table). The bar's `venues/sportsbar/main.ts` follows `main.ts`'s structure for `applyQuality` and the loop, under the same marker, but its choices (the parked cars' quality and count, your avatar's level of detail, the trees, and what a change of people quality does to the crowd: every body rebuilt at the new quality on the time budget, under "People are slow to build") are its own and are stated in this plan, not inherited. The game modules Lot 57's page imports from `src/game/` (`Environment`, `configureTextures`, `Props`, the records board) are the game's, so the bar imports them directly. | `engine/quality.ts` (`PRESET` and `applyQuality`) and `engine/page.ts` (the loop and hooks), shared by both pages. |
| `index.html`, `vite.config.ts` | The bar has its own `src/onfoot/sportsbar.html` and `src/onfoot/vite.sportsbar.config.ts`, with a copy of the single-file plugin. It writes `dist/sportsbar/sportsbar.html`, a different folder from Lot 57's `dist/onfoot/`, so neither build empties the other's. Its root is `src/onfoot/`, like Lot 57's, so it sets `build.rollupOptions.input` to `sportsbar.html` (the default input would be Lot 57's `index.html`), and its dev server uses port 5758 (Lot 57's is 5757: L20). It keeps `json: { stringify: true }`, so the slice is embedded as one JSON string. | The plugin moves to `engine/`. |
| `people/` | Not edited before E0: see "Who changes `src/onfoot/people/`". | The bar's clips join `people/anim.ts`. |
| P1b: Order, Join, Leave, held items. P1c: NPCs, groups, the crowd, staff. (Both landed: 7d94139 and 47c71a6.) | If they exist when S2a and S3a start, the bar imports them through the facade like the rest. If not, it writes them in `engine/` (`actions.ts`, `held.ts`, `groups.ts`, `crowd.ts`, `staff.ts`) from `PROJECT_OC_ON_FOOT.md`'s spec, and says so in `PROJECT_OC_HANDOFF.md`. **S2a's choice:** the bar uses P1b's HUD pieces through `Hud` (the order sheet with our menu, the captions, the order and holding chip). It doesn't use `lot57/items.ts`: each of its items is three meshes of its own, while this plan draws every held item as an instance of six shared meshes ("Held items, table items and game pieces"), so the bar's `engine/sim/held.ts` holds them; nor `lot57/doings.ts`, which is bound to Lot 57's `Venue` and `Crowd` (the bar's ordering is S2a's action queue and its two scripted staff, `venues/sportsbar/life.ts` and `crew.ts`). P1c's people are S3a's to adopt or not. The handoff says so. | One copy survives: Lot 57's if it landed first, otherwise the bar's. |
| (new) | `engine/sim/`: needs, moods, personality, smart objects, the action queue, utility AI, interactions, relationships and memory, the TV leagues, tokens, saving, fillers and the clip layer. Written engine-first; the bar turns it on. | Unchanged. |
| (new: what's drawn inside and outside) | `venues/sportsbar/visibility.ts`, the bar's own, written in S1 (cars and streets) and extended in S3a (people). It owns the rule in "Inside, outside and overhead": once a frame, after the camera moves, it works out the state from the camera and the view, and sets `parked.near`, swaps your car and its stand-in, picks each live person's draw mode (LOD 0 for your avatar at Ultra only, LOD 1 or 2, a card, or hidden) and whether they cast, and freezes or frees the Ultra pool spots' shadow maps. **The street sets and the street trees don't change with the state:** both street sets and all ten trees are drawn inside, outside and overhead, so no street feature can appear or vanish at a door. Two more duties: (1) **What casts into the sun's map doesn't change with the state either.** At HD and Ultra, in every state, the sun's map takes the venue's casting batches, both street sets, the trees, the parked cars and your car as they're drawn (detailed, or as stand-ins), the item meshes, and `castPeople` people (HD 6, Ultra 20): your avatar, wherever it is, and the others outside the unit nearest the camera (the overhead's target in overhead), **each casting with its LOD 1 body**: a caster drawn at LOD 1 casts as drawn, and one drawn at LOD 2 keeps its LOD 1 under it as a hidden caster, the LOD 2 not casting; the build queue builds every caster's LOD 1 (see "People are slow to build"), and until it lands that person isn't in the casting set. Outside, the people drawn as meshes always include the casting people, so no caster is a card on one side of a door and a mesh on the other; inside and overhead everyone built is a mesh. Nobody else inside the unit casts into the sun's map: the roof's shadow covers them, and their contact shadows are the blobs. At Ultra the people at a pool table's slots cast into that table's spot map alone (see "Shadows in three.js 0.160.1"). So stepping through a door changes no shadow in the sun's map; the only shadows that change there are those of the swapped objects themselves (a stand-in's for a detailed car's), which are among the listed swaps; a caster's drawn LOD can change at a door, but it casts with the same LOD 1 body on both sides. A guest who walks out to the patio joins the casting set as they cross, wherever the camera is. Lot 57's stand-ins cast and its `applyQuality` puts every mesh's `castShadow` back from `userData.cast` (L5, L10), and the people builder casts LOD 0 and LOD 1 bodies and not LOD 2 ones (the contract); so after `applyQuality`, and whenever the casting set or a caster's level changes, `visibility.ts` sets casting itself: on for the `lod1` of each person in the set (shown, or hidden under its LOD 2), off for everyone else and for every LOD 0 and LOD 2 mesh, and it sets up the hidden casters and each mesh's map membership ("Shadows in three.js 0.160.1"). `vis()` reports each map's members. Keeping the cars, the items and the people casting while you're inside costs HD's inside frame 23 calls (18 drawn into the sun's map and 5 empty ones for the casters' hidden LOD 1s in the pass) and 93.1k, and Ultra's 209 calls (57 drawn into the sun's map, 114 empty ones in the two pool spots' maps and 38 for the casters' hidden LOD 1s in the pass and GTAO's) and 376.5k (the sums), both inside their margins. (2) **Restyling at Low.** `RetroStyle` styles each scene child once, by its epoch marker, so a mesh that appears later under an already-styled group would render with its standard material under `RetroPass`. With the Retro style attached, it calls `retro.restyle(group)` after every change it makes to a subtree: each person's LOD swap or body rebuild, each card-to-mesh swap, and each swap of your car and its stand-in. `restyle()` is idempotent, so a repeat costs one traverse. A LOD 0 body's `hair-cap` and `hair-cards` are marked `retroSkip` before that restyle (see "Who is at which LOD"). It reads `def.budgets`. Nothing in `lot57/` changes. | `engine/visibility.ts`; Lot 57 can use it for the Shed. |
| (the game's Retro style, `src/game/render/style.ts`, on `claude/modes`) | Imported directly, like `Environment`, once `claude/modes` has merged into `claude/sports-bar`: it's a game module, not Lot 57's. At Low the bar's page makes one `RetroStyle(renderer)`, calls `attach(scene, roots)`, and each frame `render(scene, camera, world)` in place of `renderer.render`, with `world` from the game's `Environment`: its `RetroWorld` fields are the sun direction (`sunDir`), `daylight`, `saturation`, the realistic `sky` to hide, the hemisphere light (`hemi`), the cloud deck (`clouds`), which it alpha-cuts to hard edges while it shows, and the lens `flare`, which it hides. The bar passes all seven. Leaving Low calls `detach()`. The module also has `restyle(o)`, `unstyle(o)` and `watch(roots)`; `stylizer.isMine(m)` says whether a material is one of its toon materials; a mesh with `userData.retroSkip` is left alone; and a material with its own shader hook is converted only if the hook fits a toon shader (the hook-fit rule: a hook that writes a physically based identifier, such as `computeSpecularOcclusion`, keeps its own material). The rule doesn't catch a hook that sets a variable only the physical shader declares: the LOD 0 hair cap's and hair cards' hooks pass it, but their toon versions wouldn't compile, so the bar marks those two meshes `retroSkip` (see "Who is at which LOD"). As read again on 2026-10-21 at about 10:35 UTC (`style.ts` blob 5a1598bdd2, changed at 09:52 and 10:19 since the 05:53 read of d4209454c5; the API above is unchanged), uncommitted in the `tsu-modes` worktree (RS1). **S1's re-read (2026-11-02):** still uncommitted there (`style.ts` 9bfd9da822, last changed 2026-10-21 16:33 UTC) and not on `claude/modes`'s commits, so not merged here. The API holds; `RetroWorld` gains an eighth optional field, `sun` (the light that casts the shadows, for its shadow camera's depth range), and `RetroOptions` gains `shadowReach`. S4 passes all eight. Until it merges, the bar's Low draws with the standard materials at full resolution (S1 does). **S4 (2026-11-09):** RS1 still hasn't landed: `origin` has no `claude/modes` branch (only `claude/modes-trim`, with no `style.ts`), so nothing was merged from it. Lot 57's P1d, committed and merged here (3386549, merged at 5c572f6), wrote its own Retro module on the same design, `lot57/retro.ts` (`Toon`, which swaps each standard material for a toon one and keeps the page's own shader patches where they fit, and `RetroPass`, the one full-screen pass: tone map, ink from the depth, the sky in bands, a 5-6-5 palette with a 4 × 4 Bayer dither). The bar's Low now draws through it (`engine/retro.ts`, a one-line facade; `venues/sportsbar/look.ts`), so Lot 57 and the bar share one Retro look, as decision 15 wants; the bar's `BarToon` honours `retroSkip`, which Lot 57's `Toon` doesn't read. When RS1 lands, both pages move to it together at E0. | Unchanged: Lot 57's P1d uses the same module (as built, its own `lot57/retro.ts`, which the bar shares until RS1 lands). |

The `PRESET` values (L1, as measured; S1 re-measures them):

| | Low | High (the bar's HD) | Ultra |
| --- | --- | --- | --- |
| Shadow map | none | 2048 | 4096 |
| Post-processing | off | on | on |
| Bloom | off | on | on |
| GTAO | off | off | on |
| MSAA | 0 | 4 | 4 |
| Max pixel ratio | 1 | 2 | 2 |
| Render scale | 0.85 | 1 | 1 |
| Point lights | 0 | 4 | 8 |
| People quality | phone | high | high |
| Textures | 512 | 1024 | 1024 |

**The bar's Low row (decision 15).** Decision 15 (`PROJECT_OC_DECISIONS.md`) makes Low a full-resolution Retro look,
the phone default, not a scaled-down fallback. So the bar's copy changes Lot 57's Low row in three places, and records
the change under the copy's marker:
- render scale 1 and pixel ratio up to 2, never under 1 (the game's `RETRO` preset on `claude/modes`, as read);
- the Retro style module on (`style: 'retro'`): its single full-screen pass replaces the composer, which stays off;
- still no shadow map. The game's `RETRO` preset turns on a 1024 hard sun map; the bar's Low doesn't, because a sun
  pass would redraw your car (26 calls) and the parked cars (up to 25) and break Low's whole-frame budget (see the
  budgets). Its hard shadows are the hard-edged blobs and the baked light. That differs from the `RETRO` preset and from
  decision 15's "hard shadows", so it's recorded as an open question for the owner, not settled here (see "Owner
  questions").

The other two rows are Lot 57's High and Ultra (L1); decision 15 calls High "HD". Lot 57's P1d brings the same three
modes, and when it lands the copy is re-synced to it (S4).

**S4's re-sync (2026-11-09, P1d merged at 5c572f6).** Lot 57's P1d made its own Low the Retro look at full
resolution too (render scale 1, pixel ratio up to 2), so the bar's Low row now differs from L1 in one field only: Lot
57's P1d Low draws a 1024 hard sun map with a short caster list, the bar's draws none (owner question 1, O18, still
open; the bar's Low frame measured 111 to 119 calls of its 150 at the budget poses, `PROJECT_OC_PROGRESS.md`). The HD
and Ultra rows equal Lot 57's field for field; `minPR`, `style`, `cars` and `far` are the bar's own fields. The bar's
choices L2 and L9 sit beside, checked against the re-measured rows: Ultra's high-quality parked cars match L2 (Lot 57's
page still uses `'high'` traffic models on Ultra and `'phone'` on Low and HD; the bar still passes `farDetail` false,
its sums counting stand-ins), and your avatar's LOD 0 is still built only at Ultra, during loading or behind
"Preparing Ultra…" (Lot 57 builds its LOD 0 at HD as well: the difference stands as planned, under "Who is at which
LOD"). The suite's `preset` check (`tests/sportsbar-s4.mjs`) compares the two tables from `origin/claude/onfoot` and
fails on any difference not written up here.

**When the move happens (E0).** Lot 57's files belong to the `claude/onfoot` workflow and are being edited now. So:
1. **Until Lot 57's P1d is committed,** the bar never edits `lot57/`, `main.ts`, `index.html` or `people/`, as in the
   table.
2. **After P1d is committed,** E0 does the move as one mechanical commit, on a branch that has merged `claude/onfoot`.
   - It's done by whichever workflow then owns `claude/onfoot`, or by the S4 builder after the merge.
   - It does everything in the table's last column.
3. **E0's check.** Lot 57's own checks pass unchanged after it:
   - its walk test;
   - `stats()` at each preset;
   - its screenshots, compared pixel for pixel at the same clock, seed and quality.

   The bar's S1 to S4 checks pass too.

### Who changes `src/onfoot/people/`

Three pieces of work change the people builder:
- **F5's people specs:** a finger rig that adds bones, the expression system and the hair silhouette. They're designed
  as specs first, then built on `claude/people-2` (the `tsu-people` worktree).
- **Lot 57's P1d** (maximum graphics) on `claude/onfoot`: people lit with rim and fill, and LOD use at High and Ultra.
- **The bar's clips** (S2a, S2b and S3a): drink, eat, pool stance and shot, dart throw, shuffleboard slide, three dances,
  cheer, groan and clap, plus an upper-body overlay so a seated person can cheer.

**Who may change it before E0.** Only F5's builders (on `claude/people-2`) and Lot 57's P1d (on `claude/onfoot`). Where
both touch the same file, F5's change lands first and P1d's is rebased onto it, as the merge order below says. The bar
changes nothing in `people/` before E0 (step 4), and asks for anything it needs through `PROJECT_OC_HANDOFF.md`.

**Merge order:**
1. F5's implementation merges into `claude/always-on`.
2. `claude/onfoot` merges it, and P1d commits on top.
3. `claude/sports-bar` merges `claude/onfoot`.
4. E0 moves the bar's clips into `people/`.

**Before E0, the bar doesn't edit `people/`.** Its clips live in `engine/sim/clips.ts` as an external pose layer:
- After `person.update(dt)`, the layer finds the skeleton: the first `SkinnedMesh` in `person.group`.
- It looks bones up by name, never by index (`skeleton.getBoneByName('chest')`, with the names from `people/body.ts`'s
  `BONES`). So F5's new finger bones don't throw it off.
- It multiplies its own rotations onto those bones. `anim.ts` rewrites every bone on each update, so nothing
  accumulates.

**At E0** the clips move into `people/anim.ts` as new `AnimName`s and an overlay. That's one additive commit that
changes no existing clip, and the people test page's renders of the existing clips must stay pixel-identical.

### A venue is data

Each venue exports one `VenueDef` from `src/onfoot/venues/<id>/def.ts`. It's mostly plain data (JSON-compatible). It
also holds a dynamic import of its own slice and one predicate:

```ts
export interface VenueDef {
  id: 'lot57' | 'sportsbar';
  name: string;                 // from the venue's brand constant (BAR_NAME)
  template: 'taproom-yard' | 'sports-bar';
  slice: () => Promise<SliceJson>;              // import('../../../data/anaheim/sportsbar-slice.json')
  frame: { origin: [number, number]; u: [number, number]; v: [number, number] };   // game coords and unit axes
  anchor: [number, number];     // the open-data point (game x, z)
  groundM: number;              // terrain height under the site (the game's own grid)
  site: {                       // what of the data our layout replaces
    dropSegs?: number[];        // slice segments the street build skips (the bar: [416], redrawn by its lot builder)
    dropBld?: number[];         // slice buildings the street build skips
    replaceRing?: P2[];
    keepHost?: { bld: number; unit: P2[] };     // the bar: building 61, with our unit carved from it
  };
  edge: P2[];                   // the walkable boundary for this phase (local)
  schedule: Schedule;
  rooms: Room[];                // floors, walls with openings, ceilings, raised areas (frame polygons)
  indoor: (u: number, v: number) => boolean;    // inside a room with a roof; built from rooms; BarPlayer uses it
  ceilingM?: number;            // the bar: 3.6
  objects: Placement[];         // { type, id, at: [u, v], rot, opts? } from the smart-object catalogue
  screens?: ScreenPlacement[];  // { id, at, rot, w, h, channel: 'featured' | 1 | 2 | 3 }
  lights: Emitter[];            // baked at Low, a budgeted subset real at HD and Ultra
  staff: StaffPlan;             // counts by crowd share, capped by the budget; posts (bar lane, pass, host stand)
  staffPath?: [number, number][];               // the bar: the bartenders' lane path in frame (u, v), ending at H
  trees: Tree[];                // our street trees (Lot 57's Tree type, local metres); the bar's 10
  parking: { stalls: Stall[]; yours: number };  // Lot 57's Stall type, in local metres
  lines: string[];              // line-set ids
  sim: 'light' | 'full';        // Lot 57: 'light' (Phase 1 behaviour). The bar: 'full'.
  palette: Record<string, string>;
  budgets: Record<Quality, Budget>;
}
export type VisState = 'inside' | 'outside' | 'overhead';    // see "Inside, outside and overhead"
export interface Budget {
  calls: number; tris: number;  // the scene pass (see "Phone performance budgets")
  frameCalls: number; frameTris: number;      // the whole frame: the pass plus shadow maps, GTAO's pass and post
  live: number; staff: number;  // simulated people in the room, and how many of them may be staff
  drawn: Record<VisState, { lod0: number; lod1: number; atLod: number }>;
                                // atLod: how many live people are drawn as meshes (outside: the casting people first,
                                // then the nearest the camera); the lod0 and lod1 nearest the camera (the overhead's
                                // target) at those LODs, the rest LOD 2; everyone else a card. Inside and overhead
                                // it's the live cap. lod0 is 0 or 1:
                                // only your avatar, at Ultra (no NPC LOD 0; see "Who is at which LOD")
  cars: Record<VisState, { near: number; yours: 'detailed' | 'standin' }>;   // parked.near and your car
  castPeople: number;           // who casts into the sun's map, in every state: your avatar and the others outside the
                                // unit nearest the camera (the overhead's target), each with its LOD 1 body
  fillerMinM: number;           // no filler stands or sits closer to the player than this
}
export interface Schedule {
  capacity: number;             // fictional
  hours: [number, number][];    // per weekday, Sun..Sat: [open, close] in that business day's hours, 0 to 26
                                // ([11, 26] is 11:00 to 02:00 the next morning); [0, 0] closed
  bands: { from: number; to: number; share: [number, number, number, number] }[];   // Mon-Thu, Fri, Sat, Sun
                                // same 0-to-26 hours: a band from 24 to 26 is 00:00 to 02:00 of the next calendar
                                // day, counted in the column of the day the evening began
  events: { day: number; from: number; to: number; factor: number; label: string }[];   // fictional
  weather: { rain: number; fog: number };      // multipliers
  noiseSeed: number;            // the +-10% noise: lot57/clock.ts's noise() hash of the calendar weekday and whole
                                // hour, XORed first with noiseSeed * 83492791; Lot 57's seed 0 reproduces it exactly
}
// engine/schedule.ts
export function crowdShare(s: Schedule, day: number, hour: number, extra?: (day: number, hour: number) => number): number;
```

**The `extra` hook** exists for what the def can't hold: the featured match's ×1.25 comes from the TV schedule, not
from a fixed weekly event. The bar passes `tv.featuredFactor`, which returns 1.25 from 30 minutes before the day's
featured kick-off to its final whistle, and 1 otherwise (the times are under "The featured match"). It multiplies with
the listed events. Lot 57 passes nothing.

At E0, Lot 57's def is written from its `PLAN`: a world-aligned frame at its `ORIGIN` (L16), `sim: 'light'`. Its
schedule reproduces `lot57/clock.ts` exactly as it stands at E0 (L21 as measured: `[11, 25]` on Friday and Saturday,
with a 24-to-25 band for the 00–01 hour; E0's unit test compares the two at every half hour).

**`sim: 'light'` versus `'full'`.** Lot 57's plan says "no needs meters". With `'light'`, the engine runs Lot 57's
Phase 1 behaviour: sit, order, join and leave, talking groups and the crowd. With `'full'` it adds everything in the
next section. Lot 57 stays `'light'` until the owner asks otherwise.

## The Sims-like systems

Everything below lives in `engine/sim/` and is described as data, so a third venue can reuse it. The player and the
NPCs run on the same model: needs, moods, personality, smart objects and the same interactions. The player chooses;
NPCs choose by utility.

### Sim time

- **The clock is the venue's clock.** Live uses the device clock and weekday (Pacific). The test hooks can set a day and
  hour. The time presets map as at Lot 57.
- **Needs, actions and relationships run in sim minutes.** One sim minute is one real minute at 1× speed.
- **Tests can speed this up.** `setTimeScale(k)`, k from 1 to 120, and `fastForward(simMinutes)` exist for tests.
  Fast-forward advances needs, actions and matches deterministically. It doesn't move the device clock.

### Needs

Five needs for the player and every guest, each from 0 (empty) to 100 (full). NPCs also have a hidden sixth, bladder.
It drives restroom trips and isn't shown or given to the player, to keep a phone game light.

| Need | Starts (seeded) | Falls by, per sim minute | Main ways up |
| --- | --- | --- | --- |
| Hunger | 55–80 | 0.8 | Eating: +10 a minute while eating; a basket is +35 to +60 |
| Thirst | 50–75 | 1.6 (2.2 while dancing or playing) | Sips: +7 each, about 6 a drink; water +20 |
| Fun | 50–70 | 1.2 while doing nothing fun; 0 during a fun action | Games, watching, dancing, the jukebox, jokes |
| Social | 40–70 | 1.0 × (0.6 + 0.8·outgoing) when not in a group or conversation (0.6 to 1.4; 1.0 at 0.5); 0 in one | Talking, joking, cheering together, high-fives, toasts |
| Energy | 60–90 | 0.4 standing or walking; 0 seated; more in some actions (below) | Sitting +0.8 a minute; café de olla +15 |
| Bladder (NPCs, hidden) | 70–100 | 0.6, and -8 per finished drink | A restroom visit sets it to 100 |

- **Rates while doing things,** per sim minute:
  - watching the game: fun +2.5, × 1.6 while the screen shows the featured match in play (kick-off to final whistle;
    see "The featured match"), × (0.6 + 0.8 × fan);
  - pool: fun +6, social +2.5, energy -0.6;
  - darts: fun +6.5, social +2.5, energy -0.4;
  - shuffleboard: fun +6, social +2.5, energy -0.4;
  - a conversation: social +4, fun +1;
  - dancing: fun +8, social +2, energy -2.5;
  - eating: hunger +10.

  One-offs on completion: the jukebox, fun +6; water, thirst +20; restroom, bladder set to 100.
- **What a visit feels like:**
  - In a 10-minute visit that only watches the game, thirst falls about 16 and fun rises.
  - Standing alone at the back, social falls about 10.
  - So within a few minutes the meters give you a reason to act, which is the point.
- **No fail states.**
  - Nothing ends the visit or hurts you.
  - Low needs bring moodlets and a nudge in the UI ("Thirsty: the bar's 8 m away").
  - At energy below 10 the player gets one prompt, "Worn out. Head home?", with Drive (in the game) or Leave
    (on the page).
- **The meters** (see "Controls and UI") show each need as a bar with an icon, a word ("Thirsty", "Bored") and a colour
  band: 60 and up green, 30 to 59 amber, under 30 red. They aren't colour alone; there's always the word, and the
  number on tap.

### Moods, moodlets and emotions

- **Mood (0–100)** = 20 + 0.6 × the weighted needs average + the sum of active moodlets, clamped to 0–100.
  - **The weighted needs average** is `Σ b_k·m_k·n_k / Σ b_k·m_k` over the five shown needs. Bladder isn't in mood.
  - **The base weights b:** hunger 0.2, thirst 0.2, fun 0.25, social 0.25, energy 0.1.
  - **The trait multipliers m** are under "Personality".
  - **Labels:** Elated 85 and up, Happy 65–84, Fine 45–64, Meh 25–44, Low under 25.
  - **What it gives:**
    - Full needs read 80 (Happy).
    - Needs averaging 50 read 50 (Fine).
    - Empty needs read 20 (Low).
    - Elated takes a moodlet on top of good needs; a goal for my team at full needs reads 95.
  - **An average guest** (every trait 0.5, so every m is 1) arrives with needs averaging 62 and a mood of about 57
    (Fine). After 20 sim minutes standing alone doing nothing, the average is 41 and the mood 44.5 (Meh, just under
    Fine). Without moodlets, Low takes collapsed needs: an average under about 8. Otherwise it takes bad moodlets on top
    of poor needs. So "Low" means the AI has let someone down, and S3a checks for it.
- **Moodlets** are short events with a value that fades linearly to 0 over its duration:

| Moodlet | Value | Lasts (sim min) | Moodlet | Value | Lasts |
| --- | --- | --- | --- | --- | --- |
| Goal for my team | +15 | 10 | Great chat | +8 | 10 |
| Goal against my team | -8 | 6 | Shared a laugh | +6 | 8 |
| My team won | +20 | 30 | Joke fell flat | -4 | 4 |
| My team lost | -12 | 20 | High-five | +5 | 5 |
| Won a game (pool, darts, shuffleboard) | +12 × (0.6 + 0.8·competitive) | 15 | Toast | +6 | 8 |
| Lost a close one | -4 | 5 | Got a round | +10 | 15 |
| Good food (a favourite) | +6 | 15 | Bought a round | +8 | 15 |
| Introduced to someone | +4 | 6 | Brushed off | -5 | 5 |
| Too crowded (crowd share over 0.9, outgoing under 0.4) | -3 | while it lasts | Last call | -2 | until close |

- **Emotion.** One emotion is shown with the mood face. It's the strongest that applies:
  - Excited: a team moment in the last 5 minutes.
  - Playful: a joke landed, or the playful trait plus a happy mood.
  - Confident: won a game.
  - Social: in a good conversation.
  - Bored: fun under 30.
  - Lonely: social under 30.
  - Hungry, Thirsty or Tired: the matching need under 30, or energy under 25.
  - Gutted: their team lost in the last 20 minutes. It's mild.
  - Otherwise, Fine.
- **Emotions change behaviour.** These bonuses feed the utility AI:
  - Excited: cheer, high-five and dance +15.
  - Bored: fun actions +20.
  - Lonely: social actions +20.
  - Gutted: dance -20, and Console is accepted more often.
- **Emotions change bodies, not faces.** In the people builder only LOD 0 has a face that moves, and no NPC is drawn
  at LOD 0 (see "Who is at which LOD"), so every NPC's face is the still one painted on its LOD 1 or LOD 2 body. Mood
  reads from the body and the UI instead:
  - the body clips: cheer, groan, clap, the three dances and the people builder's laugh clip;
  - posture, which slumps a little when Low, and walk speed, ×0.9 when Low and ×1.05 when Excited;
  - the talk gestures while someone speaks, and `lookAt` head turns toward the speaker, the screen or the scorer;
  - the caption lines, the sparks and puffs over heads, and the mood face on the person's card.

  The builder's expressions (smile, laugh, neutral, listen) follow mood only on your avatar's LOD 0 at Ultra, and on
  NPCs once NPC LOD 0 comes back (owner question 2).

### Personality

Every person has five traits from 0 to 1, seeded:
- **outgoing:** social decays × (0.6 + 0.8·outgoing) (the needs table), and social actions score higher (`m_social`
  and the social affinity);
- **playful:** jokes land (Joke's base) and get told (Joke's affinity is playful);
- **competitive:** games score higher (the game affinity) and wins mean more: the "Won a game" moodlet is
  +12 × (0.6 + 0.8·competitive), from +7.2 to +16.8;
- **fan:** watching scores higher and reactions are bigger;
- **active:** dancing and games over sitting.

Plus:
- **A team:** one of the 16 fictional teams, or none.
  - Arrivals from 2 hours before the day's featured kick-off to its final whistle: half support one of the featured
    match's two teams, a quarter each (see "The featured match"). The other half split as below.
  - Otherwise, and on Tuesday, when there's no featured match: 30% Marigold League, 25% Canyon Gridiron, 45% none.
- **Favourites:** a drink, a food and a game.

The player's traits default to 0.5, and there's no trait picker. They act on the player as on anyone: the player's own
outgoing scales their social decay (× 1.0 at 0.5), and the trait multipliers below weight their mood. The utility AI
uses them only when autonomy is on (below). The `setTraits()` hook (S2a) sets them for tests. The player picks their
team on the TV guide card ("Pick a side"), or none.

**Trait multipliers m** (used by mood and by the utility AI's need terms):
- hunger, thirst and bladder: 1.0;
- fun: `0.8 + 0.4·playful`;
- social: `0.6 + 0.8·outgoing`;
- energy: `1.2 - 0.4·active`.

Bladder has no trait and weight 1.0 in the score. It isn't in mood.

### Smart objects

As The Sims does it: objects advertise what they offer, and people (the player through menus, NPCs through the utility
AI) pick from those adverts. The catalogue is data in `venues/sportsbar/objects.ts`; the types live in `engine/sim/`.

```ts
type Need = 'hunger' | 'thirst' | 'fun' | 'social' | 'energy' | 'bladder';
interface Slot { id: string; at: [number, number]; face: number; pose: 'sit' | 'stand' | 'lean' | 'play' | 'dance' | 'staff';
  height?: number; role: 'user' | 'watcher' | 'staff' }
interface Advert {
  action: string; label: string;               // 'order-drink', "Order a drink"
  deltas: Partial<Record<Need, number>>;       // expected total change over the action (rates × duration + one-offs);
                                               // for a continuous advert, rates × the 5 sim-minute scoring window
  minutes: [number, number] | 'continuous';    // duration range (sim); continuous: no end of its own (below)
  overlay?: boolean;                           // runs alongside the current action without ending it (below)
  wait?: [number, number];                     // seconds until the item is in hand, not counting the walk
  party?: [number, number];                    // people needed (pool: [2, 4])
  requires?: ('open' | 'staffed' | 'holding:drink' | 'holding:food' | 'notHolding:drink' | 'notHolding:food'
              | 'seated' | 'gameNight' | 'screenInView' | 'npcOnly')[];
  tags: ('drink' | 'food' | 'game' | 'watch' | 'social' | 'dance' | 'rest' | 'music' | 'comfort')[];
  slots: string[];                             // which of the object's slots it uses
}
interface SmartObjectType { type: string; colliders: Shape[]; slots: Slot[]; adverts: Advert[]; model: string }
```

| Object (count) | Slots | Adverts: deltas over the action |
| --- | --- | --- |
| Bar counter (1) | 9 stools, 4 standing gaps, the server pick-up, and 4 bartenders' posts on the lane path (staff only, off the walk grid) | Order a drink: thirst +42, social +3; wait 4–8 s, then sip for about 6 min. Order food: hunger +45, energy +5; wait 60–180 s (the kitchen). Both require `notHolding`. Both are overlays for someone already on a stool or in a gap. Lean and chat: social +12 over 5 min. Watch the bar screens: continuous, as Watch the game. |
| Booth (5) | 4 seats | Sit: continuous, energy +0.8 a minute (+4 in the window). Eat (needs food), Chat with the table, Watch (2 of 4 seats face the TV wall). Order (table service, below). |
| High-top (6) | 4 stools | Sit, Eat, Chat, Watch, Order (table service) |
| Window rail (2) | 4 stools each | Sit, Eat, People-watch: continuous, fun +0.8 a minute (+4 in the window) |
| Screens (12, as one family) | any slot with the screen in view | Watch the game: continuous, fun 2.5 a minute × match and fan factors; social +1 a minute with 2 or more watchers within 3 m |
| Standing floor (1) | 20 standing spots | Stand and watch: continuous, as Watch the game (the big screen). It costs standing energy (-0.4 a minute). There's no table service here. |
| Pool table (2) | 2 or 4 players, 4 watchers | Play pool: fun +40, social +15, energy -4, over 5–8 min, party [2, 4]. Watch pool: fun +8 over 4 min. |
| Dartboard (3) | 1–2 players, 2 watchers | Play darts: fun +30, social +10, over 3–5 min, party [1, 2] |
| Shuffleboard (1) | 2 or 4 players, 3 watchers | Play shuffleboard: fun +35, social +12, over 5–7 min, party [2, 4] |
| Jukebox (1) | 1 | Pick a song: fun +6, 20 s |
| Water station (1) | 1 | Get water: thirst +20, 15 s |
| Restroom doors (2) | 1 each, hidden | NPC only: bladder set to 100 over 1–2 min, out of sight |
| Dance spot (1, game nights) | 12 of the standing floor's spots | Dance: fun +35, social +10, energy -12, over 3–5 min. Requires `gameNight` (defined under "The featured match"). |
| Patio bench table (6), patio rail (1), heaters (2) | 4 / 6 / area | Sit, Eat, Chat, Watch (the two patio screens), Order (table service, at the tables). Watch the freeway: continuous, fun +1 and energy +0.8 a minute (+5 and +4 in the window). Heaters: +2 mood at night within 2.5 m. |
| Kitchen pass (1), host stand (1) | staff | Staff jobs only |

**Table service** is the Order advert at booths, high-tops and patio tables. It's an overlay and requires `seated` and
`notHolding`:
- **Order a drink:** thirst +42, social +3. The wait is the server's expected arrival (30 to 90 s, by staffing),
  plus 8 s to order and about 20 s to bring it from the bar.
- **Order food:** hunger +45, energy +5. The wait is the arrival, plus 8 s, plus the kitchen's 60 to 180 s.

The person keeps sitting, watching or chatting while the server comes.

**Continuous adverts** (Watch the game, Sit, People-watch, Watch the freeway, Stand and watch, standing in a group) have
no end of their own. They're scored over a fixed **5 sim-minute window**: their deltas are the rates × 5. While in
one, a person decides again every 20 sim seconds.

**Overlays** run alongside the current action without ending it, so hysteresis doesn't apply to them. These are the
two Order adverts while you're at the counter or seated at a table, and the automatic sips and bites. They're scored
apart from the other adverts at each decision. The best overlay scoring 25 or more is taken.

- **Seats keep Lot 57's `Seat` shape** (position, seat height, facing, where you stand to sit). An object's slots are
  seats or spots, so tap to go, Sit and the walk grid work exactly as at Lot 57.
- **Reservations.**
  - Choosing an action reserves its slots for the walk there plus 10 s, so two people never head for one stool.
  - If a reservation lapses, the person plans again.
  - A slot's capacity is never exceeded; that's a check.
- **Party actions** (pool, darts, shuffleboard) start with an invite. The initiator picks a partner by relationship and
  competitiveness, and the partner accepts or not through its own utility. With no partner in 30 s, darts become solo
  practice and the others are dropped.

### The action queue

Every person has a queue of up to 3 actions, The Sims way. The player adds to it from menus. NPCs add one at a time from
the utility AI.
- **Walking first.** An action walks there first: tap to go, the A* path, string-pulled.
- **Cancelling.** The player cancels by tapping its icon. Moving the stick cancels the current walk, as at Lot 57.
- **Interruptions.** Big moments on the screens add a short reaction in front of the current action, then the action
  resumes. Staff calls (last call, closing) clear the queue.

### Ordering and the menu (ours)

Ordering for yourself is free.
- **At the bar,** a bartender makes it in 4 to 8 seconds and hands it over.
- **At a booth, high-top or patio table,** a server arrives within 30 to 90 s, depending on staffing. They take the
  order in a sheet with big buttons and bring it, food from the kitchen pass in 1 to 3 minutes.
- **What you hold:** a cup or a basket, in the corner of the first-person view or in your avatar's hand in third person.
  Sips and bites play automatically every 40 to 70 s, or on a tap.

The menu sheet says it plainly: "You drove here, so your drinks are alcohol-free. On the house."

| Drinks (the player's menu) | | Food | |
| --- | --- | --- | --- |
| Added-Time lime soda | thirst | Wings: Katella hot, lemon-pepper or mango-habanero | hunger |
| Tamarindo agua fresca | thirst | Carne asada loaded fries | hunger |
| Cucumber-chile cooler | thirst | Street-corn nachos | hunger |
| Zero-proof lager (non-alcoholic) | thirst | Smash burger | hunger |
| Iced café de olla | thirst, energy +15 | Al pastor sliders | hunger |
| Root beer float | thirst, fun +3 | Veggie quesadilla | hunger |
| Water (also self-serve) | thirst | Pretzel bites with queso; churro bites | hunger, fun +2 |

Each item is data: id, name, kind, deltas, prep seconds, sips or bites, the held model, and a tag the lines can use.
- **NPCs** order from the same list plus "a pint": a plain glass, unlabelled, scene only, as at Lot 57.
- **There are no prices** in any currency.

### The games: pool, darts, shuffleboard

Each is a playable mini-game for the player and a simulated game for NPCs, using the same rules.

- **Pool.**
  - **Physics.** 2D table physics: balls r 0.028 m on a 1.98 m × 0.99 m bed, ball-ball restitution 0.95, cushions
    0.75, rolling deceleration 0.25 m/s², six pockets r 0.055. Fixed 240 Hz substeps, no spin.
  - **Rules.** Simplified 8-ball: solids or stripes, the 8 last. A scratch gives ball in hand anywhere. No called
    shots.
  - **Controls.** Drag back from the cue ball to aim and set power. A guide line shows the first contact. Release to
    shoot.
  - **The view.** The camera goes overhead of the table for your shot and returns after.
  - **NPC shot selection.** For each of their own balls b (the 8 once they're cleared) and each pocket k:
    1. The ghost ball G is `b - 2r·û`, where û is the unit vector from b to k.
    2. Both paths must be clear: no other ball's centre within 2r of the cue-to-G segment or of the b-to-k segment.
       Side pockets also need û within 50° of the cushion's normal.
    3. The cut angle θ is between (G - cue) and û. A shot with θ over 70° is skipped.
    4. The shot's score is `cos θ - 0.25·(d1 + d2) / 2.2`, where d1 is cue to G and d2 is b to k, in metres, and 2.2 m
       is the table's diagonal. The best shot is taken.
    5. Its speed: the object ball needs `v_b = √(2·0.25·(d2 + 0.1))`. At contact the cue ball needs
       `v_c = v_b / (0.975·cos θ)`. So the cue starts at `v_0 = 1.15·√(v_c² + 2·0.25·d1)`.
    6. If no shot passes, it plays safe: full ball on its nearest own ball at 1.2 m/s.

    Then the aim error: σ = 6° - 4.5°·competitive (1.5° to 6°), and the power ×N(1, 0.08).
  - **Games nobody is watching.** An NPC game runs the physics while it's on screen or within 15 m of the player.
    Otherwise it's resolved statistically:
    - Each turn takes 15 to 30 s and pots k balls, with k geometric with p = 0.25 + 0.35·competitive.
    - A shot on the 8 scratches with p 0.03.
    - When the player comes within 15 m or looks at the table, the balls left are laid out at seeded positions (no two
      within 2r, none in a pocket mouth), and the physics takes over.

    Darts and shuffleboard games off screen are resolved the same way, each throw's score drawn from the thrower's
    skill.
- **Darts.**
  - **Rules.** 301, straight out (no double needed), bust over.
  - **Throwing.** Flick up to throw. Your aim sways; holding steadies it for 1.2 s, then the sway grows. Low energy
    widens the sway a little.
  - **The board** is the standard generic 20-segment layout, drawn in code.
- **Shuffleboard.**
  - **Rules.** Four pucks a side, alternating. Zones 1, 2 and 3, and 4 for a puck hanging off the end. First to 15.
  - **Controls.** Swipe to slide.
  - **Physics.** Pucks r 0.026 m on a 6.7 m × 0.51 m bed. Sliding friction μ = 0.07, so they decelerate at
    0.69 m/s²: a release at 3.0 m/s travels 6.55 m (v² / 2μg). Puck-puck restitution 0.8; the side rails 0.6. Fixed 240 Hz
    substeps. A puck past the end drops into the gutter.
  - **NPCs** aim at their target zone, with speed error σ = 0.10 - 0.07·competitive m/s and line error
    σ = 1.5° - 1.0°·competitive.
- **Results.** A win gives the winner the "Won a game" moodlet and 5 tokens; the loser in a close game gets "Lost a
  close one". Playing together counts as an interaction for relationships (+6 for the winner, +4 for the loser, when
  both are in a good mood). Nothing is wagered.

### The games on the screens (fictional leagues)

Two fictional leagues of our own, with code-drawn crests and two colours per team:

| Marigold League (soccer-like) | Abbr. | Canyon Gridiron Circuit (gridiron-like) | Abbr. |
| --- | --- | --- | --- |
| Harborline FC | HBL | Interchange Flyovers | INT |
| Arroyo Kestrels | ARK | Basin Freight | BAF |
| Citrus Grove Sparrows | CGS | Sunset Signal | SSG |
| Palisade Lanterns | PAL | Ironwood Ratchets | IWR |
| Saltflat Terns | SFT | Copperline Haulers | CPH |
| Ridgeview Sundials | RVS | Breakwater Gantries | BWG |
| Bluffside Undertow | BLU | Dune Patrol | DNP |
| Mesa Quail | MSQ | Grove Pickers | GRP |

Four earlier names were dropped because each shared a word with a real team's name or nickname:
- Foxes (Leicester City; Atlas in Liga MX are los Zorros);
- Iron (Scunthorpe United, and a defunct US spring-football team);
- Cranes (Uganda's national team);
- Rivets (a US summer-collegiate baseball team).

**Checking the names.**
- **The test.** It checks every team, league and channel name against a blocklist in
  `tests/onfoot/sportsbar-blocklist.json`.
- **How it matches.** Each blocklist entry is a word or a phrase, matched as a whole word or phrase, with case and
  accents folded, anywhere in our names. So one shared nickname fails the test. Generic words (FC, City, United, Club,
  Athletic, Real, League) aren't entries. Our three-letter codes aren't matched, since three letters collide with
  everything.
- **What the blocklist has:**
  - **US and Canadian major leagues:** team names and nicknames from the NFL, MLB, NBA, NHL, MLS, WNBA and NWSL, plus
    the minor-league and college teams of Southern California.
  - **Liga MX:** clubs and nicknames, for example América and las Águilas, Chivas, Cruz Azul and la Máquina, Pumas,
    Tigres, Rayados, Diablos Rojos, Guerreros, la Fiera, Tuzos, Zorros, Xolos, Rayos, Gallos Blancos, Bravos.
  - **The major international soccer leagues and competitions:** Premier League, EFL Championship, La Liga, Serie A,
    Bundesliga, Ligue 1, Eredivisie, Primeira Liga, the Scottish Premiership, the Brasileirão and Argentina's top
    flight; the Champions League, Europa League, Copa Libertadores, Concacaf Champions Cup, Leagues Cup, World Cup,
    Gold Cup, Copa América and the Euros.
  - **Their clubs:** the top-flight clubs of those leagues, with their English, Spanish and Portuguese nicknames, for
    example Foxes, Gunners, Red Devils, Spurs, Toffees, Magpies, Hammers, Irons, Saints, Seagulls, Villans, Wolves,
    Cherries, Bees, Eagles, Clarets, Hornets, Canaries, Owls.
  - **National teams' nicknames,** for example El Tri, Seleção, Albiceleste, Les Bleus, Azzurri, La Roja, Oranje, Three
    Lions, Socceroos, Super Eagles, Black Stars, Indomitable Lions, Cranes, Samurai Blue.
  - **Other real leagues and tournaments,** broadcasters, and phrases such as "Monday Night".
- **Before release,** the names are searched again.

**Formats are ours.** Both leagues use a quick format:
- The Marigold League plays 2 × 10-minute halves with a running clock.
- The Gridiron Circuit plays 4 × 6-minute quarters.
- Matches run back to back in each league's windows, so a short visit sees real moments.

**The schedule** is fictional and seeded: `seed = hash(venue noiseSeed, ISO week, day, slot, channel)`. The ISO week is
the device's current week, the one `anaheimDate` uses for the sun; tests pin it with `setWeek(n)`. **Who plays (S2a's
repair):** each day's pairings in a league come from a seeded round-robin, `hash(venue noiseSeed, 'pairs', ISO week,
day, channel, salt)`: the circle method gives the eight teams 7 rounds of 4 matches (28 pairings, each pair once), in a
seeded order, each round's first match one that shares no team with the round before's last, so no pairing repeats
within a day (Saturday's Marigold window has 23 slots) and no team plays two slots in a row. When the day before has
its featured match in the same league (Friday and Saturday's Marigold, Sunday and Monday's gridiron), the salt goes up
until the two featured pairings differ. The slot's own seed above still draws the match.

| Channel | Shows |
| --- | --- |
| 1 · Marigold League | Wed and Fri 19:00 to 23:00; Sat 12:00 to 23:30; Sun 11:00 to 16:00. A kick-off every 30 minutes from the window's start: 10-minute halves, a 5-minute half-time, the final whistle 25 minutes after kick-off, then 5 minutes of the score card. The last kick-off is the one that ends inside the window (Wed and Fri 22:30, Sat 23:00, Sun 15:30). |
| 2 · Canyon Gridiron | Sun 10:00 to 20:00; Mon and Thu 17:30 to 22:00. A kick-off every 45 minutes from the window's start: 6-minute quarters, 2-minute breaks after the first and third, a 6-minute half-time, the final whistle 34 minutes after kick-off. The last kick-off ends inside the window (Sun 19:00, Mon and Thu 21:15). |
| 3 · Highlights | Replays of the newest simulated goals and scores, up to 12, from the day's completed fixtures. Until a day's first final whistle, and all of Tuesday, it shows the previous match day's instead, under its name ("Sunday's highlights · simulated"); its fixtures are regenerated from their seeds. |
| The big screen | The day's featured channel (below) all day: Marigold on Wednesday, Friday and Saturday, gridiron on Sunday, Monday and Thursday. Highlights on Tuesday, and whenever its channel has no fixture in play. |

**The featured match.** Every rule that says "featured" means exactly one fixture a day, from this table, and no
other: the other fixtures on the big screen, before and after it, aren't featured.

| Day | Featured fixture (slot, channel) | Kick-off | Final whistle | Crowd ×1.25 (`tv.featuredFactor`) | `gameNight` |
| --- | --- | --- | --- | --- | --- |
| Monday | the 19:00 gridiron, channel 2 | 19:00 | 19:34 | 18:30 to 19:34 | no |
| Tuesday | none (no matches; the darts league night) | | | none | no |
| Wednesday | the 20:00 Marigold, channel 1 | 20:00 | 20:25 | 19:30 to 20:25 | no |
| Thursday | the 19:00 gridiron, channel 2 | 19:00 | 19:34 | 18:30 to 19:34 | no |
| Friday | the 20:00 Marigold, channel 1 | 20:00 | 20:25 | 19:30 to 20:25 | 20:25 to close (02:00) |
| Saturday | the 20:00 Marigold, channel 1 | 20:00 | 20:25 | 19:30 to 20:25 | 20:25 to close (02:00) |
| Sunday | the 14:30 gridiron, channel 2 | 14:30 | 15:04 | 14:00 to 15:04 | no |

- **`gameNight`** is true on Friday and Saturday from the featured match's final whistle, never before 20:00, until
  close. Its 00:00 to 02:00 belongs to the business day that opened the evening, as in the crowd table, so Saturday
  01:00 is Friday's game night. `tv.featured(day)`, `tv.featuredFactor(day, hour)` and `gameNight(day, hour)` live in
  `engine/sim/tv.ts`.
- **What uses it, and nothing else:**
  - the crowd's ×1.25 (`tv.featuredFactor`, through `crowdShare`'s `extra` hook);
  - watching's ×1.6, while the featured match is in play on the screen being watched;
  - the utility AI's event term, +25·fan on watch adverts for screens showing it, while it's in play;
  - team support: half the arrivals from 2 hours before its kick-off to its final whistle back one of its two teams;
  - the host, at the door from the start of the ×1.25 window to its end, and through `gameNight`;
  - `gameNight`: the dance spot's advert, the floor lights at 60% and the louder jukebox, the chance to start dancing
    at the featured final whistle, and S2a's dance check and dance screenshot.

**The match model.** Each fixture's whole event list is generated from its seed when it's created. Opening the page in
the middle of a match fast-forwards to the right minute. The same clock always gives the same scores, so tests can
reproduce it.
- **Marigold.**
  - Per team per minute, a chance arrives at rate `0.35 × attack / defence`. Ratings run 0.8 to 1.2, seeded per
    season.
  - A chance is on target with p 0.45, and an on-target chance scores with p 0.32: about 2 goals a match.
  - Chances on target that don't score are "big chances" (an "ooh"): about 4 a match.
- **Gridiron.** Possessions alternate, 1.5 to 3 minutes each.
  - Outcomes: touchdown 0.24, field goal 0.16, punt 0.45, turnover 0.15.
  - A big play inside a drive has p 0.35.
  - That's about 10 to 11 possessions, 2.5 touchdowns and 1.7 field goals a game.
- **Events.** Each is `{ channel, kind: 'goal' | 'bigChance' | 'td' | 'fg' | 'bigPlay' | 'final', team, intensity 0..1,
  t }`. The crowd reacts to these.

**The broadcast picture.** Drawn in canvas, one canvas per channel shared by every screen on it.
- **Marigold:** a tilted pitch with 22 dots that hold a shape and drift with the ball, and the ball's run to goal on a
  chance.
- **Gridiron:** a field with yard lines, the snap and the players' runs.
- **Banners.** "GOAL" and "TOUCHDOWN" banners in the scoring team's colours.
- **The score bug** reads like "HBL 1–0 ARK · 14'". A "SIMULATED" tag sits in the corner of every frame on every
  screen.
- **Resolution and redraw rate** by preset: Low 512 × 288 at 8 Hz, HD 1024 × 576 at 15 Hz, Ultra 1024 × 576 at
  30 Hz.
- **The TV guide card** reads "Fictional leagues · simulated matches · not live".

### How the crowd reacts

For each event, every person who can see a screen on that channel reacts, after a staggered 0.2 to 0.7 s delay.
- **Who can see.** Each seat and spot has a precomputed list of visible screens (within 25 m and 60° of facing).
  Standing people use their zone's list.

| Who | Reaction (probability × animation) |
| --- | --- |
| Supports the scoring team | p = 0.3 + 0.7·fan. Cheer: arms up for 0.8 to 2.5 s, and a jump if active > 0.6. Then a high-five with a nearby supporter (40%) or a toast (20%). "Goal for my team" moodlet. |
| Supports the other team | Same p. Groan: hands to the head for 1 to 2 s, then sit back. "Goal against" moodlet. |
| Neutral | p 0.25: clap, or an "ooh" for a big chance |
| Final whistle | Winners: "My team won", and, at the featured match's final whistle on Friday or Saturday (where `gameNight` begins), a chance to start dancing: a winner who can see a screen, with active over 0.4 and fun under 70, puts Dance at the front of their queue with p = 0.5 × active (0.2 to 0.5). Losers: "My team lost". |

The room's sound swells with the number reacting (see "Audio"). For the player, a big **Cheer** button appears for 8 s
after any moment. Cheering with others nearby counts as a Cheer interaction with each of them, up to 4.

### Dancing on game nights

**When.** While `gameNight` holds: Friday and Saturday from the featured match's final whistle (20:25 by the schedule,
never before 20:00) until close (see "The featured match").
- The lights over the floor drop to 60%. The jukebox plays the game's own KFWY tracks louder through the room filter.
- The dance spot opens: its advert turns on.

**Who.** The Dance advert has no trait gate: while `gameNight` holds anyone may take it, and its affinity ((active +
playful) / 2) and fun's urgency make active, bored people the likeliest. "Active over 0.4 and fun under 70" gates only
the one direct chance at the featured final whistle (p = 0.5 × active, under "How the crowd reacts"); it isn't a
`requires` on the advert. The player taps Dance from anywhere and walks there.

**How.** Three procedural dance loops (sway, two-step, arm pump) on the people builder's rig, each person with their own
tempo phase. The spot holds 12 at a time.

### Interacting with people

Tap a person and a radial menu opens with up to six options that fit the moment. A seventh, "More…", opens a list.
NPCs use the same interactions on each other through the utility AI.

**Whether they accept:**

```
p = clamp(0.05, 0.97, base + 0.004·rapport + 0.002·friendship + 0.15·(target.outgoing - 0.5)
                      + (target.mood - 50) / 250 + memoryTerm + context)
```

`memoryTerm` is +0.05 for each of the last 3 memories of the same kind that went well, and -0.08 for each that didn't.

`context` is the sum of these, clamped to -0.25 to +0.25:
- **+0.10** when both support the team that scored in the last 60 s (for Talk, Joke, Cheer together, High-five and
  Toast).
- **-0.10** when the target's team conceded in the last 5 minutes (for Joke and Challenge).
- **-0.20** when the target is mid-turn in a game: lining up a shot, a throw or a slide.
- **-0.10** when the target is talking in a group the actor isn't in (for anything but Join).

| Interaction | Offered when | base | If accepted (rapport Δ; both people) | If not |
| --- | --- | --- | --- | --- |
| Talk | always, unless the target's group already has 6 | 0.75 | +6; social +12; "Great chat" after 3 good exchanges | -3; social +2 |
| Joke | always | 0.55 + 0.3·target playful | +9; fun +6, social +8; "Shared a laugh" | -6; "Joke fell flat" |
| Cheer together | within 8 s of a moment, same team or neutral | 0.85 | +5; fun +5 | they just don't join |
| High-five | within 60 s of a score for a team you share, after a game together, or friendship ≥ 45 after a landed joke | 0.9 | +8; "High-five" | -2 (left hanging) |
| Toast | both holding drinks, and a moment or friendship ≥ 20 | 0.85 | +7; social +8; "Toast" | none |
| Buy a round | at their table or group (2 to 6 people), tokens ≥ cost | 0.97 | +15 with each; they get "Got a round", you get "Bought a round" | none |
| Introduce… (pick a second person) | you've met both A and B, and they haven't met | 0.8 | A and B start at rapport 10 + 0.3·min(your friendships); +5 with you; "introduced by you" memory for both | -2 |
| Challenge (pool, darts or shuffleboard) | a table or board is free | 0.5 + 0.4·target competitive | starts a game together | -1 |
| Ask about their team | target has a team | 0.9 | +4; their team shows on their card | none |
| Console | their team lost in the last 20 min | 0.8 | +8; halves "My team lost" | -2 |
| Say goodbye | in a conversation | 1 | +2; ends politely | none |

**Rules for rounds.**
- A round costs 4 tokens a person, delivered by staff in 1 to 2 minutes.
- Each person gets their favourite. The player's own is alcohol-free.
- A group can be bought a round once every 10 sim minutes.
- NPCs buy rounds too: outgoing above 0.6 and a group of 3 or more, at most once a visit.

**How each interaction plays.** As a short beat:
1. Walk up (tap to go) and face each other.
2. A 2 to 4 s animation.
3. A caption line from the line sets, tagged by interaction, outcome and context.
4. Feedback: a small lime "+" spark rising over the head, or a coral "–" puff. They're drawn in the HUD layer at the
   head's screen position, not in the 3D scene, so they cost no draw calls.

**Talk in detail.** It is Lot 57's exchange:
- A line, then two reply chips, warm or quip.
- Warm adds 2.
- Quip adds 4 if the target is playful above 0.5, and takes 2 otherwise.
- After two or three exchanges they wrap up.

**Joining groups.** Join and Leave work exactly as at Lot 57: the circle opens a gap and turns to you.

**Talk, Join and groups** (the player and NPCs alike). Groups are Lot 57's talking groups, 2 to 6 people.
- **An accepted Talk, or a Join,** puts both people in one group:
  - if the target is in a group of fewer than 6, the actor joins it, and the circle (or the table) makes room;
  - if the target is alone, a new group of 2 forms where the target is: a standing circle, or their table if they're
    seated and the actor can sit at it;
  - toward a member of a group of 6, Talk and Join aren't offered.
- **Every other interaction** (Joke, Toast, High-five and the rest) is a beat between two people, inside a group or
  across a table. It doesn't make a group.
- **Leaving.** Say goodbye, the wrap-up after two or three exchanges, or a decision for an action somewhere else takes
  a person out. A group left with one person ends.

### Relationships and memory

Two numbers per pair, as The Sims 2 kept daily and lifetime relationships:

```ts
interface Rel {
  a: PersonId; b: PersonId;
  rapport: number;      // -100..100, this visit
  friendship: number;   // -100..100, lasting (regulars and the player only)
  met: number; last: number;               // sim time first met, last interaction
  mem: Memory[];        // ring of the last 8
  highlights: Memory[]; // up to 3: the first meeting and the biggest moments
}
interface Memory { t: number; kind: string; good: boolean; delta: number; ctx?: string }   // ctx: team id, game, item
```

**How they change:**
- **An outcome Δ** updates both numbers:
  - `rapport += Δ·(1 - |rapport|/150)`;
  - `friendship += k·Δ·(1 - |friendship|/150)`, with k 0.35 when Δ > 0 and 0.15 when it's negative.
- **Rapport fades** toward 0 by 1.5 a sim minute once they've gone 5 sim minutes without interacting.
- **Friendship fades** toward 0 by 0.5 per device day apart. It never drops below 20 once it has reached 45: old
  friends stay friendly.

**Levels** come from friendship and appear on the person's card:

| Friendship | Level |
| --- | --- |
| never met | Stranger |
| 0 to 19 | Acquaintance |
| 20 to 44 | Friendly |
| 45 to 74 | Friend |
| 75 and up | Good friend |
| -1 to -29 | Awkward |
| -30 and below | Cold |

During a visit, rapport of 30 and up adds a "Getting along" chip.

**What memory changes:**
1. **The lines people say.** Lines tagged `remembers:<kind>` can be picked, such as "You're the one who bought the round
   when Undertow scored. Respect."
2. **Acceptance:** the `memoryTerm` above.
3. **NPC choices:** +10 toward someone they share a highlight with.

**Storage.** Pairs are sparse: at most 64 tracked per person, the weakest and oldest dropped first.

### NPC autonomy (utility AI)

Each NPC decides when its action ends, and while in a continuous action (watching, sitting, standing in a group)
every 20 sim seconds. A decision scores the adverts the candidate rule lets in (under "People advertise like objects" and "The budget"),
from objects and from the people present:

```
score(A) = Σ_k  m_k · Δ_k(A) · urgency(n_k)          // the needs, k = hunger, thirst, fun, social, energy, bladder
         + 20 · affinity(A)                            // 0..1
         + emotion(A) + event(A) + memory(A)
         + urgent(A)                                   // +30 for each urgent need A raises by 10 or more
         - 0.6 · walk(A) - 15 · occupancy(A) - 0.05 · wait(A)
         - 25 · (A leaves a conversation mid-turn)
urgency(n) = 0.2 + 1.8 · ((100 - n) / 100)²          // full 0.2; half 0.65; 29: 1.11; empty 2.0
```

**Every term:**
- **m_k** are the trait multipliers under "Personality". Bladder's is 1.0.
- **Δ_k(A)** is the advert's delta for need k, clipped to the room left (at most 100 - n_k). A continuous advert's delta
  is its rate × the 5 sim-minute window.
- **affinity(A)** runs from 0 to 1. Each tag maps to a trait:
  - game → competitive; watch → fan; social → outgoing; music → playful; Joke → playful (it replaces social's
    outgoing for Joke);
  - dance → (active + playful) / 2; rest → 1 - active;
  - drink, food and comfort → 0.

  An advert with several tags takes its strongest (the max). Add 0.25 if the advert is the person's favourite game,
  drink or food. Cap the total at 1.
- **emotion(A)** is the emotion bonuses above: Excited +15 on cheer, high-five and dance; Bored +20 on fun-tagged
  adverts; Lonely +20 on social; Gutted -20 on dance.
- **event(A)**: while the featured match is in play (kick-off to final whistle, from "The featured match"), +25·fan on
  watch adverts for screens showing it; no other fixture earns it. For 60 s after a goal or a touchdown, +30 on cheer,
  high-five and toast.
- **memory(A)** is +10 on a social advert toward someone they share a highlight with.
- **urgent(A).** A need under 30 is urgent. The rule is under "Urgent needs".
- **walk(A)** is the path length in metres to the advert's slot: the A* length, or the straight line × 1.3 before a
  path exists. It's 0 for overlays and for the slot the person is already in.
- **occupancy(A)** runs from 0 to 1:
  - For objects with several user slots (the bar counter's 13 stools and gaps, a pool table's 4 players and 4
    watchers, a dartboard, the shuffleboard, the standing floor), it's the share of those slots that others have
    reserved or are using.
  - For a person's social advert, it's (group size - 4) / 2, clamped to 0..1: a crowded circle.
  - Single-slot objects aren't counted, because a taken slot isn't offered at all.
- **wait(A)** is the advert's `wait` in seconds (the mean of its range): a bar drink 6, bar food 120, table service
  88 for a drink (60 + 8 + 20) and 188 for food (60 + 8 + 120).

**How the choice is made.**
- **Sampling.** Take the top three scores and pick one with probability ∝ `exp((s - best) / 8)`. The best usually wins,
  but people aren't robots.
- **Overlays** are scored apart from the rest. The best one scoring 25 or more is taken, without ending the current
  action.
- **Hysteresis.** A continuous action is dropped only if the new best beats its current score by 25% plus 10.
- **Urgent needs.** When any need is under 30:
  1. adverts that raise that need by 10 or more get +30 (`urgent`);
  2. hysteresis is off for them;
  3. the current continuous action, and every other advert that shares a tag with it, is scored without its affinity,
     emotion and event terms. Watching the match, but thirsty: no other screen outbids the drink either.

  The arithmetic, at thirst 29 (urgency 1.11), Saturday 20:10, with the featured match in play:
  - **The hard case.** A fan (fan 1.0, other traits 0.5) is standing on the standing floor, with fun 40, social 60 and
    energy 70.
    - Watching scores 70.5: fun 28 × 0.85 = 23.7, social 2.4, energy -0.7, affinity 20, event 25.
    - Without the urgent rule, a drink at the bar 12 m away, with 10 of the counter's 13 stools and gaps taken, scores
      28.9: thirst 46.5, social 1.5, walk -7.2, occupancy -11.5 (15 × 10/13), wait -0.3. Hysteresis would ask for 98.
    - With the rule, the drink scores 58.9 and water 8 m away 47.3 (22.1 + 30 - 4.8). Watching is re-scored at 25.5, and
      watching the bar's screens from a free stool 12 m away at 6.7 (25.5 - 7.2 - 11.5, unrounded).
    - So a drink-tagged action is picked with p = (1 + 0.235) / (1 + 0.235 + 0.015) = 0.988 at each decision.
  - **The typical case.** The same thirst, fan 0.5, seated at a high-top. Table service is an overlay and scores 73.6
    (46.5 + 1.5 + 30 - 4.4). That's over 25, so the person orders without leaving the match.
  - **Without urgency,** a seated person orders by table service at about thirst 45 (the overlay scores 28) and not at
    50 (24). So most seated people never reach the red.

  S3a's check ("70% within two decisions") has that margin. People in a timed action (a pool game, a dance) decide when
  it ends, which is still their next decision.
- **People advertise like objects.** Each candidate person (below) offers the interactions in the table under
  "Interacting with people" whose "Offered when" holds, and each is scored with the same formula as an object's advert.
  - **The deltas.** An interaction I toward target T advertises its expected change to each need:

    ```
    Δ_k(I, T) = p · Δ_k(I accepted) + (1 - p) · Δ_k(I not accepted)
    ```

    p is the acceptance formula above, worked out for this actor and this target (rapport, friendship, the target's
    outgoing and mood, memory and context). The two Δs are the need changes in the table's "If accepted" and "If not"
    columns. Rapport changes and moodlets aren't needs, so they don't enter. For example, Talk at p 0.8 advertises
    social 0.8 × 12 + 0.2 × 2 = 10. Joke at p 0.7 advertises fun 4.2 and social 5.6.
  - **The other terms** are an object's: affinity by tag (social → outgoing, Joke → playful, Challenge → competitive,
    Cheer together → fan); emotion; event; memory (+10 toward a shared highlight); walk, the path to the target or to
    the gap their group would open; occupancy, the group term above.
  - **Not scored this way:** an NPC's Buy a round follows its own rule ("Rules for rounds"), and staff aren't offered
    interactions by NPCs.
  - So friends score higher (friendship raises p), lonely people seek company (Lonely +20, and social's urgency), and
    playful people tell jokes (Joke's affinity).
- **The candidate rule.** One decision considers at most 8 people:
  - first everyone present with friendship 20 or more toward the decider, most friendly first;
  - then everyone within 8 m, or in the same zone (a zone in the "Inside" table, the patio or the front walk), nearest
    first.

  Staff and fillers aren't candidates. Each candidate offers at most 6 interactions: those whose "Offered when" holds,
  the 6 with the largest `Σ m_k·Δ_k(I, T)` if more hold.
- **The budget.** At most 6 decisions a frame, staggered. Each scores at most 89 adverts:
  - **objects: at most 41.** For each object type, only the instance with the nearest free slot is scored, once per
    advert. The catalogue has 41 adverts across its types: bar counter 4, booth 6, high-top 6, window rail 3, screens 1,
    standing floor 1, pool table 2, dartboard 1, shuffleboard 1, jukebox 1, water station 1, restroom 1, dance spot 1,
    patio table 7, patio rail 5. Overlays (table service, the counter's Order) count only for the object the person is
    already at.
  - **people: at most 48,** 8 candidates × 6.

  The target is under 0.4 ms for 6 decisions on desktop; it's unmeasured until S3a, which logs it.
- **The log.** `__onfoot.decisions(n)` returns the last n decisions: the NPC, the needs, and the top three with scores.
- **The watchdog.** No NPC may sit in one action, or fail to move toward its target, for over 60 sim seconds without a
  reason the log names. A stuck person is moved to the nearest free cell and plans again.

### Conversations and lines

Lot 57's group state machine carries over unchanged: formation, one speaker at a time, listeners turning, nods,
laughter as a group event, idles and mingling. The bar adds the interaction beats above, inside groups.

**Group sizes and places.** Groups are 2 to 6 people. They form at booths, high-tops, the bar and the patio, and in
standing circles by the screens and the games.

**The lines.** Short and original, written by us.
- About 120 lines in S3b (a starter set of 30 in S3a), growing to about 250, tagged by:
  - interaction and outcome;
  - topic: the match on screen, teams, pool, darts, food, cars and driving, the freeway, the weather, the week;
  - time of day and the game's simulated weather;
  - the player's state, and memory.
- They never mention real businesses, people, teams, leagues, events or live data.

A few:
- "Ref added three minutes. Three! Where'd he find three?"
- "Undertow can't hold a lead to save their lives. Watch."
- "Table two's free and I need someone to beat."
- "Wings are actually hot tonight. Get the lemon-pepper if you value your life."
- "You come off the 5? Katella's a parking lot this time of night."
- "Three darts, three different zip codes. Story of my life."
- "Shuffleboard's all touch. Don't muscle it."
- Joke: "My darts game is like my parking. Technically on the board."

**Speech is never voiced.** Captions carry the words, and the murmur is synthesised, as at Lot 57.

### Regulars, walk-ins and staff

- **Regulars.** A pool of 48 seeded regulars persists on the device.
  - Each has a look (people builder seed), a first name (from a list of 200 common first names; no surnames), traits, a
    team, favourites, and the days and hours they come.
  - Friend groups of 2 to 5 arrive together.
  - The player's friendships with regulars carry over between visits, so the bar remembers you.
- **Walk-ins** fill the rest of the crowd and are forgotten when they leave.
- **Arrivals.** Parties of 1 to 6 walk in from the courtyard lot, or are dropped at the front aisle. Each arrival plans
  its first action (order, find seats, join friends); after that the utility AI takes over. Stays are log-normal, with
  a median of 80 minutes.
- **Staff,** in the house uniform, run on a job queue rather than needs. Their numbers depend on the crowd share s:

  | Staff | Count | What they do |
  | --- | --- | --- |
  | Bartenders | 2 when s < 0.35, 3 under 0.7, else 4 | Work the lane path behind the counter (see "The bartenders' lane path"), each with a section of the counter, and serve it first come first served: make 4–8 s, hand over. Idles: wipe and polish. |
  | Servers | 1 when s < 0.3, 2 under 0.65, else 3 | Visit tables seated more than 4 min without an order: take the order (8 s), send the ticket, pick up at the pass or the bar, deliver, bus empties. |
  | Host | at the door when s ≥ 0.6, from the start of the featured match's ×1.25 window to its end, and through `gameNight` (all three under "The featured match") | Greets at the door. |
  | Barback | when s ≥ 0.5 | Collects empties. |
  | Cooks (2) | unseen | Hands and plates at the pass. |

  - **Budgets, not the crowd.** Staff count toward the render budgets, not the crowd.
  - **Up to 9 are seen** at HD and Ultra.
  - **On Low, at most 5 are drawn:** 2 bartenders, 2 servers and the host. There's no barback; the westmost bartender
    leaves the lane by the staff flap, steps onto the walk grid at H and collects the empties, while the other covers
    the whole counter. Service keeps its timings, so the counter's queue just runs longer.

### The simulated crowd

Target crowd = capacity (130) × the curve below × events × weather × seeded noise (±10% as L15 measures it, from the venue's seed, the
weekday and the hour, as Lot 57's clock computes it). Capped at 1.0. Parties arrive at random (Poisson), stay, and leave, so the room converges on the target.

| Hours | Mon–Thu | Fri | Sat | Sun |
| --- | --- | --- | --- | --- |
| 09–11 | closed | closed | 20% | 25% |
| 11–14 | 25% | 30% | 35% | 45% |
| 14–17 | 15% | 25% | 50% | 60% |
| 17–20 | 45% | 70% | 80% | 65% |
| 20–23 | 40% | 90% | 95% | 35% |
| 23–24 | 20% | 75% | 80% | 15% |
| 24–26 (00–02 the next morning) | closed | 45% | 50% | closed |

**The last row belongs to the evening before.** The 24–26 band is 00:00 to 02:00 of the next calendar day, counted in
the column of the business day that opened that evening:
- Friday's 45% is Saturday 00:00 to 02:00.
- Saturday's 50% is Sunday 00:00 to 02:00.
- Sunday and Monday to Thursday close at 24:00, so their columns read "closed".

The `Schedule` writes it that way: Friday and Saturday's hours are `[11, 26]` and `[9, 26]`.

- **Fictional events:**
  - **The featured match** on the big screen: ×1.25, from 30 minutes before its kick-off to its final whistle, one
    window a day at the times in "The featured match" (none on Tuesday). Its times come from the TV schedule, so the bar
    supplies it through `crowdShare`'s `extra` hook (`tv.featuredFactor`), not as a fixed event.
  - **Tuesday house darts league,** 19:00 to 22:00: ×1.15.
  - **Wednesday pool tournament,** 19:00 to 22:00: ×1.10.

  None of these is tied to a real game, team or calendar.
- **Weather (the game's simulated weather):** in rain the patio closes and its people move inside (×0.95 overall); fog
  ×0.95.
- **How many you see is the target.** The guests in the room always add up to the target, so a Packed night looks
  packed on a phone too. They come in two tiers:
  - **Live people:** simulated and animated, up to the preset's cap, staff included. The cap is 36 at Low (at most 5
    staff), 70 at HD and 100 at Ultra. All of them are simulated wherever the camera is; how they're drawn depends on
    where the camera is (see "Inside, outside and overhead"): from outside the unit, 12, 24 or 40 are meshes (the
    casting people first, then the nearest the camera) and the rest are cards. A change of graphics moves the live count
    to the new cap on its frame (see "People are slow to build").
  - **Fillers** make up the rest (next).
- **On screen:** the chip, always visible, reads "Simulated crowd · Lively" (Quiet, Easy, Lively, Packed). Tapping it
  says: "Stoppage Time is a fictional sports bar. The crowd, the matches on the screens and the people here are
  simulated from the time of day and the day of the week. Nothing here is live, and nobody here is a real person or
  another player." No head count is ever shown.

### Fillers

Fillers are guests with no simulation. Lot 57's plan uses 40 impostors on Low for the same job.
- **What they are.** Each one sits in a free seat or stands at a free standing spot, posed seated or standing and facing
  the slot's way.
  - They have no needs, no AI, no identity and no interactions.
  - They're never regulars and never anyone the player has met.
- **How they're drawn.** One `InstancedMesh` of camera-facing quads (2 triangles each), with blob shadows in the shared
  instanced blob mesh.
  - **The atlas.** Its cells come from **the atlas eight**, the one name for the 8 bodies it's drawn from: the 8 live
    people nearest the camera (at load, nearest the spawn) when it's rendered, each at LOD 2, in 3 poses (seated,
    standing, cheering), from 8 directions (192 cells).
  - **Atlas size.** At Low it's a 1024 × 1024 render target with 48 × 96 px cells. At HD and Ultra it's 2048 × 2048
    with 96 × 192 px cells.
  - **Per instance:** the position, the facing, the look and the pose. The shader picks the direction cell from the
    camera's bearing.
  - **The cost** is 1 draw call for all of them, 2 triangles each, plus their blobs.
  - **Building it.** The atlas is rendered before the first frame, behind the loading screen, from the atlas eight's
    LOD 2 bodies, built then (see "People are slow to build"), in the preset's own look. At Low those bodies are toon-styled first (`retro.restyle()` on them, under the same lights), so the cards
    match the toon people; the cards' own material is a shader material, which the Stylizer leaves as it is, and
    `RetroPass` then grades cards and people alike. At HD and Ultra the bodies keep their standard materials. A change of
    people quality (Low to or from HD or Ultra) renders the atlas again behind the switch sheet, from a new atlas eight
    (chosen once the live count is at the new cap) rebuilt at the new quality, in the new mode's look, at the new size
    (see "People are slow to build"). Between HD and Ultra the people quality doesn't change, and the atlas is kept.
- **Held guests.** A change of graphics to a lower cap holds the live people over it (the rule is under "People are
  slow to build"). A held guest is drawn and placed exactly like a filler, a card in this mesh with no simulation, but
  keeps their identity, frozen needs, relationships and memories, so a regular, or someone you've met, stays that
  person. Held guests count as guests: live, held and fillers together make the target. When you come near a held
  guest's table or spot, or tap them, they come back as themselves through the hand-over below, not as a new walk-in,
  and a switch to a higher cap brings held guests back before any filler. The crowd model sends them home off screen,
  as it removes fillers when the target falls.
- **Cards for live people.** From outside the unit, live people past the preset's mesh count (see "Inside, outside and
  overhead"), and anyone whose body isn't built yet, in any state, are drawn as cards in this same mesh, each with the atlas look nearest its colours, posed by what it's
  doing. They keep their simulation. Through the glazing at a distance, a card reads as a person.
- **Where they go.** Fillers take free slots at least 6 m from the player at Low and 9 m at HD and Ultra (the
  budget's `fillerMinM`). In the overhead view, that distance is measured from the camera's target.
  - A table is all live or all fillers, never mixed.
  - No fillers go on the patio when it's closed for rain.
  - How many: `fillers = min(target guests - live guests - held guests, free eligible slots)`.
- **When you come near.** When the player comes within that distance of a filler's table or spot, or taps a filler,
  that table or spot is handed to live guests. A booth, high-top or patio table moves as one unit of 4; a stool or a
  standing spot moves on its own.
  - **The new guests** are walk-ins, made in the same frame from a pool of 6 pre-built spare bodies (LOD 2).
  - **If that would pass the live cap,** the farthest table of live walk-ins is demoted to fillers first, and their
    bodies join the pool. That table must be seated and idle, with no regulars and nobody the player has met. (This is
    the in-play rule for one table at a time. A change of graphics can shed up to 64 people at once, so it holds them
    by its own, wider rule.)
  - **The swap** happens on a frame when the slot is off screen, or at the distance if it's still on screen.
  - A tapped filler's menu opens once the swap is done.
- **Reactions.** On a goal or a touchdown, each filler who can see a screen on that channel switches to the cheering
  cell for 1.5 s, with p 0.4, after a staggered 0.2 to 0.7 s.
- **The chip** reads the target's level, and the room shows it.

### Tokens and saving

**Tokens are house tokens.**
- **Earned:**
  - 50 on your first visit;
  - 5 per game won;
  - 2 for a first good conversation with someone new;
  - 1 per 5 minutes in the bar (at most 12 a visit);
  - 5 for each of tonight's three (below).
- **Tonight's three.** Each visit draws three goals, seeded by the date and the visit, from a list of about 12, so
  needs aren't the only reason to do things. For example:
  - win a game of darts;
  - toast a goal with someone;
  - introduce two people;
  - buy a round;
  - make a regular laugh;
  - cheer a goal with three people;
  - watch a match to the final whistle;
  - land a 3 at shuffleboard;
  - pot two balls in one pool turn;
  - order your favourite.

  They show once on the way in and on a small card in the pause menu. They're optional, with no timer and nothing to
  fail.
- **Spent** only on rounds.
- **Never bought, never exchanged.** No purchase path and no exchange for the game's Credits; the owner decides that
  when the bar joins the game (open decision).
- **Never staked** on anything.
- **The label** says: "House tokens are part of the game. They can't be bought and have no cash value."

**Saving.**
- **What.** Tokens, the regulars' pool seed, friendships, memories and highlights, the player's team, and settings.
- **Where.** `localStorage` under `oc.onfoot.sportsbar.v1`. Every read and write is wrapped, and the page works without
  storage.
- **The label** says "Saved on this device only".
- **In the game later,** this moves into the profile through a migration, done by whoever owns `profile.ts`.

## Controls and UI

Everything Lot 57 teaches carries over: drag left to walk, drag right to look, tap to go, the one action button. The
bar adds the life-sim layer without adding a controls screen. **Tap to go inside (ours, S1's repair):** a tap whose
point or ray lies inside the unit but not on free floor (the back bar, the counter, a screen over the bar, the lane)
goes to the nearest free spot that is also inside, within 4 m of what you tapped (on your side of it if there's one
there); if there's none, Lot 57's "Can't get there from here" toast. (4 m, not the review's 3 m: the points tapped on the
back bar and the screens over it lie 3.09 to 3.25 m from the nearest free spot on the customer side, and 3 m refused three of the
review's own seven test taps, measured.) Lot 57's path alone snaps to the nearest free cell of any kind, which from the
back bar is the courtyard beyond the north wall. The first visit shows one 6-second hint ("Tap people and
things to see what you can do"), after Lot 57's.

**Phone, landscape (844 × 390):**
- **Top left:** Car (in the game) or Exit (on the page). Below it, the action queue: up to 3 icons, 40 px; tap one to
  cancel it.
- **Top centre:** the needs strip.
  - Five 28 px rings with icons. Tap to open the panel: five labelled bars with the word, the number and the active
    moodlets.
  - The mood face and emotion sit beside it.
- **Top right:**
  - The view switch: first person, third person, overhead.
  - Pause.
  - The TV chip, which reads "On now: HBL 1–0 ARK · simulated" and opens the guide.
- **Bottom left:** the floating stick, as at Lot 57. It's hidden in overhead view.
- **Bottom right:** the 76 px action button and, when it fits, the second action. The big Cheer button takes this place
  for 8 s after a moment.
- **The radial menu:** up to 6 pills of 56 px on a 92 px circle round the tapped person or object, clamped on screen.
  Each label is a verb ("Play pool", "Toast", "Buy a round · 12 tokens").
- **A person's card** opens with a long press or the "i" in their menu. It shows:
  - first name, relationship level and bar, team if known, mood face;
  - their last memory with you, such as "You toasted Undertow's late winner together".
- **People here,** from the pause menu: everyone present you've met, sorted by friendship.
- **The always-visible chips:** "Simulated crowd · …" and the clock. The map credit sits in the corner of the pause menu
  and on the page's first screen.

**Phone, portrait (390 × 844):** the same pieces stacked.
- The needs strip goes under the top row and the TV chip moves into it.
- The radial menu shrinks to 48 px pills on an 80 px circle.

**Desktop:**
- WASD or the arrows to walk, Shift to jog outdoors, drag or pointer-lock to look.
- Click to go or open a menu. Keys 1 to 6 pick menu items.
- E for the action, Q for the second action.
- V cycles the views; O goes straight to overhead.
- Tab opens the needs panel, G the TV guide, C the car, Esc pauses.
- In overhead view: the wheel zooms, right-drag rotates, and Q and E rotate 45°.

**Gamepad:**
- Left stick to walk, right stick to look.
- A for the action, X for the second action. Y cycles the view, and B leaves or stands.
- LB opens the radial menu on the nearest person or object; the right stick picks the item.
- Back is the car.

**Autonomy for the player.** A setting, off by default: "Let my driver act on their own when idle". When it's on, after
25 s idle your avatar runs the utility AI with your traits: sits when tired, watches the featured match, joins friends.
Any input takes back control.

**Accessibility:**
- **Contrast.** All UI text is at least 4.5:1 on its backing.
- **Needs** are never colour-only.
- **Text** has three sizes.
- **Everything is captioned,** since there's no voice.
- **Reduced motion** turns off head bob, camera moves and the GOAL and TOUCHDOWN banner animations. The banners still
  appear, without motion.
- **One thumb.** The whole place is playable with one thumb through tap to go and the radial menu.

## Camera

- **First person** is the default, exactly as at Lot 57: eye height from your driver, a 1.5 cm head bob (off with
  reduced motion), the seated eye from the seat's height, and Lot 57's pitch limits (L13 as measured: 55° down and 45°
  up). It's wider in portrait.
- **Third person** is Lot 57's `Player.camera()`, unchanged: as measured (L13) 2.4 m behind, 0.45 m right and 1.75 m
  up, pulled in by tall colliders, with the avatar hidden within 0.7 m. Indoors, `BarPlayer.camera()` then keeps it under the 3.6 m ceiling:
  it pulls the camera toward the head, along the same line, until it's at most 3.3 m up. The look target doesn't
  change.
- **Overhead (the build view).** The classic life-sim camera, in the bar's own `engine/overhead.ts`. Lot 57's camera
  code isn't edited.
  - **Angles.** It looks down at 55° (adjustable 35° to 75°) from 8 to 35 m away.
  - **Moving it.** It rotates freely, or in 45° steps with Q and E or a two-finger twist. It pans with a one-finger
    drag, and pinch zooms. It's clamped to the bar, the patio and the lot.
  - **Walls.** Ceiling and roof are hidden. Walls cut away: any wall whose outward face is toward the camera drops to
    0.9 m, with a capped top edge. The far walls stay full height so the room still reads.
  - **What's on screen.** Tap to go and the radial menus are the controls here; the stick is hidden.
  - **Changing views** takes a 0.5 s move, or a cut with reduced motion.
  - **Arranging furniture is not part of S1 to S4** (see "Roadmap only").
- **Game cameras.** In pool, darts and shuffleboard, your turn moves the camera to the game's own view (above the table,
  behind the oche, behind the puck) and returns it afterwards. They're the bar's, in `venues/sportsbar/gamecams.ts`.
- **Watch.** After 20 s seated, or on a tap of Watch, the camera drifts slowly between the big screen, the liveliest
  group and the patio. Any touch ends it. It's Lot 57's behaviour with the bar's targets.

## Audio (all made in code)

| Sound | How |
| --- | --- |
| Room murmur | Lot 57's synthesised babble (filtered noise with moving formants), spatialised for the 4 nearest groups. Its level follows the head count. |
| Broadcast | A wordless "commentary" bed: a band-limited formant voice with pitch contours and no words. It rises and falls with match intensity. |
| Crowd reactions | Cheer: shaped noise bursts plus granular claps. Groan: a low formant swell. "Ooh": a rising swell. Level ∝ the number reacting. |
| Pool | Ball clicks by modal synthesis (2–4 kHz partials, 30 ms decay), the break as a cluster, cushion thuds, the pocket drop |
| Darts, shuffleboard | Dart thunk (low-passed noise plus a cork resonance). The puck's slide (a filtered noise sweep with speed) and its clack. |
| Bar and kitchen | Glass clinks (inharmonic partials), the pass bell, the fryer (noise), the ice scoop |
| Music | The jukebox plays the game's own KFWY 96.9 tracks, composed in code, through a speaker filter. It's louder on dance nights. |
| Outside | The I-5's hum from the freeway side (low-passed pink noise, rising at the patio). A faint 120 Hz transformer hum by the substation fence. Car doors in the lot. |
| Interface | Soft ticks for menus, a chime for moodlets, the rising spark |

- **Space.** The interior reverb is a code-made impulse response: 0.8 s of exponentially decaying noise, low-passed.
  The patio is drier.
- **Voices.** The cap is 12 on Low, 24 on HD and 32 on Ultra. HRTF panning on HD and Ultra; equal-power on Low.
- **Mix.** Separate volume sliders for the room, the screens, the music and effects.

## Graphics: Low, HD, Ultra

There are exactly three modes, as decision 15 (`PROJECT_OC_DECISIONS.md`, 2026-10-21) sets them for the game, Lot 57
and the bar alike. Low and HD are free; Ultra is an entitlement. In code they keep Lot 57's ids, `'low'`, `'hd'` and
`'ultra'` (the `Quality` type in `lot57/mats.ts`; `'hd'` since Lot 57's P1d, `'high'` before, which both pages still
read as HD); the pause sheet's buttons read Low, HD and Ultra.

- **Low: the Retro look, and the phone default.** It isn't a blurry fallback. It's drawn at full resolution and crisp:
  render scale 1, and the device's pixel ratio up to 2, never under 1. It's drawn through the game's shared Retro style
  module (`src/game/render/style.ts`, RS1 on `claude/modes`; see the module map). The game uses it, and Lot 57's P1d
  will, so the three share one look. The module has three parts:
  - **`Stylizer`** swaps each material for a cel-shaded toon material. It keeps the colour, map, emissive, vertex and
    instance colours and skinning. The light is two-tone, with a narrow mid band and a hard specular spot.
  - **`RetroSky`** draws flat colour bands from the fog's colour at the horizon up to the zenith, and a hard sun disc.
    It replaces only the game's realistic `Sky` (and hides the flare). The `Environment`'s cloud deck (alpha-cut to hard
    edges), its mountain ring and its stars stay, so Low's sky is 4 draws (see the budgets).
  - **`RetroPass`** is one full-screen pass. It does the tone map, a saturation lift, dark ink where the depth says
    there's an edge, and a limited palette with a 4 × 4 Bayer dither.

  Low is the default on a phone (a coarse pointer), the way Lot 57's page picks it. When RS3's style guide exists, the
  bar's Low follows it, and S4 checks against it.

  **As built at S4:** RS1 hasn't landed, so the bar's Low draws through Lot 57's P1d module on the same design,
  `lot57/retro.ts` (through `engine/retro.ts`): `Toon` in place of the `Stylizer` (two-tone light, the albedo
  posterized, the tiling surfaces on a shared atlas) and its `RetroPass` (the tone map, a colour lift, ink from the
  depth, the sky in flat luminance bands, a 5-6-5 palette with a 4 × 4 Bayer dither). There's no `RetroSky`: the game's
  sky is drawn and the pass bands it, and the lens flare is skipped. A style guide (`PROJECT_OC_STYLE_GUIDE.md`, the owner's three-mode visual library) is on `claude/modes-trim`, which isn't merged here; S4 didn't check against it, so that check is open for whoever merges it.
- **HD: realistic.** This is Lot 57's High preset (L1), renamed: realistic materials, bloom, the 2048 sun shadow map
  and 4 real lights. "Realistic" covers what you see up close and through the glazing; the far set beyond the near set
  is drawn simple at HD as at Low (the table's "Streets" row).
- **Ultra: the maximum.** This is Lot 57's Ultra (L1), plus whatever the Ultra graphics lane (`claude/gfx`) lands
  when it merges. It's an entitlement flag only, from RS2's shared entitlement: owner mode and the test build unlock it,
  as decision 15 says.
  - There's no real money anywhere: the page has no price and no purchase path.
  - A locked Ultra button reads "Ultra · locked" and opens nothing.
  - Test hooks can set Ultra in test builds.

The bar meets the maximum-graphics standard Lot 57's P1d sets, in each mode's own look:
- a sun and sky that follow the clock;
- emissive lights, with soft bloom at HD and Ultra, and budgeted shadow-casting lights at Ultra;
- baked ambient occlusion and light in vertex colours (Lot 57's `Batch.bake`, run by `Kit.finish`);
- materials made in code (canvas textures, normal maps from height);
- people lit with rim and fill at HD and Ultra, and toon-shaded at Low.

**Switching.** The modes switch through `setQuality` and the pause sheet, with frame ms and draw calls measured at
each. The shadow, post and light settings are the bar's `PRESET` copy (see the module map): Lot 57's High and Ultra
(L1), and Low per decision 15. If P1d changes them, the copy follows at S4. Low's look needs the Retro module. Until
`claude/modes` merges into `claude/sports-bar`, Low draws with the standard materials at full resolution; S4 turns the
Retro style on. **What a switch does to people** (the full rule is under "People are slow to build"). Two things, in
this order, behind a paused switch sheet:
1. **The live count moves to the new cap** (36, 70 or 100) on the switch frame. Going up, held guests and then fillers
   become live, nearest the camera first, drawn as cards and queued. Going down, the live people over the cap are held,
   farthest first; never the person you're talking to or your party.
2. **Bodies at the new quality.** Low draws people at phone quality, HD and Ultra at high quality, so going between Low
   and either of the others rebuilds every body in the room: your avatar, the atlas eight and the atlas behind the
   sheet; then every other live body and the 6 spares on the time budget, with cards standing in meanwhile.

So HD and Ultra are always drawn, and measured, with their own high-quality people. Between HD and Ultra no body is
rebuilt; only the cap and the LOD counts change.

| | Low (Retro, the phone default) | HD | Ultra (an entitlement) |
| --- | --- | --- | --- |
| Resolution | Full: render scale 1, pixel ratio up to 2 and never under 1 | Render scale 1, pixel ratio up to 2 | The same |
| Look | Retro: toon materials, ink outlines, a limited palette with dither, a banded sky | Realistic | Realistic, the maximum |
| Interior light | All fixtures baked into vertex colour from `Emitter`s (pendants, neon, screens, back bar, LED strip), then lit in two tones by the toon materials. Emissive surfaces. No real-time lights indoors. | Plus 4 real lights: the two pool pendants as spot lights, a TV-wall fill and the back bar | Plus a rect-area light for the TV wall glow and the back bar. The pool spots cast shadows, of their own table, lamp and players only (see "Shadows in three.js 0.160.1"). Up to 8 real lights. |
| Outdoor light | The sun and the Retro sky. Hard-edged blob shadows; no shadow map (see the budgets, and "Owner questions") | Sun shadows, 2048 map | 4096 map, soft PCF |
| Post | `RetroPass` only: one full-screen draw. No composer, no bloom, no MSAA | Bloom, and 4× MSAA on the render target | Plus GTAO |
| Materials | Toon versions of the standard materials. 512 px textures: near-uniform ones flattened to their average colour, the rest posterized (the module's `'auto'`) | 1024 px. A reflection cube baked once at load from the interior, for wood, brass and glass. | Clearcoat on the bar top and pool rails. Sheen on booth vinyl and cloth. 16× anisotropic filtering. |
| Screens | 512 × 288 at 8 Hz, then through the palette like everything else | 1024 × 576 at 15 Hz | 1024 × 576 at 30 Hz |
| People | Toon-shaded, at the LODs in "Inside, outside and overhead" | The same rule, at high quality | The same rule, at high quality |
| Streets | The near set (within 210 m, in the glazed sectors) in detail: markings, crosswalks, tilt-up bands and glazing, fence posts, every prop. The far set simple: buildings as plain walls and roofs, flat sidewalks, no markings or crosswalks, fences without posts, only the poles, towers, signals and lamps, untextured in vertex colour (4 batches) | As Low: the near set in detail, the far set simple. The far set is what the glazing can't show within 210 m: beyond 210 m in the glazed sectors, or behind the building, where the nearest far feature (a power pole) is 56 m from the unit and building 62 is 62 m from your stall | Both sets in full |
| Street trees | The 10 trees at the game's low detail (palm crowns at detail 0, canopies at 1) | At the game's high detail (crowns 1, canopies 3) | As HD |
| Details | Neon as emissive tubes | Plus soft light cones under the pool pendants | Plus dust in the pendant cones, and the freeway's light streams in full |

**Lighting design.**
- **Inside.** Warm 2700 K pendants over the pool tables and high-tops, a cool lime LED strip under the bar's lip, the
  coral neon "+3", and the TV wall's moving light washing the standing area.
- **Outside.** The patio pergola's warm linear lights and the night-violet facade, with the lime halo on the letters.
- **Beyond.** From the patio at night, the I-5's traffic: instanced headlight and tail-light pairs moving along the
  freeway's centrelines from the slice. **Their extent:** they run only on the I-5's two carriageways, on the near
  set's pieces of them: the northbound 560 into 362 and the southbound 222 into 358 into 438, 2.0 km of carriageway
  reaching 670 m from the unit (counted by `tools/anaheim/sportsbar_sets.py`). They follow the carriageways' drawn
  height (the bridge rule in the module map's `data.ts` row: up on the decks over Katella, down the ramps), with the
  lamps 0.6 m above the ribbon (ours). The near set is drawn in every state, so no stream ever runs over a road that
  isn't drawn; the links (360, 361, 365, 424, 425, 561, 562) carry none. They're
  cheap, the best backdrop the site has, and they say "driving game" without a word.

**Materials.**
- **Floors and wood:** polished concrete with faint aggregate and the chalk inlay; oak with grain.
- **Booths:** coral vinyl with tufting from the normal map.
- **Games:** night-violet cloth with a nap; boards with sisal fibre.
- **Steel and glass:** brushed brass rails, black steel, glass with the room reflected.
- **Outside:** stucco and painted block for the host building, worn asphalt with oil spots and our stall striping,
  agave in planters.

## Phone performance budgets

These are targets. Draw calls and triangles can be measured here (`renderer.info`). Frame rate can't: SwiftShader
says nothing about a phone, and the fill-rate cost of Low's full resolution can only be measured on a phone. The
interior is the hard part for phones: everyone in the room is within 30 m, so distance culling helps less than at
Lot 57.

**What's counted.** `renderer.info` adds up every pass in a frame, so `stats()` reports two things:
- **`pass`** is the scene drawn once from the camera. The hook measures it with one plain
  `renderer.render(scene, camera)` between `info` resets, with the shadow maps not updating and no composer. At Low
  that's the same scene `RetroPass` renders into its target.
- **`frame`** is the whole frame, as Lot 57's `stats()` reports it. It adds the shadow maps, GTAO's normal pass at
  Ultra (which draws the scene again), the post quads, and at Low `RetroPass`'s one full-screen draw.

### What things cost

These are measured unless they're marked. The people rows are Lot 57's plan's measurements of the people builder
(`PROJECT_OC_ON_FOOT.md`, 14 October). The car and tree rows were measured on 2026-10-21 from the game's own builders
(see "How these numbers were measured"); which quality the bar asks for at each preset is the bar's choice, stated in
each row. NPCs aren't instanced: each LOD 1 or LOD 2 person is its own draw call, and a LOD 0 person is 17 to 20.

| | Low (phone quality) | HD and Ultra (high quality) |
| --- | --- | --- |
| A person at LOD 0 | 71k triangles, 17 calls | 150k to 210k, 17 to 20 calls; budgeted at 210k and 20. **Used only for your avatar at Ultra** (see "Who is at which LOD") |
| LOD 1 | 7.5k, 1 call | 11.6k, 1 call |
| LOD 2 | 1.5k, 1 call | Not measured. **Assumed** 1.5k and 1 call, as on phone. **S1 measured it** (below): 1.1k to 1.5k and 1 call, the same as at phone quality |
| Fillers, cards for live people, and every blob shadow | 2 triangles each, in 2 calls for all; budgeted at 0.5k | The same |
| Your car: `yourCar`, `buildCar` with the full cabin, at the preset's people quality | The GT (the default) is 62.2k in 25 meshes. The heaviest of the four drivable cars, the Corsa, is 65.6k in 26. **Budgeted at 65.6k and 26 calls.** A shell cabin would save only 7.0k. | The GT is 118.3k in 25; the Corsa 121.1k in 26. **Budgeted at 121.1k and 26 calls.** |
| Your car's stand-in (ours) | 152 triangles, 1 call | The same |
| A detailed parked car: `ParkedCars` at `'phone'` at Low and HD, `'high'` at Ultra (the bar's choice; L2 is the same) | 2.87k (2.88k for the pickup), in 4 instanced parts. Up to 20 calls for the 5 kinds, however many cars there are. HD uses these too. | At Ultra 5.58k (5.60k for the pickup), in the same 4 parts and 20 calls. **Budgeted at 2.88k at Low and HD and 5.60k at Ultra.** |
| A parked stand-in | 152 triangles; 1 call per kind, up to 5 | The same |
| Parked cars in all | At most 61: the stall estimate's 62, less yours | The same |
| What a car puts into the sun's map | No map at Low | A detailed parked car's paint and trim: at `'phone'` (HD) 2.31k to 2.74k by kind, budgeted at the pickup's 2.74k; at `'high'` (Ultra) 4.03k to 5.23k, budgeted at 5.23k. Your car whole; a stand-in whole |
| A street tree (ours, the game's `Props`, as Lot 57 plants them: L11) | A palm 330 (crown 222, trunk 108); a shade tree 428 (canopy 400, trunk 28) | A palm 490 (crown 382, trunk 108); a shade tree 1,628 (canopy 1,600, trunk 28) |

**S1's measurement of the people builder (O3, 2026-11-02).** `peopleCosts()` on the bar's page built a random NPC
(seed 4242) and your default driver at each quality, at LOD 2, then LOD 1, then LOD 0, timing each synchronous call and
reading `stats()` (`tests/out/sportsbar/people-costs.json`; headless Chromium on this shared 4-core machine at a load
of about 15, so the times are high and only roughly comparable with the 14 October desktop figures):

| | Phone quality: NPC / your driver | High quality: NPC / your driver |
| --- | --- | --- |
| LOD 2 | 1,136 / 1,508 triangles, 1 call; 0.99 s (the first build, with the skeleton and rig) / 0.23 s | 1,136 / 1,508, 1 call; 0.17 s / 0.27 s |
| LOD 1 | 6,651 / 7,810, 1 call; 0.72 s / 0.77 s | 10,105 / 11,762, 1 call; 1.1 s / 3.9 s |
| LOD 0 | 58,541 / 66,693, 18 / 19 calls; 8.2 s / 6.4 s | 139,943 / 158,252, 18 / 19 calls; 11.5 s / 8.7 s |

So LOD 2 at high quality is 1.1k to 1.5k (the assumption was 1.5k) and builds in about 0.2 to 0.3 s (assumed 0.4 s);
every LOD 0 is inside the 210k and 20 calls budgeted; your driver's high-quality LOD 1 is 11.8k, 0.2k over the 11.6k
the sums use per LOD 1 person (at most 41 of them: 6.6k, inside every margin), and the NPC's is 10.1k. The sums are
left on 11.6k, with this noted. The LOD 0 builds took 6.4 to 11.5 s here, in line with the plan's 4.6 s and 7 to 9.5 s
on an unloaded desktop.

**The allocations (ours; S1 measures them).** The bar's own building and the streets aren't built yet, so they're
allocations. The street rows stand on `tools/anaheim/sportsbar_sets.py`'s estimate, with headroom; Low's sky row is
counted from the code:

| | Low | HD | Ultra |
| --- | --- | --- | --- |
| The venue: our unit inside and out, the rest of building 61 as massing, the patio, the front walk, the lot's surface and stall paint, the pole lights and the signs | 40 calls, 45k (50k before S1's repair: see below the table) | 50 calls, 90k | 60 calls, 150k |
| The near streets (a part of the next row, not added to it; S1 checks it on its own): every feature, on every layer, with any part in the glazed sectors (beyond the line of the front wall or of the south wall: any ray from inside through the glazing ends there) within **210 m** of the unit's centre, frame (18, 8). Counted by `tools/anaheim/sportsbar_sets.py`: 60 of the 614 street pieces left once `dropSegs` drops seg 416, 8 of the 425 buildings besides building 61, 33 of the 205 infrastructure shapes, 39 of the 536 infrastructure points (38 before S1: one gate 126 m out lies within 5 mm of the front sector's line and changes sides between the table's rounded frame and the frame computed from building 61, which the page and, since S1, both scripts use), and none of the 67 land-use or 18 water areas. **Named:** the I-5's **northbound** carriageway, seg 560 running into 362 (105 m and 98 m away at their nearest), and its **southbound** carriageway, 222 into 358 into 438 (202, 164 and 171 m), each one-way and one chain; the I-5 links 360, 361, 365, 424, 425, 561 and 562; the Katella bridge (infra 92, 6,350 m², 110 m), which carries both carriageways; East Katella (135, **136** at 162 m, 355, 423, 426); Anaheim Way (**137** at 162 m, 412, 420, 421, 427); South Claudina Way (391, its main leg, 411 and 417); **the railway** (141 at 157 m, and 125, 126, 142 to 145, 152 and 168); **buildings 24, 26 and 411** (5.9 to 9.1 m tall, 196 to 204 m east, in the front half-plane); the substation across the street (infra 167, 7,272 m²) with its two transformers and the power lines; and 14 power poles, the four along Claudina Way at x -6605 among them. Plus the I-5 light streams (see "Lighting design"): two instanced quad meshes, a quad per car's head or tail lights, for 100 cars at Low, 200 at HD and 400 at Ultra (0.4k, 0.8k and 1.6k; ours). The script estimates the rest at 9.9k triangles (9,862 with the computed frame; 9,850 before S1) in 12 batches, the I-5's decks, piers and ramp sides under the bridge rule (module map, `data.ts` row) included; 2.4k of it is road markings and crosswalk paint. So 14 calls and 10.3k with the streams at Low. **S1 built it at 14.7k at Low, 15.1k at HD and 15.9k at Ultra** (the ramps are sampled every 8 m and the raised pieces carry their own marking ribbons), so S1's repair set Low's and HD's rows to 16k, inside the next row. | 14 calls, 16k (11k before S1's repair) | 14 calls, 16k (15k before) | 15 calls, 25k |
| All the streets: the near set and the far set, the rest of the slice (554 street pieces, 417 buildings, 172 infrastructure shapes, 497 points (498 before S1; see the near row), and all the land use and water), **both drawn in every state**, inside included. At Low and HD the far set is drawn simple: buildings as plain walls and roofs, flat sidewalks, no markings or crosswalk paint, fences without posts, of the point props only the poles, towers, signals and lamps, untextured in vertex colour so its batches merge into 4 (opaque, lamp heads, chain-link, wires). At Ultra it's drawn in full. The script estimates the far set at 23.5k in 4 batches simple and 61.6k in 14 in full, so all the streets at 18 calls and 33.8k at Low, 18 and 34.2k at HD and 28 and 73.1k at Ultra, with the streams. Of the far set, the part wholly outside the glazed sectors (behind the building) is 3.8k simple and 10.9k full. It's never hidden, not even from inside: the courtyard past the north-east corner, part of it, is in view from just outside the front door, so hiding it from inside would change the street world at that door. **S1 built them at 18 calls and 38.1k at Low, 18 and 38.5k at HD, 29 and 78.2k at Ultra** (`streetBuilt()`, the streams at the preset's night count). | 20 calls, 40k (35k before S1's repair) | 30 calls, 60k | 40 calls, 120k |
| Our street trees: the 10 under "Site plan" (6 palms, 4 shade trees), all in the near set and drawn in every state, in up to 4 instanced meshes as Lot 57's `plantTrees` draws them (L11). The script gives 3.7k at Low and 9.5k at HD and Ultra. | 4 calls, 4k | 4 calls, 10k | 4 calls, 10k |
| The sky | `RetroSky` (a 32 × 16 sphere, 960 triangles, the sun disc in its shader) and what the game's `Environment` keeps under `RetroStyle`: the cloud deck (1,488 triangles, alpha-cut), the mountain ring (512) and the stars (points). 4 calls, 3.0k (2,960) | The game's sky, sun and flare: 4 calls, 5k | 4 calls, 5k |
| Each of Ultra's two pool spots: its table and lamp | | | 4 calls, 6k |

**Low's rows moved in S1's repair (2026-11-02).** S1 built all the streets at 38.1k at Low, 3.1k over the 35k
allocated, and the venue at 16.5k of its 50k. Low's listed fallback for the streets (the near set's markings and
crosswalk paint, 2.4k by the script's estimate) would still have left them over, at about 35.7k, so 5k moved from the
venue's row to the streets': the venue 45k, all the streets 40k, at Low only. The sums don't move (the two rows are
re-allocated within the same pass), so neither does any "without people or items" row. With the repair's tile ceiling
and pool tables the venue measures 17.1k to 19.1k at the budget poses, inside 45k by 25.9k. `venues/sportsbar/def.ts`
carries the rows (`ALLOC`) that the suite checks the built streets against at every preset (`tests/sportsbar.mjs`, the
data group) and the venue, the streets and the trees as drawn at every budget pose (the budgets group).

### Held items, table items and game pieces

The small things that move: drinks and baskets in live people's hands, plates, glasses and empties on the tables,
servers' trays, the pool balls and cues, the darts and the shuffleboard pucks.
- **Instanced.** One `InstancedMesh` per item model. Each frame every instance's matrix is set from its holder's hand
  bone or from its slot, and `count` is the number in use. One model serves several items by its scale (a disc is a
  plate, a tray or a puck; a stick is a cue or a dart), and colour is per instance. Drawn as one mesh per item instead,
  the 36 live people at Low inside would add about 36 calls against that column's margin; instanced, all of them cost
  6 calls.
- **Who shows them.** Items in hands are drawn only for people drawn as meshes; a card shows none.
- **Shadows.** At HD and Ultra they cast into the sun's map in every state, as the cars do, so no item's shadow
  changes at a door (`visibility.ts`'s casting rule). They're members of the sun's map only. Being
  `frustumCulled = false`, all six are tested in every map, so at Ultra each pool spot's map draws them as six empty
  calls with 0 triangles (see "Shadows in three.js 0.160.1").
- **The sums** count every model at its cap, since an instanced mesh is drawn whole when its bounding sphere is in
  view.
- **Never culled by a stale sphere.** three.js 0.160 computes an `InstancedMesh`'s bounding sphere once, from the
  instances in use the first time it's tested, and keeps it. A mesh first tested at `count` 0 gets an empty sphere and
  is culled for good, and one first tested with a few cups on one table is culled when the camera turns away from that
  table. So the six item meshes set `frustumCulled = false`: they're drawn whole every frame, which is what the sums
  already count. The same goes for the bar's other instanced meshes whose instances move or change count: the fillers'
  cards and the blob shadows. The ones whose instances are placed once (the trees) compute their sphere after
  placing, as Lot 57's `plantTrees` does (L11), and `ParkedCars.update` recomputes its own (the contract).

| Model (ours: the triangles are allocations, measured in S2a and S2b; S2a built 19, 20, 16, 32, 16 and 12 at Low and 40, 44, 31, 128, 32 and 24 at HD and Ultra; S2b's pieces in play with a game of each kind set up: 31 balls, 14 bands, 5 discs and 5 sticks, 4 calls and 1.4k at Low, 4.7k at HD and Ultra, see O4) | Cap | Low | HD and Ultra |
| --- | --- | --- | --- |
| Glass: drinks in hands and on tables, and the empties | 132, a place each | 20 | 40 |
| Basket: food in hands and on tables | 40 | 24 | 48 |
| Disc: plates and empty plates (40), servers' trays (6), shuffleboard pucks (8) | 54 | 16 | 32 |
| Ball: the pool balls on both tables, coloured per instance | 32 | 32 | 128 |
| Band: the striped balls' bands, 7 a table | 14 | 16 | 32 |
| Stick: cues (8) and darts (18) | 26 | 12 | 24 |
| **All six at their caps** | 298 | **6 calls, 6.0k** | **6 calls, 14.1k** |

### Inside, outside and overhead

three.js skips only what's outside the camera's view, and only object by object. That leaves three problems:
- the parked cars are instanced meshes with one bounding sphere round the whole lot;
- the street batches span the slice, so they're drawn whole whenever any of them is in view;
- Lot 57's page starts you at your car's door.

Without a rule, whenever the lot is in view every car is drawn, and from outside every live person in the room is drawn
too. So `venues/sportsbar/visibility.ts` decides what's drawn (the module map's row; it becomes `engine/visibility.ts`
at E0). It works from three states:
- **Inside:** first or third person, with the camera inside the unit (`def.indoor` at the camera's frame position, below
  the ceiling). The patio counts as outside: `def.indoor` is false there.
- **Outside:** first or third person anywhere else.
- **Overhead:** the overhead view, wherever its target is.

The state changes on the frame the camera crosses the front door's line or the patio door's.

**What the glazing shows is always drawn.** Any ray from a point inside the unit through its glazing (the front wall,
the south windows, both doors) ends beyond the line of the front wall or of the south wall: in the glazed sectors. So
the street sets aren't switched by state at all. The near set (any part in the glazed sectors within 210 m) is drawn in
detail, and the far set (the rest, at any distance) in its cheap simple form at Low and HD and in full at Ultra, in
every state; so are our 10 street trees, all in the near set. Nothing in the street world appears or vanishes at a
door: not the I-5's two carriageways (the northbound 560 and 362, the southbound 222, 358 and 438), not Katella 136,
Anaheim Way 137, the railway (141 and the rest) or buildings 24, 26 and 411, and nothing farther out. What changes at a
door is level of detail, by design: the parked cars and your car (rows below) and, from S3a, people from cards to
meshes. Those are swaps of objects drawn on both sides, never an object appearing or vanishing; S1 and S3a look at
them in the door screenshots and log them. Shadows don't change at a door either: what casts into the sun's map is the
same in every state (the table's casting row), so the only shadows that change there are the swapped objects' own.

| | Inside | Outside | Overhead |
| --- | --- | --- | --- |
| Live people drawn as meshes | All of them (the live cap), at their LODs | Low 12, HD 24, Ultra 40: first the casting people (HD 6, Ultra 20), so no caster is ever a card, then the nearest to the camera, inside the unit or out. Everyone else is a card (see "Fillers"). | All of them, at their LODs |
| LOD 0 | **No NPC at LOD 0 on any preset,** so no NPC's face moves (see "Who is at which LOD"). Ultra 1: your avatar in third person. Low and HD none. | As inside: Ultra 1, your avatar; Low and HD none | None: the camera is 8 to 35 m away |
| LOD 1 (the nearest, after LOD 0; the person you talk to is always one of them) | Low 7, HD 17, Ultra 41 | Low 7, HD 7, Ultra 19 | Low 6, HD 16, Ultra 40, nearest the target |
| Parked cars (`parked.near`) | All stand-ins (0) | Detailed: Low 4, HD 12, Ultra 36; the rest stand-ins | Low 0; HD 12; Ultra 36 |
| Your car | Its stand-in, except at Ultra (detailed) | Detailed | Its stand-in at Low; detailed at HD and Ultra |
| Streets and street trees | All: the near set in detail, the far set simple (full at Ultra), the 10 trees | The same | The same |
| What casts into the sun's map (HD and Ultra; Low has no map) | The same as outside, so no shadow changes at a door: the venue's casting batches, all the streets, the trees, the parked cars and your car as they're drawn here (stand-ins; your car detailed at Ultra), the items, and HD 6 or Ultra 20 people: your avatar and the others outside the unit nearest the camera, each with its LOD 1 body (a hidden caster under a LOD 2) | The venue, all streets, the trees, your car, the parked cars, the items, and HD 6 or Ultra 20 people: your avatar and the others outside the unit nearest the camera, each with its LOD 1 body | As outside, with the people nearest the target |
| Ultra's pool spots | They update. Each map draws only its members: its table, its lamp and the people at its 8 slots (4 players, 4 watchers; your avatar among them when you play or watch there), each with its LOD 1 body. Every other caster is an empty call there (see "Shadows in three.js 0.160.1") | Frozen (`shadow.autoUpdate = false`): the room is seen only through glass. The pool slots' people don't cast | They update, as inside |

- **Your avatar's shadow.** At HD and Ultra your avatar casts in every state, inside included, so its shadow doesn't
  change at a door; at Low there's no map. Which body casts: in third person at HD, its LOD 1 as drawn; in third
  person at Ultra, where its LOD 0 shows, its LOD 1 kept under the LOD 0 as a hidden caster, with no LOD 0 mesh
  casting; in first person (and whenever Lot 57's `hide` hides it in third person), its shown body as a hidden caster.
  A hidden caster is drawn into the shadow maps and into no colour pass (see "Shadows in three.js 0.160.1"). Lot 57's
  layer-1 body (L9) casts into no map in three.js 0.160.1, so the bar doesn't use layers for shadows.
- **Your avatar in third person** counts as one of the people at LOD 0 (Ultra) or LOD 1.
- **No LOD 0 at Low or HD.** No NPC gets a LOD 0 until the people builder can build one without freezing the page, and
  your avatar's LOD 0 is Ultra's only (see "Who is at which LOD"). That also keeps Low's outside column clear of the
  71k a phone LOD 0 would add beside your car's 65.6k.
- **`def.budgets`** holds these numbers (`drawn`, `cars` and `castPeople` in `Budget`).

**Where the page starts you.** By your car's driver door in your courtyard stall, 0.2 m out (turned with the stall,
as the module map's `lot.ts` row computes it for stalls facing 0 or π, from L8), in first person, looking toward the
unit's north-east corner, where the walk to the door turns. That's Lot 57's spawn, with the bar's stall. It's the
outside state, so the first frame falls under the outside column, and the `stall` pose below is its worst case. The
URL's `at`, `yaw`, `pitch` and `view` work as on Lot 57's page.

### Shadows in three.js 0.160.1

Three facts about three.js 0.160.1's shadow pass (read in `node_modules/three`, version 0.160.1) shape every casting
rule above:
- **Layers don't pick casters.** `WebGLRenderer.render` passes the main camera to `shadowMap.render`
  (`WebGLRenderer.js`:1201), and `WebGLShadowMap`'s `renderObject` tests `object.layers.test(camera.layers)` with that
  main camera (`WebGLShadowMap.js`:335). A shadow camera's layers are never read. So a mesh on a layer the main camera
  doesn't see casts into no map, and enabling a layer on a shadow camera does nothing. The bar never uses layers for
  shadows.
- **One `castShadow` for every light.** Each map draws every `castShadow` mesh whose bounding sphere meets its light's
  frustum, and every `castShadow` mesh with `frustumCulled = false` wherever it is (`WebGLShadowMap.js`:339). The
  people builder's meshes (`person.ts` lines 447 and 538), the six item meshes, the cards and the blobs are
  `frustumCulled = false`, and the venue's and the streets' batches have spheres as wide as the site. An object
  hidden by `visible = false`, on itself or an ancestor, is skipped whole (`WebGLShadowMap.js`:333), so a level that
  `setLod` hid costs no map anything.
- **Every `renderer.render` redraws the maps,** unless `shadowMap.autoUpdate` and `shadowMap.needsUpdate` are both
  false (`WebGLShadowMap.js`:75). At Ultra GTAO's normal pass is a second `renderer.render` of the scene each frame
  (`GTAOPass.js`:471), and each of the filler atlas's 192 renders is another.

So the bar's page does four things:
1. **The maps are drawn once a frame.** It sets `renderer.shadowMap.autoUpdate = false` and, once a frame, just before
   the composer runs (or `RetroStyle.render` at Low under owner question 1), `renderer.shadowMap.needsUpdate = true`.
   The frame's first render draws the maps and clears the flag (`WebGLShadowMap.js`:197), so GTAO's normal pass, the
   atlas renders and `stats().pass`'s measuring render draw none. The sums count each map once a frame on that basis.
   A frozen pool spot also has `shadow.autoUpdate = false` and is skipped (`WebGLShadowMap.js`:110).
2. **Hidden casters.** A body that should cast but not be seen stays visible, on layer 0, with `castShadow` on, and a
   pair of hooks on its mesh hides it from every colour pass: `onBeforeRender` saves its geometry's `drawRange.count`
   and sets it to 0, and `onAfterRender` puts it back. three.js 0.160.1 calls them around each colour draw
   (`WebGLRenderer.js`:1563 and 1588), GTAO's normal pass included (its override material goes through the same
   `renderObject`), and still issues the empty draw (`renderBufferDirect` returns early only for a negative or infinite
   count, `WebGLRenderer.js`:834). So a hidden caster costs one empty call, 0 triangles in `renderer.info`, in each
   colour pass. The shadow pass calls `onBeforeShadow`, not `onBeforeRender` (`WebGLShadowMap.js`:359 and 373), so it
   casts in full. (A material with `colorWrite` and `depthWrite` off wouldn't do: its triangles would still be counted,
   and GTAO's override material would draw it into the normal and depth target.) The hidden casters:
   - **Your avatar's LOD 1 under its LOD 0** (Ultra, third person). After every `setLod(0)` on your avatar,
     `visibility.ts` sets the LOD 1 group (the parent of the mesh named `lod1`) `visible = true`, gives `lod1` the
     hooks and `castShadow`, and turns `castShadow` off on every LOD 0 mesh; before LOD 1 shows again, it takes the
     hooks off. Every level is bound to the one skeleton, so the hidden LOD 1 takes every pose the LOD 0 does. Cost: one
     empty call in the pass and one in GTAO's normal pass, in Ultra's inside and outside sums.
   - **Your avatar's body in first person,** and in third person whenever Lot 57's `hide` hides it (HD and Ultra):
     the bar shows its LOD 1 then, at every preset, and gives `lod1` the hooks and `castShadow`. Cost: one empty call
     in the pass where the sums count a drawn body (a LOD 1, or at Ultra the LOD 0's 20 calls and 210k), so no column
     grows. At Low, with no map, the body is simply `visible = false`.
   - **A caster's LOD 1 under its LOD 2** (HD and Ultra). Every caster casts with a LOD 1 body: the sun's casting
     people and, at Ultra, the pool-slot people. One drawn at LOD 2 keeps its LOD 1 group visible under it, `lod1` with
     the hooks and `castShadow`, and its `lod2` not casting. The build queue builds every caster's LOD 1 ("People are
     slow to build"); until it lands, that person isn't a caster. Cost: one empty call per such person in each colour
     pass, at most HD 5, and Ultra 19 outside and 35 inside and overhead (19 sun casters besides your avatar, and 16
     pool-slot people), in the sums.
   - **Only under owner question 1** (a Low sun map): your car's stand-in under the detailed car, and a casting
     person's LOD 2 under their LOD 1.
3. **Per-light members.** Every mesh with `castShadow` on (`visibility.ts` sets them all after `applyQuality`, L10)
   carries `userData.maps`, a bit mask (1 the sun, 2 and 4 the two pool spots), and one shared pair of hooks: `onBeforeShadow(renderer, object, camera, shadowCamera,
   geometry)` looks the light up by its `shadowCamera` and, if the mesh isn't a member of that map, saves
   `geometry.drawRange.count` and sets it to 0; `onAfterShadow` puts it back. three.js 0.160.1 calls both around each
   shadow draw (`WebGLShadowMap.js`:359 to 377), so a non-member costs that map one empty call and 0 triangles. A
   geometry shared between meshes is safe, since each count is restored right after its draw, and a mesh that already
   has one of these hooks has it chained, not replaced (`people/` sets none, as read). The members:
   - **The sun's map:** the casting row of the table above.
   - **Each pool spot's map** (Ultra, inside and overhead): its table's and lamp's meshes, and the people at its 8 slots
     (4 players and 4 watchers, your avatar's caster among them when you play or watch there), each with its LOD 1
     body. Those people, at most 16 for both tables and all inside the unit, have `castShadow` on only while the
     spots update, and they're members of their own spot's map alone: in the sun's map and in the other spot's they're
     empty calls. So nobody inside the unit but your avatar casts into the sun's map.
   - **The cost, counted as an upper bound:** every mesh with `castShadow` on is taken as tested in each pool spot's
     map. At Ultra inside that's 177 meshes a map (the sun's 161 casters and the 16 pool people), 12 of them drawn
     (98.8k) and 165 empty; overhead 187, 175 of them empty. The sun's map takes the 16 pool people as empty calls too.
     With the hidden casters, Ultra's frame grows by 418 calls inside (330 in the pool spots, 16 in the sun's map, and
     in each of its two colour passes your avatar's hidden LOD 1 and up to 35 casters' hidden LOD 1s), 40 outside and
     436 overhead, and by no triangles. Outside, the spots are frozen and the pool people don't cast. HD has only the
     sun's map, so nothing there is a non-member; its frame grows by the casters' 5 hidden LOD 1s.
4. **The fallback, if the hooks can't be used** (S1's re-measure finds the internals they rest on changed, or S1's
   shadow checks fail): your avatar's LOD 0 casts itself at Ultra, its 20 meshes in the sun's map and empty calls in
   the pool spots' maps (never a member there, so it casts no pool-lamp shadow), and in first person your avatar casts
   no shadow, which is logged. Ultra's frame is then 700 calls and 3,210.3k outside and 1,210 calls and 3,457.6k inside,
   both inside 1,400 and 3.6M.

**What's checked:** S1 checks your avatar's shadow in first and third person at HD and Ultra, in screenshots and in
`stats().maps`, and that each map is drawn once a frame; S3a checks each map's calls and triangles at `door` and
`overhead` against the sums, and each map's members in `vis()`.

### The budget poses

Every budget check names one of these poses: S1 without people, S3a, S3b and S4 with them. The bar's `pose(name)` hook sets
each one, using the `go`, `look`, `view` and overhead hooks underneath. Positions are in the building frame (u, v) and
game (x, z), in metres. The eye height is your driver's (Lot 57's `eyeHeight`), and third person is Lot 57's camera.

| Pose | State | View | Where | Looking at |
| --- | --- | --- | --- | --- |
| `door` | inside | first person | Just inside the front door: frame (5.0, 8.2), game (-6617.6, -9343.3) | The big screen's centre, 2.2 m up: frame (35.8, 4.75), game (-6647.1, -9353.0) |
| `tv-east` | inside | third person | The standing floor: frame (33.5, 4.75), game (-6645.0, -9352.0) | The front door, 1.5 m up: frame (3.6, 8.2), game (-6616.4, -9342.8) |
| `stall` | outside | third person | The spawn, by your car's driver door (`yourCar().door`; the stalls are S1's layout) | The unit's north-east corner, 1.5 m up: frame (6.4, 16.5), game (-6615.5, -9351.5) |
| `patio` | outside | third person | The patio's east end: frame (3.0, -2.75), game (-6620.4, -9332.5) | West along the patio, 1.0 m up: frame (20.0, -2.75), game (-6635.8, -9339.6) |
| `overhead` | overhead | overhead | The target is the unit's centre, frame (18, 8), game (-6629.6, -9348.6). The camera is 35 m away at 55° down: 28.7 m up, over frame (18, -12.1), game (-6637.9, -9330.3). | The target. The camera faces along +v, north-north-east. |

**Every pose runs under the same conditions:**
- **Clock and weather.** Saturday 21:00 (`setClock('Sat', 21)`), clear. The crowd target is then 130 × 0.95 × the noise
  (0.9 to 1.1), capped at 130: 111 to 130 guests, over every preset's live cap. It's in `gameNight`, after the featured
  match.
- **Seeds.** `setWeek(43)` for the TV schedule, `seed(1)` for the crowd and the regulars, and the parked cars' fill seed
  621 (Lot 57's page seeds the fill with day × 100 + hour, L6; the bar does the same).
- **The live cap reached.** `fastForward(30)`, then `people().live` equals the preset's cap. A change of graphics moves
  the live count to the new cap on its frame, holding or bringing back guests (see "People are slow to build"), so this
  holds whatever order the presets are reached in on one page. `fastForward()` and
  `pose()` first build every pending body synchronously, at the level each needs and at the preset's people quality
  (a body built at the other quality counts as pending), up to the live cap (see "People are slow to build"), so every
  pose measures the full room, at its own quality, whatever the background builds have reached. For `stall` and `patio`,
  `crowdAt('outside', n)` then seats walk-ins on the patio and the front walk until the preset's outside mesh count (12,
  24 or 40) are outside the unit.
- **Screen sizes.** 844 × 390; also 390 × 844 for `door` and `overhead`, because portrait's 78° field of view sees more.
- **Presets.** Low, HD and Ultra, through `setQuality` on one page, in any order. A switch first moves the live count
  to the new cap, and a switch between Low and HD or Ultra rebuilds every body at the new quality before the pose
  measures it (the bullet above).

A state's column below is the worst case over its poses. Any pose that measures over its column fails the check.

### The sums

**Re-based 2026-12-01 (the owner, asked whether to trim the bar or move the check's rows: "whatever you think is
best").** The tables below are S4's sums as planned, kept for the record. Since the cast work the people cost more than
these rows assume, and `tests/sportsbar-s4.mjs --only=budgets` failed inside at Low and HD before the 2026-12-01 work
as well as after it. The decision: **Low's budget itself does not move** (the pass and the frame in 150 calls and 250k
triangles, which is what a phone runs), and the check's pass rows now follow what the venue measures with about 4% of
room, so it catches the next addition instead of failing on what is already there. Measured on the build of
2026-12-01 (Saturday 21:00, every cap reached; headless Chromium draw counts, not a phone's frame time): Low inside
114 calls / 233.9k (the row is now 118 / 243.0k), Low overhead 114 / 222.9k (118 / 232.0k), Low outside 100 / 198.7k
(unchanged, 139 / 244.3k); HD inside 182 / 686.8k (190 / 715.0k) with its frame at 237 / 853.2k (294 / 888.0k), HD
outside 135 / 480.9k (176 / 500.0k), HD overhead 200 / 685.4k (222 / 713.0k). Ultra was not measured in that pass and
its rows are as below. The parked cars' cap went from 2,880 to 3,100 triangles a detailed car at Low and HD
(`tests/sportsbar.mjs --only=cars`). Still owed: the same poses timed on a real phone.

Each sum assumes every live person in the state's count is in view, every stall is full and every item model is at its
cap. Every column passes its own budget. The sums add the unrounded figures (61 stand-ins are 9,272 triangles, for
instance), so re-adding the rounded ones can come out 0.1k higher. The streets and trees rows are the same in every
state, because both street sets and the trees are drawn in every state.

**Low** (Retro, phone quality). The pass and the frame both have 150 calls and 250k triangles.

| | Inside (`door`, `tv-east`) | Outside (`stall`, `patio`) | Overhead (`overhead`) |
| --- | --- | --- | --- |
| People as meshes | 36: LOD 1 7 (7, 52.5k); LOD 2 29 (29, 43.5k) | 12: LOD 1 7 (7, 52.5k); LOD 2 5 (5, 7.5k) | 36: LOD 1 6 (6, 45k); LOD 2 30 (30, 45k) |
| Fillers, cards and blobs | 2, 0.5k | 2, 0.5k | 2, 0.5k |
| Held items, table items and game pieces | 6, 6.0k | 6, 6.0k | 6, 6.0k |
| Parked cars (61) | 61 stand-ins: 5, 9.3k | 4 detailed (11.5k) and 57 stand-ins (8.7k): 25, 20.2k | 61 stand-ins: 5, 9.3k |
| Your car | Stand-in: 1, 0.2k | 26, 65.6k | Stand-in: 1, 0.2k |
| The venue | 40, 45k | 40, 45k | 40, 45k |
| Streets (near and far) | 20, 40k | 20, 40k | 20, 40k |
| Street trees | 4, 4k | 4, 4k | 4, 4k |
| Sky | 4, 3.0k | 4, 3.0k | 4, 3.0k |
| **Pass** | **118 calls, 203.9k** | **139 calls, 244.3k** | **118 calls, 197.9k** |
| Without people or items (S1's check) | 74 calls, 101.4k | 119 calls, 177.8k | 74 calls, 101.4k |
| Margin against 150 and 250k | 32 calls, 46.1k (18.4%) | 11 calls, 5.7k (2.3%) | 32 calls, 52.1k (20.8%) |
| `RetroPass`'s full-screen draw | 1 call | 1 call | 1 call |
| Shadow maps | None (an owner question: see "Owner questions") | None | None |
| **Frame** | **119 calls, 203.9k** | **140 calls, 244.3k** | **119 calls, 197.9k** |
| Margin against 150 and 250k | 31 calls, 46.1k (18.4%) | 10 calls, 5.7k (2.3%) | 31 calls, 52.1k (20.8%) |

**HD** (high quality, parked cars at phone quality). The pass has 350 calls and 700k triangles; the frame 500 calls
and 1.1M.

| | Inside | Outside | Overhead |
| --- | --- | --- | --- |
| People as meshes | 70: LOD 1 17 (17, 197.2k); LOD 2 53 (53, 79.5k) | 24: LOD 1 7 (7, 81.2k); LOD 2 17 (17, 25.5k) | 70: LOD 1 16 (16, 185.6k); LOD 2 54 (54, 81k) |
| Fillers, cards and blobs | 2, 0.5k | 2, 0.5k | 2, 0.5k |
| Held items, table items and game pieces | 6, 14.1k | 6, 14.1k | 6, 14.1k |
| Parked cars | 61 stand-ins: 5, 9.3k | 12 detailed (34.6k) and 49 stand-ins (7.4k): 25, 42.1k | As outside: 25, 42.1k |
| Your car | Stand-in: 1, 0.2k | 26, 121.1k | 26, 121.1k |
| The venue | 50, 90k | 50, 90k | 50, 90k |
| Streets (near and far) | 30, 60k | 30, 60k | 30, 60k |
| Street trees | 4, 10k | 4, 10k | 4, 10k |
| Sky | 4, 5k | 4, 5k | 4, 5k |
| The casters' hidden LOD 1s, under LOD 2 bodies ("Shadows in three.js 0.160.1"; at most 5) | 5 empty calls, 0 | 5, 0 | 5, 0 |
| **Pass** | **177 calls, 465.7k** | **176 calls, 449.5k** | **222 calls, 609.4k** |
| Without people or items (S1's check) | 94 calls, 174.4k | 139 calls, 328.2k | 139 calls, 328.2k |
| Margin against 350 and 700k | 173 calls, 234.3k (33.5%) | 174 calls, 250.5k (35.8%) | 128 calls, 90.6k (12.9%) |
| The sun's 2048 map | The venue (50, 90k), the streets (30, 60k), the trees (4, 10k), your car's stand-in (1, 0.2k), the parked stand-ins (5, 9.3k), 6 people (6, 69.6k) and the items (6, 14.1k): 102, 253.1k | The venue (50, 90k), the streets (30, 60k), the trees (4, 10k), your car (26, 121.1k), the parked cars (15, 40.3k), 6 people (6, 69.6k) and the items (6, 14.1k): 137, 405.1k | As outside: 137, 405.1k |
| Post (bloom and the output pass) | About 15 calls | 15 | 15 |
| **Frame** | **294 calls, 718.9k** | **328 calls, 854.6k** | **374 calls, 1,014.5k** |
| Margin against 500 and 1.1M | 206 calls, 381.1k (34.6%) | 172 calls, 245.4k (22.3%) | 126 calls, 85.5k (7.8%) |

**Ultra** (high quality, parked cars at high quality). The pass has 600 calls and 1.5M triangles; the frame 1,400 calls
and 3.6M.

| | Inside | Outside | Overhead |
| --- | --- | --- | --- |
| People as meshes | 100: LOD 0 1, your avatar (20, 210k); LOD 1 41 (41, 475.6k); LOD 2 58 (58, 87k) | 40: LOD 0 1, your avatar (20, 210k); LOD 1 19 (19, 220.4k); LOD 2 20 (20, 30k) | 100: LOD 1 40 (40, 464k); LOD 2 60 (60, 90k) |
| Fillers, cards and blobs | 2, 0.5k | 2, 0.5k | 2, 0.5k |
| Held items, table items and game pieces | 6, 14.1k | 6, 14.1k | 6, 14.1k |
| Parked cars | 61 stand-ins: 5, 9.3k | 36 detailed at high quality (201.5k) and 25 stand-ins (3.8k): 25, 205.3k | As outside: 25, 205.3k |
| Your car | Detailed: 26, 121.1k | 26, 121.1k | 26, 121.1k |
| The venue | 60, 150k | 60, 150k | 60, 150k |
| Streets (near and far) | 40, 120k | 40, 120k | 40, 120k |
| Street trees | 4, 10k | 4, 10k | 4, 10k |
| Sky | 4, 5k | 4, 5k | 4, 5k |
| Hidden LOD 1s ("Shadows in three.js 0.160.1"): your avatar's under its LOD 0, and the casters' under LOD 2 bodies (at most 19 sun casters, and inside and overhead 16 pool-slot people) | 1 + 35 = 36 empty calls, 0 | 1 + 19 = 20, 0 | 35, 0 (no LOD 0 overhead) |
| **Pass** | **302 calls, 1,202.6k** | **246 calls, 1,086.4k** | **302 calls, 1,180.0k** |
| Without people or items (S1's check) | 139 calls, 415.4k | 159 calls, 611.4k | 159 calls, 611.4k |
| Margin against 600 and 1.5M | 298 calls, 297.4k (19.8%) | 354 calls, 413.6k (27.6%) | 298 calls, 320.0k (21.3%) |
| The sun's 4096 map | The venue (60, 150k), the streets (40, 120k), the trees (4, 10k), your car (26, 121.1k), the parked stand-ins (5, 9.3k), 20 people (20, 232k) and the items (6, 14.1k): 161, 656.5k drawn; and the 16 pool-slot people as empty calls (16, 0): 177, 656.5k | The venue (60, 150k), the streets (40, 120k), the trees (4, 10k), your car (26, 121.1k), the parked cars (15, 192.0k), 20 people (20, 232k) and the items (6, 14.1k): 171, 839.2k | As outside, and the 16 pool-slot people as empty calls: 187, 839.2k |
| The two pool spots (per-light members) | Each draws its table and lamp (4, 6k) and the people at its 8 slots (8, 92.8k as LOD 1s), and takes every other caster as an empty call (165, 0): 177, 98.8k. Both: 354, 197.6k | Frozen: 0 | Each: its members (12, 98.8k) and 175 empty calls: 187, 98.8k. Both: 374, 197.6k |
| GTAO's normal pass (the pass again; it redraws no shadow map) | 302, 1,202.6k | 246, 1,086.4k | 302, 1,180.0k |
| Post (bloom, GTAO's three passes, output) | About 20 calls | 20 | 20 |
| **Frame** | **1,155 calls, 3,259.2k** | **683 calls, 3,011.9k** | **1,185 calls, 3,396.7k** |
| Margin against 1,400 and 3.6M | 245 calls, 340.8k (9.5%) | 717 calls, 588.1k (16.3%) | 215 calls, 203.3k (5.6%) |

**The inside column, re-added by hand** (triangles from the unrounded figures, so adding the rounded ones can come out
0.1k off):
- **The pass:** people 119 (20 + 41 + 58), fillers 2, items 6, parked stand-ins 5, your car 26, the venue 60, the
  streets 40, the trees 4, the sky 4 and the hidden LOD 1s 36: 302 calls. Triangles 772.6k (210k + 475.6k + 87k) +
  0.5k + 14.1k + 9.3k + 121.1k + 150k + 120k + 10k + 5k + 0 = 1,202.6k (1,202,559).
- **The sun's map:** 60 + 40 + 4 + 26 + 5 + 20 + 6 = 161 drawn, and 16 empty: 177 calls. Triangles 150k + 120k + 10k
  + 121.1k + 9.3k + 232k + 14.1k = 656.5k (656,459).
- **The pool spots:** each 12 drawn (4 + 8) and 165 empty, 177 calls and 98.8k (6k + 92.8k); both 354 calls and 197.6k.
- **GTAO's normal pass** 302 calls and 1,202.6k; **post** 20 calls.
- **The frame:** 302 + 177 + 354 + 302 + 20 = 1,155 calls, under 1,400; 1,202.6k + 656.5k + 197.6k + 1,202.6k =
  3,259.2k (3,259,177), under 3.6M by 340.8k.

Outside: 246 + 171 + 0 + 246 + 20 = 683 calls and 3,011.9k. Overhead: 302 + 187 + 374 + 302 + 20 = 1,185 calls and
3,396.7k. The calls grew this round by the empty calls ("Shadows in three.js 0.160.1"): 418 inside, 40 outside and 436
overhead at Ultra, and 5 in every HD column; no triangles changed. The empty-call counts are upper bounds (every
caster taken as tested in each pool spot's map, and every caster but your avatar taken as drawn at LOD 2), and S3a and
S4 measure them.

The post quads are an estimate from three.js 0.160's passes; S4 measures them. They're 2 triangles each.

**Who is at which LOD:**
- **No NPC is drawn at LOD 0, on any preset, until the people builder can build one without freezing the page.** A
  LOD 0 build is one synchronous `setLod(0)`: 4.6 s at phone quality and 7 to 9.5 s at high quality on a desktop CPU
  (Lot 57's plan, 14 October), longer on a phone. Building one for the person you start talking to would freeze the
  page that long at Low, HD and Ultra alike. So the person you talk to is drawn at LOD 1 (7.5k at Low, 11.6k at HD and
  Ultra) and is always one of the LOD 1 count. If they're still a card or at LOD 2 when you tap them, their LOD 1 build
  goes to the front of the queue (below), and the card or the LOD 2 body shows until it lands. NPC LOD 0 comes back
  when owner question 2 is settled with a worker or step-wise build.
- **So no NPC's face moves.** In the people builder only LOD 0 carries face morphs and eyeballs (the contracts table's
  `people/` row); LOD 1 and LOD 2 are one `lodMaterial` mesh each, with the eyes, brows and lips painted on. With no
  NPC at LOD 0, no NPC smiles, laughs with its face, blinks, looks about with its eyes or moves its mouth, at any
  preset, and that includes the person you're talking to, about 1 m away: their face is a still, painted one until
  NPC LOD 0 comes back. Their mood shows in the body and the UI meanwhile: the clips (cheer, groan, clap, the dances,
  the people builder's laugh clip), posture and walk speed, the talk gestures while they speak, `lookAt` head turns,
  the captions, the sparks and puffs, and the mood face on their card (see "Moods, moodlets and emotions"). Owner
  question 2 records the cost.
- **Your avatar's LOD 0, at Ultra only,** is built once and never during play. That's the bar's choice. Lot 57's page
  as measured (L9) builds it in its loop 800 ms after you switch to third person, a 7 to 9.5 s freeze mid-walk; the bar
  doesn't copy that. If the page opens at Ultra, it's built during loading, after the first 8 people and before the
  first frame: the loading bar holds and its status line reads "Building your driver's close-up" (7 to 9.5 s more on a
  desktop CPU). If you pick Ultra later in the pause sheet, the sheet shows "Preparing Ultra…", is painted first, and
  stays until the build is done; the game is paused behind it, so the freeze is a still, labelled sheet that the
  player asked for, not a frozen walk. The level is kept (`setLod` keeps every level it has built), so changing views
  never builds it again. Leaving Ultra sets LOD 1; coming back sets LOD 0 at once, unless a visit to Low rebuilt your
  avatar at phone quality, and then "Preparing Ultra…" shows again. At HD your avatar stays at LOD 1: the bar's
  choice, which L9 as measured matched. Your avatar's LOD 0 is the only face in the bar that moves: at Ultra in third
  person its expressions follow your mood.
- **Your avatar's shadow.** A LOD 0 is never drawn into a shadow map. At HD and Ultra your avatar casts with a LOD 1
  body, in every state: the one it's drawn with at HD in third person, and otherwise a hidden caster ("Shadows in
  three.js 0.160.1"), drawn into the maps and into no colour pass, under the LOD 0 at Ultra in third person and as
  the shown body in first person. `setLod(0)` hides the LOD 1 group (the internals in the `people/` row), so after
  every `setLod` on your avatar `visibility.ts` shows it again, with the hooks. Every level is bound to the one
  skeleton, so the hidden LOD 1 takes every pose the LOD 0 does. Lot 57's layer-1 body (L9) isn't copied: in three.js
  0.160.1 it casts into no map. `vis()` names your avatar's caster, S1 checks its shadow in first and third person,
  and S1's re-measure checks the internals the hooks rest on. If they've changed, the fallback there applies: the LOD 0
  casts itself at Ultra (19 calls and 198.4k more in the sun's map, its 20 meshes empty calls in the pool spots'),
  which makes Ultra's outside frame 700 calls and 3,210.3k and its inside frame 1,210 calls and 3,457.6k, both still
  inside 1,400 and 3.6M; in first person your avatar then casts no shadow.
- **Phone LOD 0.** Lot 57's plan records it as 18% over its 60k target. It isn't drawn at Low while the rule above
  holds.
- **Low stays Retro.** At Low nothing is at LOD 0, and a LOD 1 or LOD 2 body is one mesh in `lodMaterial`, which
  passes the Stylizer's hook-fit rule (the module map's Retro row) and converts to toon. A LOD 0 body in view at Low
  (NPC LOD 0 back, or a test forcing `setLod(0)`) has two kinds of mesh the module can't turn toon:
  - **The skin,** face and body (`skinMaterial`, program key `pskin-`). Its hook adds `computeSpecularOcclusion`, so
    the rule keeps it on its physical material. A plain toon swap would lose the skin altogether: its material's colour
    is white, and its tone, lips, brows and beard are painted by that hook.
  - **The hair cap and the hair cards** (`hairCapMaterial`, key `haircap-`, on the mesh `hair-cap`; `cardMaterial`
    with its hair hook, key `card-<quality>-1-`, on `hair-cards`). Their hooks pass the rule, so the module would
    convert them, but the toon versions wouldn't compile: both hooks set `gHairT`, `gHairSpec` and `gHairShift` at
    `#include <lights_fragment_begin>` and declare them only in their replacement for
    `#include <lights_physical_pars_fragment>`, which the toon shader doesn't include. So the bar puts
    `userData.retroSkip` on those two meshes of every LOD 0 body it builds (found by name, right after `setLod(0)`),
    and they keep their physical materials, which compile.

  Everything else on a LOD 0 body converts: the cloth, the eyes, the accessories, and the lashes and brows
  (`cardMaterial` without the hair hook, key `card-<quality>-0-`). Re-run on 2026-10-21 at about 10:40 UTC with the
  rule as written in `style.ts` (blob 5a1598bdd2), three.js 0.160.1 and every `people/` material at phone and high
  quality, `cardMaterial` included (see "How these numbers were measured"). The bar makes no skin or hair variant of
  its own before E0. `RetroPass` still grades those pixels (palette, dither, ink), so the skin and hair sit in the
  Retro image, lit by the physical model instead of in two tones. S3a's "Low stays Retro" check exempts exactly those
  meshes (program keys starting `pskin-`, `haircap-` or `card-<quality>-1-`), logs them, and fails on any shader
  error. The handoff carries "a toon path for skin and hair" to RS3's style guide and to `people/`'s owners, and asks
  RS1 to make the hook-fit test reject a hook that sets a variable the toon shader never declares.

**If a measurement comes in over** (S1 for the allocations, S3a, S3b and S4 with people), each preset gives back in this
order. The change goes into the def's budgets and into this plan.
- **A fallback that changes the streets or the trees applies at its preset in every state,** never in one state
  only, so S1's "nothing in the street world changes at a door" check holds whichever fallbacks are taken: Low's
  dropped markings (inside's 2) and far props (outside's 3) leave all three of Low's columns at once. No fallback hides
  part of the street world by state. Round 5's third inside fallback, hiding from inside the far set's part behind the
  building (3.8k), is dropped: the courtyard past the north-east corner is part of it and is in view from just
  outside the front door.
- **Low, inside:**
  1. LOD 1 from 7 to 4 (18k);
  2. the near set's road markings and crosswalk paint dropped (2.4k by the script's estimate), in every state.

  Together they free about 20.4k beyond the column's 46.1k margin.
- **Low, outside** (the tightest column):
  1. `parked.near` from 4 to 0 (10.9k and up to 20 calls);
  2. LOD 1 from 7 to 4 (18k);
  3. the far set's poles, towers, signals and lamps dropped (5.1k by the script's estimate, and the lamp-head batch's
     call);
  4. your car as its stand-in when the camera is over 15 m from it (65.4k and 25 calls). This doesn't help at
     `stall`.
- **HD:**
  1. `parked.near` from 12 to 6 (16.4k in the pass, 15.5k in the sun's map);
  2. LOD 1 outside from 7 to 4 (30.3k), and overhead from 16 to 10 (60.6k);
  3. the people casting into the sun's map from 6 to 3 (34.8k of the frame), in every state.
- **Ultra** (the tightest is overhead's frame):
  1. `parked.near` from 36 to 16 (108.9k in the pass, which GTAO's pass draws again, and 101.5k in the sun's map: 319.3k
     of the frame);
  2. LOD 1 outside from 19 to 10 (90.9k in the pass, 181.8k of the frame);
  3. the parked cars at `'phone'` quality at Ultra too, a deliberate difference from L2 (97.6k in the pass and 89.6k in
     the sun's map: 284.8k of the frame);
  4. the pool spots' shadow maps off, their lamps kept as unshadowed spot lights, and the pool-slot people no longer
     casting: 354 calls and 197.6k of the frame inside (374 and 197.6k overhead), plus the sun's 16 empty calls and the
     pool-slot people's 32 hidden-LOD 1 calls in the two colour passes, and up to 16 LOD 1 builds in the fill.

**What casts shadows** is the table's row under "Inside, outside and overhead". Indoors, people's contact shadows are the
blobs. Ultra's pool spots draw only their members, their table, its lamp and the people at its 8 slots; every other
caster costs them an empty call (see "Shadows in three.js 0.160.1").

### Everything else

| Budget | Low | HD | Ultra |
| --- | --- | --- | --- |
| Real-time lights | Sun only (on the patio) plus hemisphere | Plus 4 | Plus 8, 2 shadowed spots |
| Shadow maps | None: hard-edged blob shadows | The sun's, 2048 | The sun's, 4096, and the two pool spots |
| Canvas textures | 14 or fewer at 512 px (3 screen channels included) | 20 at 1024 | 20 at 1024 |
| Filler atlas (a render target) | 1024 × 1024 | 2048 × 2048 | 2048 × 2048 |
| Render targets for the look | `RetroPass`'s half-float colour target with a depth texture, at full resolution | The composer's | The composer's, plus GTAO's |
| Simulation CPU per frame (needs, AI, crowd, paths, matches, fillers, visibility) | Under 2.5 ms on a mid phone (unmeasured) | Under 3 ms | Under 4 ms |
| Utility AI | 6 decisions a frame, under 0.4 ms on desktop (a target) | Same | Same |
| Audio voices | 12 | 24 | 32 |
| Street data in the page | `sportsbar-slice.json`, 47 KB gzipped (measured) | Same | Same |
| Code added (the bar and `engine/sim/`) | Under 180 KB minified | Same | Same |
| First frame you can walk | Under 6 s on desktop (an estimate; the 8 LOD 2 people before it are 2.3 s), then the room fills in the background (about 46 s: below) | The same (8 × 0.4 s); the room fills in about 2.5 min | The same, plus your avatar's LOD 0 during loading (7 to 9.5 s); the room fills in about 5.9 min |

**People are slow to build.** Lot 57 measured 30 people at about 15 s on a desktop CPU. Each build is one synchronous
call: 0.29 s at LOD 2 and 0.71 s at LOD 1 at phone quality, 1.0 s at LOD 1 at high quality, and 4.6 s and 7 to 9.5 s
for a LOD 0 (Lot 57's plan, 14 October, desktop CPU). LOD 2 at high quality wasn't measured: **assumed** 0.4 s, the
phone figure scaled by the LOD 1 ratio.
- **Before the first frame,** behind the loading screen: the atlas eight (the 8 live people nearest the spawn) at LOD 2,
  then the filler atlas, rendered from their bodies (192 small renders), and at Ultra your avatar's LOD 0 (above).
- **After it, a time budget instead of a frame-time gate.** At most one build per frame, and a build may start only
  when the wall-clock time since the last build ended is at least twice the last build's own duration. Builds then
  take at most a third of the time at any frame rate, and no build waits for a fast frame. **The check and the build
  are at the same point in the frame:** the scheduler runs once a frame at the top of its update, before the render,
  and there it checks the gap and, if the gap is met and the queue has work, starts the build at once. (S3a's span
  bound depends on it: with the check at the frame's start and the build after the render, a correct rule would
  measure about 1.76 at Low at 2 fps and about 2.1 at 0.3 fps, by a frame-by-frame simulation.) The scheduler logs
  every frame's check, its time, the gap needed, the time since the last build ended and whether the queue had work,
  and every build (`builds()`, S3a). Under SwiftShader here,
  `PROJECT_OC_PROGRESS.md` records the game at about 2 fps on Low and about 0.3 fps on High and Ultra; the bar's page
  isn't built, so the plan **assumes** the same. At about 2 fps a 0.29 s build is followed by the next 2 frames later,
  and at 30 fps 18 frames later: either way at least 0.58 s of ordinary frames runs between two 0.29 s builds. At
  about 0.3 fps every frame (3.3 s) is longer than twice any build (2.0 s at most), so the gap never binds and a build
  lands on every frame.
- **The order:** every live person not yet built, at LOD 2, nearest the camera first; then the LOD 1 builds for the
  casters, so that every caster casts with a LOD 1 body (HD's 5 and Ultra's 19 sun casters besides your avatar, and at
  Ultra the people at the pool tables' 16 slots), nearest first; then the LOD 1 builds for the drawn LOD 1 count,
  nearest first (re-sorted as the camera moves; a caster already built counts); then the 6 spare bodies for the
  fillers' hand-over. Tapping a person puts their LOD 1 at the front. No LOD 0 is ever queued (see "Who is at which
  LOD"). The fill table counts the casters' LOD 1 builds at their most, as if none of them were in the drawn LOD 1
  count.
- **What you see meanwhile.** Everyone not yet built is drawn as a card from the filler atlas, in the cards' instanced
  mesh, posed by what they're doing, so the room reads at its crowd from the first frame. A card becomes a body on the
  frame its build lands; up close that's a visible change, and S3a's log records each one.
- **How long the room takes to fill** from the first frame, with the desktop CPU's build times (at 30 fps each build
  plus twice its time, plus the frame it lands in):

  | | Builds after the first frame | Building time | Full at 30 fps | Full under SwiftShader here (assumed rates) |
  | --- | --- | --- | --- | --- |
  | Low (cap 36) | 28 at LOD 2, 7 at LOD 1, 6 spares | 14.8 s | about 46 s | about 1 min, at about 2 fps |
  | HD (cap 70) | 62 at LOD 2, 22 at LOD 1 (the 17 drawn and up to 5 casters), 6 spares | 49.2 s (LOD 2 assumed) | about 2.5 min | about 5.8 min, at about 0.3 fps: 90 frames of 3.3 s plus 49 s of builds |
  | Ultra (cap 100) | 92 at LOD 2, 76 at LOD 1 (the 41 drawn, up to 19 sun casters and up to 16 pool-slot people), 6 spares | 115.2 s (LOD 2 assumed) | about 5.9 min | about 11.5 min, at about 0.3 fps: 174 × 3.3 s plus 115 s |

  At about 2 fps each wait rounds up to whole frames of about 0.5 s; at about 0.3 fps the fill is one build a frame,
  the frames plus the builds. A frame-by-frame simulation of the rule agrees: 45 s, 2.5 min and 5.8 min at 30 fps, 58 s
  for Low at 2 fps, and 5.8 and 11.5 min for HD and Ultra at 0.3 fps. Without the casters' LOD 1 builds (round 6's
  queue) HD and Ultra were 2.3 and 4.1 min at 30 fps. The SwiftShader column leaves out the 3 slow
  warm-up frames after the load, which compile the shaders (`PROJECT_OC_PROGRESS.md` records 108 s for the first three
  frames after a switch on High and 271 s on Ultra, at 640 × 360); each of them lands a build too, and they'd add up to
  about 2 min at HD and 4.5 min at Ultra here. S3a logs them and times nothing in them. A phone builds more slowly, by an amount nobody
  has measured, and its fill time grows with it. These are estimates from the build times; S3a logs the real ones.
- **A change of graphics** (any switch between Low, HD and Ultra). The pause sheet shows "Switching to HD…" (or Low,
  or Ultra), painted first, with the game paused behind it. Behind it, in this order:
  1. **The live count moves to the new cap** (Low 36, HD 70, Ultra 100) on the switch frame, so "the live count never
     passes the preset's cap" holds from that frame on.
     - **Going down** (Ultra to HD or Low, HD to Low), the live people over the new cap are **held** (see "Fillers": a
       card with no simulation that keeps its identity). First the staff over the new preset's drawn staff (Low draws
       at most 5) go off shift, their jobs re-queued to the others. Then guests, by units, farthest from the camera
       first (from the overhead's target in overhead): a table with all its live guests (booth, high-top or patio
       table; a table is never split), or one person on a stool or a standing spot; someone walking is held at the slot
       they're walking to, and the sheet hides the move. Standing people and regulars are held like anyone else. Never
       held: the person you're talking to, anyone in an interaction with you, and your party (your group and the other
       players in your game): at most 9 people, well under every cap. When the next unit is larger than what's left
       over the cap, only that many of its guests are held, from its seats farthest from the camera (a held guest can
       sit at a live table, as a card, until they come back; held guests aren't fillers, so no table mixes fillers and
       live people), so the live count lands on the cap exactly.
     - **Going up** (Low to HD or Ultra, HD to Ultra), held guests come back as themselves first, then fillers become
       live walk-ins in their slots, nearest the camera first, a whole unit at a time, until the live count reaches the
       new cap or nobody is left; the staff plan adds staff back to its count for the share. If the last unit
       overshoots, the going-down rule holds the excess. All of this happens behind the sheet, before the switch frame
       is drawn. Each new live person is drawn as a card and queued.
     - So straight after a switch `people().live` is the new cap, or every guest in the room if there are fewer; at the
       poses (111 to 130 guests) it's the cap, whatever order the presets come in on one page.
  2. **Bodies at the new quality,** when the people quality changes (Low to or from HD or Ultra: the people builder's
     `'phone'` and `'high'`), which leaves every body at the wrong quality. Synchronously: your avatar at LOD 1 at the
     new quality (0.71 s or 1.0 s); a new atlas eight (the 8 live people nearest the camera, after step 1) at LOD 2
     (2.3 s at phone quality, 3.2 s at high); the filler atlas rendered again from them, in the new mode's look and at
     its size (192 small renders, toon-styled first at Low); and, going to Ultra, your avatar's LOD 0 (7 to 9.5 s). On
     a desktop CPU that's about 3.0 s to Low, 4.2 s to HD and 11 to 14 s to Ultra. Every other live body and the 6
     spares are disposed and queued at the new quality, and each of those live people is drawn as a card from the new
     atlas until their body lands. No body of the old quality is drawn after the switch.
  3. **The queue** runs on the same time budget and in the same order as after the first frame. From Low that's the
     fill table's builds exactly (to HD: 62 at LOD 2, the 34 people brought in at step 1 among them, 22 at LOD 1 and 6
     spares; to Ultra: 92, 76 and 6), and to Low from either it's Low's (28, 7 and 6), so the room refills in the fill
     table's times: about 46 s at Low, 2.5 min at HD and 5.9 min at Ultra at 30 fps.

  Between HD and Ultra the people quality is the same, so no body is rebuilt and the atlas is kept. Going up, the 30
  people brought in are queued at LOD 2, and Ultra's extra LOD 1 bodies join the queue: 24 more drawn, up to 14 more
  sun casters and up to 16 pool-slot people, at most 54 (about 3.3 min at 30 fps by the same arithmetic: 30 × 1.2 s and
  54 × 3.0 s); your avatar's LOD 0 is built behind "Preparing Ultra…" if it doesn't exist yet (see "Who is at which
  LOD"). Going down, 30 are held, and the LOD 1 bodies past HD's count are
  kept and set to LOD 2. `fastForward()`, `pose()` and `buildAll()` count a body at the other quality as pending and rebuild it
  synchronously, so a budget pose reached through `setQuality` measures every body at its preset's own quality (a
  high-quality LOD 1 is 11.6k, never a 7.5k phone one). `builds()` logs each rebuild with its quality and its reason,
  `switch`.
- **The test hooks don't wait.** `fastForward(min)` and `pose(name)` first build every pending body synchronously, at
  the level each needs, up to the live cap; `buildAll()` does only that. So S3a's and S3b's budget poses measure the
  full room in the test harness, and the build log (S3a) is a separate run with no fast-forward.
- **That limits how often a build lands, not how long it takes:** each is still a stalled frame of 0.29 s or more on a
  desktop, and longer on a phone. Removing the stall needs a build in a worker, or a builder that yields between
  steps, in `people/`, which the bar doesn't edit before E0; it's an owner question (see "Owner questions").
- Leaving guests' bodies are reused for arrivals, with new colours and accessories where the builder allows.

## Honesty labels and checks

| Where | Text |
| --- | --- |
| Crowd chip | "Simulated crowd · Lively" (always visible on foot) |
| Chip, tapped | "Stoppage Time is a fictional sports bar. The crowd, the matches on the screens and the people here are simulated from the time of day and the day of the week. Nothing here is live, and nobody here is a real person or another player." |
| Every screen | A "SIMULATED" corner tag in every frame. Never "LIVE". |
| TV guide | "Fictional leagues · simulated matches · not live" |
| Menu | "You drove here, so your drinks are alcohol-free. On the house." |
| Tokens | "House tokens are part of the game. They can't be bought and have no cash value." |
| Saving | "Saved on this device only" |
| Destination card (in the game) | "Stoppage Time · fictional sports bar · simulated crowd" |
| Credit | "Map data: Overture Maps Foundation, derived from OpenStreetMap contributors (ODbL), with a few street records from TomTom (ODbL); Microsoft ML Buildings (ODbL); heights from USGS lidar; land cover from ESA WorldCover (CC BY 4.0); one location point from Overture places (CDLA Permissive 2.0)." TomTom is named because 23 of the slice's fetched segment records list it (its `licences`), and the slice's own `attribution` names it. The last two are this slice's: its land cover is CC BY 4.0, which requires the credit, and its `venue` point comes from Overture places. |

**Checks** (run in S1 and kept in every later phase):
1. **The real name.** It appears nowhere in `src/`, `src/data/anaheim/sportsbar-*.json` or the built page. The grep uses
   the lookup key from `tools/anaheim/venue.py` with case and punctuation folded. The tooling is the one place it may
   appear.
2. **Real sports names.** No team, league or channel name matches the blocklist.
3. **Honesty words.** Words are matched whole, with case folded, so "Lively" passes.
   - **Canvas and broadcast frames:** no "live" at all. The test wraps `fillText` and `strokeText` on every canvas
     before the page loads and records each string drawn: the channel canvases (score bug, banners, ticker, the
     SIMULATED tag), the boards, the signs and the menus drawn in canvas. No frame says "LIVE" in any case, and there's
     no allowlist here.
   - **UI strings:** "live" may appear only inside the two allowlisted negations, exactly "Nothing here is live" (the
     tapped chip; Lot 57's chip has the same sentence) and "not live" (the TV guide card). The test reads the page's
     text nodes, with every sheet and card opened, and the `aria-label`, `title`, `alt` and `placeholder` values.
     Attribute names and other attribute values aren't UI text, so `aria-live` and Lot 57's `data-c="live"` pass.
   - **Everywhere (canvas and UI):** no "real-time" or "people here now"; no odds words ("odds", "moneyline", "point
     spread", "over/under", "parlay", "wager", "sportsbook"); no whole-word "bet"; no currency signs ($, €, £, ¥) or
     "USD".
4. **No places file.** The built page doesn't contain the places file.
5. **The player's menu.** Every item is alcohol-free (a data check).

## Joining the game later

Like Lot 57's Phase 3, done in the game's workflow, which owns `Game.ts`. The exits and routes are S0-data's
(`src/data/anaheim/sportsbar-freeway-link.json`; the file is authoritative and was still being refined while this was
written):

| From | Exit (sign text from OSM) | Game ramp(s) | Ramp meets the street | Then | To the lot |
| --- | --- | --- | --- | --- | --- |
| I-5 North (path 0) | Disney Way / Katella Avenue | 124 | Anaheim Way, 365.5 m down the ramp, at (-6452.1, -9098.5) | North-west on Anaheim Way through the East Katella Avenue signals, right onto South Claudina Way, north about 116 m past the front, left into the courtyard driveway | 352 m (0.22 mi) |
| I-5 South (path 1) | Katella Avenue / Orangewood Avenue | 791, 573 | East Katella Avenue at Manchester Avenue, 215.4 m along, at (-6867.1, -9224.5) | Manchester Avenue briefly, east on East Katella Avenue through the Manchester and Anaheim Way signals, Anaheim Way, then South Claudina Way as above | 545 m (0.34 mi) |

The file also lists farther exits, with routes from 1.1 to 3.1 km: Anaheim Boulevard / Disney Way, Gene Autry Way (both
directions), Harbor Boulevard, and Ball Road / Harbor Boulevard. Each route ends on the courtyard aisle at
(-6613.2, -9374.9).

1. **J1: a fade.**
   - "Stoppage Time" becomes a navigation destination; the I-5 North exit is the default.
   - About 80 m before ramp 124 meets Anaheim Way, or on a tap of the prompt on any listed ramp, the screen fades and
     you're parked in your stall.
   - The toast says: "Drove Anaheim Way to Stoppage Time · street driving isn't built yet."
   - Get out, Drive, the saved parked car and the return to an on-ramp are Lot 57's Phase 3a code. The destination comes
     from the `VenueDef`.
2. **J2: drive it.** The 352 m from ramp 124's terminal, on the real geometry, through the Katella signals, then
   Claudina Way and into the lot. It's a short surface-street slice in the OC streets work, next to Lot 57's 804 m.
3. **J1 check.** From Free Drive on the I-5 North, `navigateTo('Stoppage Time')` arrives parked. Then:
   - get out, walk in, order, walk back;
   - drive, and end up on a freeway with no errors.

   Lot 57's hand-off still passes.

## Roadmap only

None of these exist, and none will be claimed:
- Multiplayer: other real people in the bar, chat, voice, friends.
- Real matches, real scores, real schedules, live occupancy or real events, from any source.
- Partnerships with, or branding from, the real bar or any real venue. Using the real name needs the owner's
  confirmation of ownership or permission, in writing, recorded in `PROJECT_OC_DECISIONS.md`. The swap is then one
  constant plus the sign art.
- Betting, odds, or anything bought with real money.
- Romance or dating.
- Arrange mode: moving the bar's tables and booths in overhead view, saved per device. It's natural for the build
  camera, but it's later.
- Careers, a staff job for the player, or running the bar.
- Photoreal people, voice acting, motion capture.

## Phases

Each phase works like Lot 57's:
- **It ends with its checks passing** in Playwright (headless Chromium, SwiftShader, one process at a time; nine
  workflows share this machine).
- **Screenshots** go in `tests/out/sportsbar/`, and every one cited is looked at.
- **`npx tsc --noEmit`** must pass.
- **Results** are logged in `PROJECT_OC_PROGRESS.md`. Nothing is marked done on trust.

**Order.** Decision 12 puts the bar next after Lot 57. S1 needs only what Lot 57's P1a builds (the venue, the avatar,
controls, collisions and hooks), so it starts once P1a is committed, from the latest `claude/onfoot` commit merged into
`claude/sports-bar`. S2a, S3a and S3b use P1b and P1c if they've landed (see the module map). S4's Low needs the Retro
module from `claude/modes` merged in.

### S0: plan and data (done in Phase 0)

- **Deliverables.**
  - This plan.
  - S0-data: the bar's slice, the derived lot, the freeway link and the README section in `tools/anaheim/`.
- **Checks.** S0-data's own (Lot 57's outputs byte-identical; the spot checks; the name grep) and this plan's review.

### S1: the venue and the avatar in it (done, 2026-11-02; see PROJECT_OC_PROGRESS.md)

- **Brief.**
  - **First, the re-measure.** Before writing any code, the S1 builder re-reads Lot 57's code at the latest
    `claude/onfoot` commit merged into `claude/sports-bar` (or the `tsu-foot` worktree, if it's still uncommitted) and
    re-measures every row of "Lot 57's numbers, as measured" (L1 to L21), the contracts table (the internals in its
    `people/` row included) and the Retro module's API. Each row that moved is updated in this plan with the new value
    and the commit and date it was measured at,
    and so is every place that cites it: the module map, the costs, the sums (re-run), the fallbacks and these checks;
    if L12 moved, `tools/anaheim/sportsbar_zones.py`'s grid model follows it and is re-run, and the people builder's
    costs are re-measured with `stats()` on a person built at each level. The changes are logged in
    `PROJECT_OC_PROGRESS.md`. If a contract itself broke (a signature or a promise the bar
    relies on), the builder adapts the bar's wrapper (`BarPlayer`, `BarInput`, `BarHud`, `venues/sportsbar/lot.ts`)
    and says so in the plan before building on it.
  - **The page.** `src/onfoot/sportsbar.html` with its own Vite config (`src/onfoot/vite.sportsbar.config.ts`), so
    neither the game's config nor Lot 57's changes. The config writes `dist/sportsbar/sportsbar.html`.
  - **The engine facade.** `src/onfoot/engine/`, exactly as the module map says:
    - re-exports of Lot 57's modules (never of `data.ts`, `coords.ts` or `main.ts`);
    - the new `schedule.ts`, `frame.ts`, `streets.ts` and `overhead.ts`;
    - the bar's `BarPlayer`, `BarInput`, `BarHud`, `lot.ts`, `mats.ts`, `visibility.ts` and the marked `PRESET` copy in
      `venues/sportsbar/`.

    No edits to `lot57/`, `main.ts`, `index.html` or `people/`.
  - **The venue def.** `venues/sportsbar/def.ts` and `brand.ts` (`BAR_NAME`).
  - **The frame.** Computed from building 61 and checked against the table under "The building frame".
  - **The streets and buildings** from `sportsbar-slice.json`, with building 61 kept as massing and our unit carved
    from it. The other units are generic, with no names.
  - **Our facade, sign and blade sign.** The patio. The courtyard stalls and your stall.
  - **The front,** as in "The front": the walk, the kerb ramp, the planters, the bike rack, and aisle 416 redrawn at
    4.5 m, one-way, with the mapped 416 dropped from the street build.
  - **Our street trees,** the 10 under "Site plan", in up to 4 instanced meshes, from `def.trees`.
  - **The interior,** every fixture placed from the `objects` and `screens` data:
    - the bar (its 12.8 m counter, the lane, the back bar, the staff flap and its gate), booths, high-tops and window
      rails;
    - the pool tables, dartboards and shuffleboard, static for now;
    - the TV wall and screens, showing a still "SIMULATED" test card;
    - the restroom and kitchen doors and the pass;
    - the jukebox and water station.
  - **The doors.** The front door opens as you approach; the patio door too.
  - **Closed hours:** locked, dark, and the blade sign reads "Closed · opens …".
  - **Your driver as the avatar,** spawned by your car's driver door (see "Where the page starts you"). Walking, tap to
    go and Sit on every seat.
  - **The visibility rule** for cars and streets (`venues/sportsbar/visibility.ts`; see "Inside, outside and
    overhead"): `parked.near` by state, your car and its stand-in, the casting rule (the same casters in the sun's map
    in every state), the shadow mechanics under "Shadows in three.js 0.160.1" (the maps drawn once a frame, your
    avatar's hidden casters and the per-light members), and `engine/streets.ts` building the near and far street sets,
    both drawn in every state, with the motorway widths, the bridge rule and the pier rule (the module map's `data.ts`
    row). S3a adds the people rules and the pool spots' members.
  - **The handoff note** to Lot 57's owners, in `PROJECT_OC_HANDOFF.md` (open item O28): in three.js 0.160.1 a mesh on
    layer 1 casts into no map, so Lot 57's first-person body casts no shadow (and nor does its LOD 1 kept on layer 1
    under a LOD 0), and at Ultra its shadow maps are drawn twice a frame, once more in GTAO's normal pass, unless
    `shadowMap.autoUpdate` is managed; with the bar's two remedies.
  - **The three cameras,** the overhead with wall cutaway.
  - **Collisions and the walk grid**, with the 0.15 m slab, the raised front walk, its ramp and the patio (its layout
    as under "The patio's layout"). The walls are 0.25 m thick, and the party wall is 0.2 m. The grid's region is
    painted over the walls and the patio fence, to 0.5 m past their inner faces, and the lane and the flap are left out
    of it (see "The bartenders' lane path").
  - **The bartenders' lane path** (`def.staffPath`) and the code that moves a body along it (`venues/sportsbar/staff.ts`),
    tested with a stand-in body: S2a and S3a put bartenders on it.
  - **The edge** is the lot, the front walk, the patio and the interior. Past it, a quiet wall and Lot 57's toast.
  - **The chip** (level from the schedule; no people yet), the clock and the credit.
  - **Test hooks** on `window.__onfoot`:
    - `setClock(day, hour)` and `setQuality('low' | 'high' | 'ultra')` (`'high'` is HD). The hour is calendar time, 0 to 23.99, as on
      Lot 57's page; the engine maps 00:00 to 02:00 to the previous business day;
    - `stats()`, with `pass` and `frame` as in the budgets, and `maps`: each shadow map's calls and triangles, from one
      render with only that light's map updating, less the pass;
    - `go(x, z)` and `tap(x, z)`, in game coordinates;
    - `act()`, `view(mode)` and `frames`;
    - `frame()`, the building frame's O, A and B;
    - `layout()`, the front's and the patio's polygons, aisle 416's drawn ribbon, the trees and the lane path, in frame
      coordinates;
    - `pose(name)`, one of the budget poses; `vis()`, the visibility state, what it drew (parked near, your car,
      street sets, and from S3a the people by draw mode) and what casts into the sun's map;
    - Lot 57's other hooks, with the same signatures: `look`, `walk`, `sim`, `pos`, `colliders`, `region`, `seats`,
      `randomFree`, `render`, `freeze`, `reducedMotion`, `bobRange`, `camera`, `toast`, `hint`, `hud`, `tapScreen`,
      `actions`, `clock`, `liveClock`, `yourCar` and `breakdown`.
- **Checks.**
  - Boots with no console errors.
  - The frame matches the building-frame table to 0.1 m. The bar's point lands inside our unit.
  - 1,000 random walks through the hooks never end inside a collider or cross a wall, the patio fence or the party
    wall.
  - Tap to go reaches every one of the 91 seats. Sit and stand work on each kind.
  - **Walking on the real grid.** `tools/anaheim/sportsbar_zones.py`'s walk test, run on the built colliders and
    Lot 57's grid at the page's own offset, which applies every one of L12's conditions (the four-neighbour rule
    included) to the region as painted: from just inside the front door, every seat's and spot's stand point has a
    reachable free cell within 0.6 m, H is reached, and no reachable cell lies in the lane or the flap. A body moved
    along the lane path from end to end, through the flap to H, never comes within 0.3 m of a collider other than the
    gate, and the player walking at the gate, the counter's ends and the flap never gets into the lane.
  - Closed hours: the door is locked; the lot is walkable.
  - **The front fits.** From `layout()`, none of these overlaps aisle 416's drawn ribbon, and each is at least 0.4 m
    from it: the front walk, the door ramp and its flares, the bike rack with its bikes, the planters, the patio and
    its fence. The ribbon is at least 3.5 m from building 61.
  - **Every interior zone** in the "Inside" table, and every slot, lies inside the walls' inner faces, and every patio
    zone and seat ("The patio's layout") inside the patio fence's inner faces.
  - **Nothing overlaps.** No two zones overlap. No two slots overlap, and no slot or object collider lies in another
    zone; a zone's own slots and colliders are exempt from it.
    - **The circles are radii.** A seat is a circle of radius 0.45 m; a standing, staff or player spot is a circle of
      radius 0.3 m, as the player's body is (Lot 57's `RADIUS`, L12). Touching is allowed; overlapping by more than 1 mm
      isn't.
    - **Slots of one object** are exempt from each other only where one piece of furniture spaces them: the booth run's
      seats (two to a bench, and neighbouring booths' benches back to back on one backrest), one high-top's four
      stools and one patio bench table's four seats. Other slots of one object aren't: the bar's stools, standing gaps and
      pick-up must clear each other.
    - The shuffleboard's thrower spot clears the south window rail's first stool (1.59 m apart, centre to centre).
    - `tools/anaheim/sportsbar_zones.py` runs the same test on the plan's numbers; S1 runs it on the built `objects`
      data.
  - **The honesty checks** (above): the real name, the honesty words (check 3, on the chip, the test card and every
    sheet), the places file, the credit visible.
  - **No Lot 57 data.** The bar's built page contains no part of Lot 57's `slice.json`. A search of
    `dist/sportsbar/sportsbar.html` finds neither that slice's `what` text ("Anaheim stadium-district slice") nor the
    first 16 numbers of its first segment's encoded points, written as the build writes them: comma-separated, no
    spaces (`-61996,-101450,87,163,…`). The build embeds JSON as a string (`json: { stringify: true }`), so both
    searches are plain text. It does find the bar slice's own `what` text.
  - **The scene budgets without people or items.** At every budget pose (`door`, `tv-east`, `stall`, `patio`, `overhead`), under
    the poses' conditions (Saturday 21:00, week 43, the fill seed 621, 844 × 390 and the portrait pair), at Low, HD and
    Ultra: `stats().pass`, less your avatar's own body (which the row leaves out with the other people, and which
    `breakdown()` names), is within the "Without people or items" row of that state's column; your avatar's body is
    within its own place in the people row (a LOD 1, or at Ultra in third person the LOD 0's 20 calls and 210k, plus a
    hidden LOD 1's empty call). `breakdown()` is logged, grouped as the venue, the near streets, the far streets, the
    trees, the sky, your avatar, `your-car` and its stand-in, and `parked-*`. The bar's `breakdown()` counts only what's drawn: it skips objects hidden by `visible` on themselves
    or an ancestor (your car or its stand-in, an instanced mesh with no instances) and applies three.js's frustum test
    as the renderer does (none for a mesh with `frustumCulled = false`), and counts a hidden caster as 1 call and 0
    triangles, so its total agrees with `stats().pass` within 1% at every pose. `stats().maps` is logged at every pose:
    at HD and Ultra the sun's map is within its row of the sums less the items and the people other than your avatar
    (5 at HD, 19 at Ultra), and at Ultra each pool
    spot's map draws only its table and lamp, every other caster an empty call.
  - **The street sets.** The built near set holds exactly the features `tools/anaheim/sportsbar_sets.py` lists as near
    (60 street pieces, 8 buildings, 33 infrastructure shapes, 39 points (S1, with the computed frame), no land use or water; the I-5's northbound
    560 and 362 and southbound 222, 358 and 438, Katella 136, Anaheim Way 137, the railway's 141 and buildings 24, 26
    and 411 among them), and the far set the rest (554, 417, 172 and 497, and all 67 land-use and 18 water areas). The
    near batches come to at most 14 calls at Low and HD and 15 at Ultra, the far set's simple batches to 4, and all the
    streets within their row. The light streams' instances lie only on the five near carriageway pieces, at their
    drawn height.
  - **The I-5 is drawn.** In the built near set, each of the I-5's five near carriageway pieces (560, 362,
    222, 358, 438) and seven near links (360, 361, 365, 424, 425, 561, 562) is drawn with nonzero area, 14 m and 8 m
    wide. Over every `br` span the piece is at the deck's 7.6 m, with a pier every 28 m except where a pier's footprint
    would meet a ribbon drawn beneath the deck; no built pier meets a drawn ribbon, and the number left out is the one
    `sportsbar_sets.py` prints (33 on this slice, 19 of them near). Every connector has one drawn height; no `tn` span is drawn; and the Katella bridge
    polygon (infra 92) is a slab from 6.5 to 7.55 m, under the decks' tops and undersides. Every crossing without a
    junction clears 5.5 m or is in a tunnel span, as `sportsbar_sets.py` reports.
  - **The trees.** 10 trees (6 palms, 4 shade trees) at the script's spots, each in the near set, at least 1.0 m from
    every road and aisle edge and 1.5 m from every power pole, in at most 4 calls and within the trees' row.
  - **The cars as measured.** `your-car` is 62.2k triangles at Low and 118.3k at HD and Ultra for the default car
    (±2%), and never over 65.6k and 121.1k for any of the four. At each pose, `parked-*` is `near` × at most 2.88k at
    Low and HD, or 5.60k at Ultra, plus the stand-ins × 152, in at most 25 calls, with `near` as the visibility table
    says for that state. Switching between HD and Ultra rebuilds the parked cars at the other quality with the same
    cars in the same stalls (same count, kinds and colours).
  - **The visibility states.** Walking in and out of both doors switches the state on the crossing frame (`vis()`).
    - **Nothing in the street world changes at a door.** On both sides of each door, `vis()` lists the same street
      batches and the same 4 tree meshes as drawn, with the same instance counts, at every preset. That's the whole
      street world, so nothing in it can appear or vanish at a crossing: the I-5's two carriageways, Katella, Anaheim
      Way, Claudina Way, the railway and buildings 24, 26 and 411 included.
    - **No shadow changes at a door.** At HD and Ultra, `vis()` on both sides of each door lists the same casters
      into the sun's map (the venue's batches, the street batches, the trees, the parked cars, your car, the item
      meshes and the same people), differing only where a listed swap changes an object's own body. Whenever your
      avatar's LOD 0 shows, its caster is its hidden `lod1` and no LOD 0 mesh casts.
  - **Your avatar's shadow.** At HD and Ultra, in first and in third person: the shadow is in screenshots outside
    (noon, the sun behind the camera, in the lot and on the front walk), and at every pose, inside included, `stats().maps`
    counts your avatar's caster in the sun's map: its triangles drop by that caster's own when the test turns its
    `castShadow` off for one frame (`vis()` names the caster). In first person, and under the LOD 0, the caster draws
    nothing in the pass (`breakdown()`: 1 call, 0 triangles).
  - **The maps are drawn once a frame.** At HD and Ultra, at every pose, one frame's `stats().frame` equals the pass,
    each map once (`stats().maps`), GTAO's normal pass at Ultra and the post, within 1%.
    - **What may change is level of detail, and it's listed.** `vis()` on the two sides differs only in `parked.near`
      (stand-ins to detailed models), your car (its stand-in to the full car at Low and HD) and, from S3a, people
      (cards to meshes, and their LODs). Those are swaps of objects drawn on both sides, never an object appearing or
      vanishing, so they don't fail the check; any other difference does. Your stall, by the routes' end at about frame
      (14, 39), lies just inside the front half-plane, at a grazing angle past the north-east corner, so the arm's
      north wall hides it from almost all of the room.
    - **Screenshots** on both sides of each door (inside looking out through the glazing, and outside 0.5 m past the
      door at the same yaw and pitch; 1280 × 720, noon and Saturday 21:00, at each preset) are looked at for the listed
      swaps and for shadows that stay put, and each is logged.
  - **Lot 57 is unaffected.** Its page still builds, and its checks pass unchanged.
- **Screenshots.**
  - 1280 × 720, 844 × 390 and 390 × 844.
  - Noon and Saturday 21:00.
  - First person from the door (the `door` pose), at the bar, toward the TV wall, and at the pool tables.
  - The spawn: first person by your car's door, at noon and at Saturday 21:00.
  - Third person on the patio.
  - Overhead with the walls cut away.
  - The exterior from the lot at night.
  - Added in S1's repair (1280 × 720, HD, noon and Saturday 21:00): the darts from behind the oche, the neon over
    the restroom doors, the chalk centre circle from above, the ceiling looking up the room, and the I-5 from the
    patio rail (also at 844 × 390 on Low).
- **Look at them:** does it read as a believable neighbourhood sports bar in a SoCal strip, not a grey box?

### S2a: needs, objects, ordering and the screens (done, committed 2026-11-09 after repair; see PROJECT_OC_PROGRESS.md)

- **Brief.**
  - **`engine/sim/`:** needs, moods and moodlets, personality (with the trait scalings), the smart-object catalogue and
    adverts, reservations, the action queue, held items (instanced, with `frustumCulled = false`: see "Held items,
    table items and game pieces").
  - **The player's UI:** the needs strip and panel, the mood face, the queue icons, the radial menu for objects.
  - **Ordering:** at the counter, and table service with one bartender (on the lane path) and one server as scripted
    staff (full staff in S3a). Our menu, eating and drinking.
  - **The screens:** the TV system (leagues, the schedule's slots, the featured match and `gameNight`, match models,
    broadcast canvases, highlights, the guide card, "Pick a side").
  - **Watching** for fun.
  - **The jukebox and the water station.**
  - **The dance spot during `gameNight`** (the player only, in S2a).
  - **Tokens and saving.**
  - **The pool table, the dartboards and the shuffleboard** stay static props in S2a: S2b makes them playable.
  - **New animation clips** on the people builder's rig: drink, eat, dance ×3, cheer, groan, clap. S2b adds the game
    clips on the same layer.
    - They're in `engine/sim/clips.ts`, as the external pose layer in "Who changes `src/onfoot/people/`". `people/`
      isn't edited.
    - The layer offers `clips.play(person, name)` and an upper-body overlay, so a seated person can cheer.
    - At E0 they become new `AnimName`s in `people/anim.ts`.
    - If a clip can't be made to look right, ship the rest and write the clip up in `PROJECT_OC_HANDOFF.md` for the
      design review queue.
  - **Hooks:** `needs()`, `setNeeds()`, `setTraits(traits)` (the player's traits, for tests), `mood()`,
    `use(objectId, action)`, `queue()`, `tv()` (fixtures, scores, events, the featured match and `gameNight`),
    `setWeek(n)`, `setTimeScale(k)`, `fastForward(min)`, `tokens()`.
- **Checks.**
  - Needs decay at the table's rates: fast-forward 10 sim minutes, and every need is within ±1 of the formula, at
    outgoing 0, 0.5 and 1 for social, each set with `setTraits({ outgoing })` before its run. A unit test of
    `engine/sim`'s decay, with the traits as its input, checks the same rates without the page.
  - **Items.** Everything the player holds, orders or leaves as an empty is an instance in the six item meshes:
    `breakdown()` shows no other new mesh, and each model's triangles per instance are within its row (see "Held
    items, table items and game pieces").
  - Mood follows its formula: at full needs and no moodlets, `mood()` reads 80 (Happy); at the seeded average it reads
    within 1 of `20 + 0.6 × the weighted average`.
  - The clip layer leaves `people/` untouched (`git diff` on it is empty), and each clip plays on a person built at
    each LOD.
  - Each action works end to end through the hooks, with the needs moving the right way:
    - order a drink: wait, hold, sips raise thirst;
    - order food at a table: a server comes, the food arrives, eating raises hunger;
    - watching raises fun, by ×1.6 only while the featured match is in play on the watched screen;
    - the jukebox and water;
    - Dance is offered only during `gameNight`: not on Friday at 20:24 or Thursday at 21:00; offered on Friday at 20:26,
      Saturday at 21:00 and Saturday at 01:59 (Friday's game night).
  - **The featured match.** `tv()` gives exactly one featured fixture a day, with the slot, channel, kick-off and final
    whistle in "The featured match", and none on Tuesday. `tv.featuredFactor` is 1.25 only inside that day's window.
    Other fixtures on the big screen aren't featured.
  - **Highlights** show the previous match day's goals on Tuesday and before a day's first final whistle, under its
    name.
  - The same clock gives the same fixtures and scores twice. Honesty check 3 passes on every screen frame: each has
    "SIMULATED", and none has "live" in any case.
  - The menu: alcohol-free for the player, no prices. The blocklist test passes.
  - Saving round-trips, and the page works with storage blocked.
- **As built (S2a, 2026-11-08), where the build chose within or beside the brief:**
  - The three channels' pictures are cells of one canvas texture (one per channel would be three textures and, with the
    screens grouped by channel, three or four draw calls); the twelve screens are one mesh, one draw call, and the
    venue's still test card's batch is hidden in its place. Low 512 x 288 a channel at 8 Hz, HD 1024 x 576 at 15 Hz,
    Ultra 1024 x 576 at 30 Hz, as planned.
  - Ordering is an overlay: placing an order ends the queue's action, and the order carries on by itself (the drink at
    the counter in 4 to 8 s; food and table service brought by the server wherever you are). Table service: the server
    sets off so as to arrive 30 + 60 x the crowd share seconds after the call (30 to 90 s; one server in S2a), the walk
    being the server's path on the walk grid over the server's pace.
  - **One menu at a time (S2a's repair).** Only one order is ever choosing: an order at the counter that needs the menu
    waits in the queue (its icon stays) while another menu is open, and opens its own when that one is answered; a
    server who arrives while a menu is open waits beside you. A picked item answers the open menu only if it's of that
    menu's kind; "Not now" drops the order that menu was opened for, and only it; a menu sheet closed without an answer
    drops its order, and an order left choosing with no menu open is dropped the same frame, so `notHolding` can't stay
    false for the rest of a visit. An empty in your hand doesn't count as holding: it's set down when the next item
    arrives, and with no table within 3 m you're told once where it can go.
  - **Sips (S2a's repair):** a tap on Sip does nothing while a sip's 2.4 s clip plays, so a drink can't go in one go;
    the empty goes down only after the last sip's clip.
  - **Reservations** hold for the walk there (its path at walking pace) plus 10 s, as planned; yours, lapsing while you
    still walk (a time scale outruns the walk), is renewed for the rest of the walk if the slot is still free.
  - **The Cheer button** shows for 8 s after any moment, as planned: a goal, a big chance, a touchdown, a field goal, a
    big play or a final whistle (S2a first showed it only for goals and touchdowns).
  - **A set clock or a fast-forward** takes the toasts and captions down; a toast or caption raised during a
    fast-forward stays only if its time hasn't run out in sim time by the jump's end.
  - **The radial menu** is kept below the needs strip and above the map credit (at 844 x 390 the big screen's opened
    over the strip).
  - A drink is sipped (+7 thirst, 6 sips); food is eaten at +10 hunger a minute until its total is eaten (wings 50,
    fries 55, the burger 60: the "basket +35 to +60"), the bite clip marking the beats. The wings are one item with the
    three flavours in its note. Water from the bar is +30, the station's +20.
  - The jukebox's use spot is its own, in front of it at frame (32.0, 1.75), not a layout slot (the layout's slot counts
    and S1's zone checks don't change).
  - Sim time: a set clock stays where it was set on screen, and sim time (the needs and the matches) runs on from it at
    1x or the time scale, with fast-forward adding to it; setting the clock resets it. With the device's clock, sim
    time is the device's plus what the time scale and fast-forward added.
  - Staff: two people in our uniform built at LOD 1, the bartender on the lane path and a server on the walk grid, and
    their own work pose (`wipe`) beside the plan's eight guest clips. Inside the unit they don't cast, as the casting
    rule says.
  - Tonight's three draws from twelve goals (the plan's ten examples plus "Dance on a game night" and "Pick a song");
    S2a can complete four of them (your favourite ordered, a match watched to the final whistle, a dance, a song). The
    player's favourites are seeded per device and saved. "A match watched to the final whistle" takes the watched
    screen's channel just before the whistle: at the whistle's own minute the big screen, and the screens that follow
    it, have already turned to highlights (S2a's first build checked after the switch, so it could never complete on
    them).
  - **Sim time across a set clock (S2a's repair):** setting the clock always restarts sim time from it, even at the
    same reading, and every timer that counts in absolute sim time (the next sip, an order's wait, an action's start, a
    dance, the reservations, the moodlets' fading, the nudges' spacing) keeps its time left across the jump.
  - **The checks the repair added** (`tests/sportsbar-s2a.mjs`, 22 in its `checks` group; `tests/sportsbar-sim.mjs`,
    32): Order a drink then Order food at the counter (one menu at a time, an item of the wrong kind ignored, both
    delivered, both offered again after); Not now on each menu and a menu closed unanswered (only that order dropped,
    nothing left choosing); twelve Sip taps give one sip, the next only after 2.4 sim s, and the sips go on with the
    clock set back; "watch a match to the final whistle" completed on the big screen and on a patio screen that follows
    it (+5 tokens); the low-need nudge toast, and no toast or caption after a set clock; the heaters' +2 at night
    within 2.5 m only; in the shots, the 844 x 390 dance with no stale message and the big screen's radial below the
    strip; in the unit test, the schedule (no pairing twice a day, no team in two slots running, no featured pairing
    repeated from the day before, over 26 weeks), its determinism, and `eventsBetween`'s order and reused buffer.
  - Not built in S2a: the audio, the Watch camera drift, the autonomy setting (S3a's utility AI) and the first-visit
    "Tap people and things" hint.
- **Screenshots.**
  - The needs panel open (390 × 844, 844 × 390).
  - The radial menu on the bar, ordering, and holding a drink in first person.
  - The TV wall with the featured match and a GOAL banner, and the guide card. The shot is taken at the featured
    match's first goal, found from `tv()`'s events for Saturday of week 43, not at a fixed time. (Since the repair's
    round-robin, week 43's Saturday featured match ends 0-0, simulated; the shot takes the next week whose has a goal,
    and the suite says which.)
  - A `gameNight` dance at 1280 × 720, Saturday 21:00.

### S2b: the games (done, committed 2026-11-09 after repair; see PROJECT_OC_PROGRESS.md)

- **Brief.**
  - **Playable pool, darts and shuffleboard** against the scripted house opponent: the physics, the rules, the
    controls, and the house opponent's shot selection and aim error, as under "The games".
  - **The game cameras** (`venues/sportsbar/gamecams.ts`): above the table, behind the oche, behind the puck.
  - **Results:** the winner's moodlet (scaled by competitive), tokens, and "Lost a close one".
  - **Clips:** pool stance and shot, dart throw, shuffleboard slide, on S2a's clip layer, with `people/` still
    untouched.
  - **The pieces** are the instanced ball, band, stick and disc meshes (see "Held items, table items and game
    pieces"), their matrices set from the physics each frame.
  - **Hooks:** `game(id)` (the state of a table or board), `shoot(id, params)` for scripted shots.
- **Checks.**
  - A pool game, a darts game and a shuffleboard game each complete with a winner, the moodlets and the tokens.
  - With all three games set up, `breakdown()` shows the pieces in the items row's meshes, with no other new calls.
  - Pool physics: energy never grows, no ball ever leaves the table, and 500 random breaks all settle in under 20 s.
  - The house opponent's pool shots: in 200 seeded racks, every chosen shot passes the clear-path test and has a cut
    under 70°, or it's a safety.
  - Darts: 301 straight out, and a throw past zero busts.
  - Shuffleboard: a puck released at 3.0 m/s stops 6.55 m ± 0.05 m away.
  - The game cameras return to the player's view after each turn, or cut with reduced motion.
  - Each game clip plays on a person built at each LOD, and `git diff` on `people/` is still empty.
- **Screenshots.**
  - A pool shot overhead, darts behind the oche, and a shuffleboard slide, at 844 × 390 and 1280 × 720.
- **As built (S2b, 2026-11-09), where the build chose within or beside the brief:**
  - **Engine first.** `engine/sim/pool.ts` (the physics, simplified 8-ball, the house's shot selection, and the
    unwatched games' statistical turn and seeded layout), `engine/sim/darts.ts` (the standard board, 301 straight out,
    your sway, the house's throws), `engine/sim/shuffle.ts` (the physics, the zones, frames to 15, the house's slides)
    and `engine/sim/games.ts` (the results' numbers). No three.js in any of them; `tests/sportsbar-games.mjs` runs
    them in Node. The venue's side is `venues/sportsbar/games.ts` (the six game spots, your controls, the pieces, the
    house's turns), `gamecams.ts` and `house.ts`.
  - **The house opponent** is one of our staff, Rocío (fictional), in the house uniform, built at LOD 1 with the
    bartender and the server at load, so setting up a game adds no person and no draw call. Between games she waits by
    the darts; in a game she walks to her place on the walk grid for each turn and plays the game clips. Her
    competitiveness is 0.6 (pool: an aim error of 3.3 degrees). One house player serves one game turn at a time.
  - **Pool, as built.** The plan's numbers exactly (r 0.028 m, the 1.98 x 0.99 m bed, 0.95, 0.75, 0.25 m/s², six
    pockets r 0.055, 240 Hz, no spin); cushions are the bed's edges (a ball's centre is held 0.028 m in) and a ball whose
    centre comes within 0.055 m of a pocket's point (the bed's corners and the long sides' middles) drops. The venue's
    pool tables were redrawn to that bed (the same boxes moved, so the same 684 triangles a table and lamp). Rules beyond
    the plan's (ours): the 8 on the break is spotted; the break assigns no groups; your ball in hand starts on the head
    spot and stays in hand until you shoot: a drag that starts on the cue ball (within 8 cm of it on the cloth) moves it
    anywhere on the bed, to the nearest free spot (`PoolGame.place(x, y, keep)` through `freeSpot`; the repair: S2b put
    it on the head spot only, which missed the plan's "ball in hand anywhere"), and the hint says so; the house places
    it where its best shot scores most; potting the 8 before your group is cleared, or
    scratching on it, loses; no foul for hitting nothing. Your shot's speed is 0.25 to 5.5 m/s by the drag (0.55 m of
    drag on the table's plane is full power). The guide line is a stick instance on the cloth to the first contact, a
    disc at the ghost ball and a short lime stick along the object ball's line.
  - **Darts, as built.** The board's face was redrawn at the standard radii with the numbers round it (the texture is
    the board the scoring reads). Your aim starts on the treble 20; a slow drag moves it 0.4 mm a pixel; the sway is 30
    mm, steadies to 9 mm at 1.2 s, then grows (up to 80 mm), up to 1.5 times wider under 30 energy; a flick is an
    upward stroke faster than one screen height a second over its last 0.15 s, and the dart lands at the aim plus the
    sway at the flick's start plus up to 4 mm of release scatter. The house aims at the bed its score needs (the treble
    20 above 60) with a per-axis error of 0.03 - 0.02 x competitive m (ours).
  - **Shuffleboard, as built.** The bed was redrawn to 6.7 x 0.51 m between two low side rails, with the far foul line
    (1.83 m from the end, red) and the zone lines 1.3, 0.9 and 0.5 m from the end. Ours: the puck leaves 0.10 m onto the
    bed (so 3.0 m/s stops in zone 3, 0.02 m short of hanging); since the repair the lines are 4 cm wide and cream (the
    foul line a bright red), and the numbers 1, 2 and 3 are painted upright for the thrower in the middle of each zone
    (18 cm strokes in the same markings batch: no new call), so the zones read from the game camera; a puck short of
    the foul line is taken off; frames are
    scored the standard way (only the side with the farthest puck scores); the scorer throws first in the next frame.
    The house aims at the middle of zone 3, or 0.9 m past your leading puck to knock it off when it's ahead of hers. A
    swipe's speed over its last 0.18 s sets the puck's: 1.2 m/s per screen height a second (0.4 to 4.6 m/s), its
    sideways drift the line (within 3 degrees), where it starts the lateral release. (The repair fixed the sideways
    sign: S2b took the screen's left for its right, so a swipe drifting right sent the puck left and the camera stood
    on your left; now a drift to the right goes right, and the camera stands on your right.)
  - **Results.** A win adds "Won a game" at 12 x (0.6 + 0.8 x competitive) and 5 house tokens; a loss is "Lost a close
    one" when it was close (ours: pool, 2 or fewer of your balls left; darts, 40 or fewer to go; shuffleboard, 11 or
    more points). Tonight's three gain "Win a game of darts", "Land a 3 at shuffleboard" and "Pot two balls in one pool
    turn". The relationship deltas (+6 and +4) are recorded in `engine/sim/games.ts` for S3b; nothing is wagered.
  - **The game cameras** blend from your view (Lot 57's camera, or the overhead) to the game's over 0.5 s, or cut with
    reduced motion, and stay through your turn: the shot rolling, the darts in the board, the pause after; they return
    when the turn passes. Pool: straight down over the bed, under the lamp (at most 1.08 m above the cloth, the field
    widened to fit), the long side across a landscape screen. Darts: over your right shoulder, 0.6 m behind and 0.46 m to the
    right of where you stand at the oche, 1.84 m up, a 24 degree field. Shuffleboard: over the release point, beside the bed, down the board while you aim;
    since the repair, while your puck slides and in the pause after it the camera follows it down the board, 1.7 m
    behind it and over its line (eye 1.52 to 1.72 m up), so where it stops reads against the zones' lines and numbers,
    which from the throwing end are 6 m off and nearly edge-on. In the
    darts and shuffleboard views your avatar is drawn (LOD 1), whatever your view. In the pool view it's hidden (a
    hidden caster at HD and Ultra), from the move in to the move back: it stands just under that camera (its eye about
    0.25 m below the camera's), so S2b's build showed its arms and shoulders as near-black shapes at the frame's edge
    at Low and at HD alike; S2b's note that only Low's missing lights did that was wrong. The bar's `main.ts` changed in
    a few lines only (the camera hook, and your avatar's rule in a game view).
  - **Your place.** For each of your shots you're stood where you shoot from (behind the cue ball clear of the table,
    on the oche, at the board's end), and beside the game on the house's turn. Walking 8 m from the game, or Leave
    (the second action button on the house's turn), leaves it, with no result.
  - **Repaired after review (2026-11-09).**
    - **Ball in hand** for you, as above; the hooks `shoot(id, { place: [x, y], ... })` (refused without ball in hand),
      `placeCue`, and `houseShot(id, 'scratch' | { angle, speed })` (the house's next shot scripted, for the check
      that needs a house scratch).
    - **Your avatar under the pool view**, as above.
    - **The toasts** sit under the top centre column and the screens chip (their bottom measured by a
      `ResizeObserver`, never per frame), and in a game just above the game's bar, so no toast covers the "Simulated
      crowd" chip.
    - **The darts throw screenshot** is taken while the third dart is in the air: a frame here is longer than the
      0.44 s throw, so the hook `holdDart(id, k)` holds a dart at that share of its flight (the screenshots: 12%, just
      out of your hand), and the check fails when no dart is in the air.
    - **The shuffleboard's zones and numbers**, its following camera and its sideways sign, as above.
    - **The scripted shots** refuse a direction, speed, place, aim or line that isn't a finite number, and a speed of
      0 or less, instead of clamping it (a NaN angle had left the table rolling to the 60 s settle limit); the engine's
      `PoolGame.shoot` and `ShuffleGame.slide` refuse them too.
    - **No allocations in the per-frame paths:** the pool spot's drawing and `toW` write table-to-local points into a
      scratch pair or inline math with the cached axes; `guide()` fills one result object; the shuffleboard draws
      pucks through a private method with the cached bed axes; the darts' sway and reticle write into scratch pairs
      (`swayInto`); the oche, aside, thrower and house places, the darts and shuffleboard cameras' eyes and the
      walk-away anchor are worked out once at construction; the game bar's text is rebuilt only when the game's
      version changes (bumped by shots, landings, turns, pauses' ends and placing), the balls and pucks left kept as
      fields (`PoolGame.leftN`, `ShuffleGame.bySide`); the shuffleboard's substep loop keeps one event object. The
      house's ball-in-hand search passes the skipped ids to `clearPath` as numbers and gets its targets once.
    - **Left as it was:** the cue is drawn on its own, not in your or Rocío's hands (written up for the design review
      queue with the pool clips, O33).
  - **Not built in S2b:** Watch pool and other people's games (S3a's crowd; the statistical turn and the seeded layout
    are in `engine/sim/pool.ts`, not yet wired, and darts' and shuffleboard's per-throw draws aren't written); teams of
    2 and the party invites (S3a); the games' sounds (with S2a's audio); keyboard and gamepad shots (the drag, the
    flick and the swipe are pointer gestures; the hooks shoot for tests).

### S3a: the crowd, staff, fillers and how people are drawn (done, committed 2026-11-09 after repair; see PROJECT_OC_PROGRESS.md)

S3 is split, as S2 was: S3a fills the room and draws it within budget; S3b adds what people do with each other. Each
ends with its own checks and its own budget run at the poses.

- **Brief.**
  - **The crowd.** Spawning by the schedule: the persistent regulars' pool and walk-ins, parties arriving from the lot
    and the drop-off, stays and leaving. Arriving parties keep together as Lot 57's talking groups (its group state
    machine and murmur, with a starter set of 30 lines; S3b adds the rest).
  - **Autonomy over objects.** The utility AI over the objects' adverts (under "NPC autonomy"): the need, urgency,
    affinity, emotion, event, walk, occupancy and wait terms, overlays, hysteresis, the top-three sampling,
    reservations, the watchdog and the decision log. People's own adverts come in S3b.
  - **Staff:** bartenders on the lane path (sections of the counter, the westmost one leaving by the flap and H),
    servers, host and barback on the job queue; the cooks' hands at the pass. Restroom visits.
  - **Fillers:** the filler atlas (at Low from toon-styled bodies; see "Fillers"), the one instanced mesh of cards,
    where fillers go, the hand-over to live guests with the 6 spare bodies, and their reactions.
  - **How people are drawn:** people's LODs and the visibility rule for people (meshes, cards, LODs and shadow casters
    by state; see "Inside, outside and overhead"), with `visibility.ts`'s restyle at Low; no NPC LOD 0, and your
    avatar's LOD 0 at Ultra built during loading or behind "Preparing Ultra…" (see "Who is at which LOD"); and the
    background builds on the time budget, with cards standing in until each body lands, and a change of graphics: the
    live count moved to the new cap with held guests, and the rebuilds after a change of people quality (see "People
    are slow to build"); the casting people in the outside mesh set, each casting with its LOD 1 body (built by the queue, hidden under a
    LOD 2 where it's drawn at LOD 2), and at
    Ultra the pool spots' members ("Shadows in three.js 0.160.1"); and `retroSkip` on any LOD 0 body's hair at Low (see
    "Who is at which LOD").
  - **Moods and emotions on bodies,** not faces: the clips, posture, walk speed, the talk gestures, head turns, the
    captions, the sparks and the card's mood face. No NPC is at LOD 0, so no NPC's face moves; faces follow mood only on
    your avatar's LOD 0 at Ultra (see "Moods, moodlets and emotions").
  - **Crowd reactions** to the screens, with the dance chance at the featured final whistle.
  - **Hooks:** `people()` (live, held and fillers counted, and each person's draw mode), `decisions(n)`, `seed(n)`,
    `crowdAt(zone, n)` (seats walk-ins in a zone, for the budget poses), `buildAll()` (builds every pending body now, up
    to the live cap; `fastForward()` and `pose()` call it first) and `builds()` (the build log: each build's person,
    level, quality, reason (`fill`, `tap` or `switch`), start, duration and the frame it landed in; and each frame's
    start, length, the build in it if any, and the scheduler's check: its time, the gap needed, the time since the last
    build ended and whether the queue had work; the loads and switches are marked).
- **Checks.**
  - **Needs drive choices.** The population is NPCs with thirst under 30 who aren't holding a drink or waiting on one.
    At least 70% of them choose a drink-tagged action (a bar drink, table service or water) within their next two
    decisions, from `decisions(n)`. Likewise hunger and food, and fun and a fun action. The arithmetic under "Urgent
    needs" predicts about 99%.
  - **Mood.** At Saturday 21:00, after a 30 sim-minute fast-forward, the median NPC mood is Fine or better, and under
    15% of NPCs are Low.
  - **Mood shows on bodies.** In the same run, each NPC walks at its mood's speed (×0.9 when Low, ×1.05 when Excited),
    and the cheer, groan, clap and laugh clips play on LOD 1 and LOD 2 bodies. No NPC is ever at LOD 0 (`people()`),
    so no NPC's face moves, as planned.
  - **No stuck people.** No NPC stuck over 60 sim s across a 30 sim-minute fast-forward at Saturday 21:00, staff
    included. No slot is ever over capacity.
  - **Bartenders serve the whole counter.** Across the same run, at each preset: every stool and standing gap is
    served by a bartender on the lane path, bartenders never overlap on it (centres at least 0.6 m apart along u), and
    at Low the westmost bartender leaves by the flap, reaches H, collects empties on the walk grid and comes back. No
    guest or player position is ever inside the lane or the flap.
  - **Reactions.** Over 10 seeded goals, the share of the scoring team's live supporters who can see a screen and react
    within 1 s is within 12 points of their mean p (0.3 + 0.7·fan; about 150 samples, so 12 points is about 3 standard
    deviations). Nobody who can't see a screen reacts. At the featured final whistle on Friday and Saturday, only
    winners who can see a screen, with active over 0.4 and fun under 70, start dancing through the direct chance.
  - **The crowd by clock.**
    - Tuesday 15:00 has fewer people than Saturday 21:00.
    - Closed hours have nobody inside.
    - Staff counts follow the share, and Low never draws more than 5.
    - The live count never passes the preset's cap, at any frame, the switch frames of "A change of graphics" (below)
      included.
  - **Fillers.**
    - At each preset, at Saturday 21:00 and Tuesday 15:00, live guests plus held guests plus fillers equal the target
      guest count, or live and held guests plus every free eligible slot if that's fewer.
    - No filler is a regular (and from S3b, nobody the player has met); a held guest, tapped, comes back as the same
      person.
    - No filler is nearer the player than the preset's minimum distance.
    - No table mixes fillers and live people.
    - Tapping a filler gives a live person, and their menu opens.
  - **Low stays Retro.** At Low, after a 30 sim-minute fast-forward at Saturday 21:00 with the camera walked through
    every pose, every visible mesh (visible on itself and every ancestor; the hidden LOD meshes kept under a person's
    group don't count) under every live person, your avatar, your car and its stand-in wears a toon material
    (`retro.stylizer.isMine`), and the cards wear their own shader material: no standard material reaches `RetroPass`
    after the LOD swaps, rebuilds and swaps. Low draws no LOD 0, so the check has no exemption in normal play. A
    second run forces one NPC to `setLod(0)` in view: then the only meshes allowed outside the rule are that body's
    skin meshes (its builder's `skinMaterial`, program key `pskin-`, kept by the hook-fit rule) and its `hair-cap` and
    `hair-cards` (keys `haircap-` and `card-<quality>-1-`, marked `retroSkip` because their toon versions wouldn't
    compile: see "Who is at which LOD"), and they're logged; everything else on that body, the lashes and brows
    included, is toon. The run also watches for shader errors (three.js's `renderer.debug.onShaderError` and the
    console's `THREE.WebGLProgram` errors) and fails on any, so a material that passes the hook-fit rule but can't
    compile is caught even where the toon check would pass.
  - **The background builds run and are logged.** Runs with no fast-forward, from the load. **The timed span** starts
    at the first build after the first 3 frames that follow the load (or a switch, below) and ends when the last
    counted build ends; those 3 warm-up frames, which compile shaders and can take minutes here (open item O7), are
    logged with any builds in them and timed for nothing. The marks are taken from the run's own `builds()` log, from
    the time budget itself, so they hold at any frame rate, 0.3 fps under SwiftShader included:
    1. **One at most:** no frame has two builds.
    2. **The gap:** at each counted build's check, the time since the last build ended is at least twice that last
       build's duration.
    3. **Never idle:** every frame in the span whose check found work queued and the gap met started a build there (the
       test works the gap out from the logged times itself, not from the scheduler's own verdict). At
       0.3 fps, where every frame (about 3.3 s) is longer than twice any build, that's a build on every frame; at 30 fps
       it's a build on the first frame after each gap.
    4. **The span:** its length is within 1.7 × Σ max(F, 3 d), summed over the counted builds, where d is a build's
       duration and F is the median, over the span's frames, of each frame's length less the build in it (if any). F
       is defined at every frame rate, since every frame has a non-build part. (With the check and the build at the
       same point in the frame, a build, its gap and the frames it waits for take at most 5/3 of max(F, 3 d) when the
       frames run at F, so 1.7 holds; a frame-by-frame simulation gives 1.0 to 1.4 at a steady 30, 2 and 0.3 fps.
       A scheduler that sits a frame idle after each gap fails mark 3 at once, and at 0.3 fps this mark too.)

    Recorded, not marks: the sum of the counted builds' durations beside the fill table's building time for the same
    builds (the table's are desktop figures; this machine is shared); the 3 warm-up frames; the longest frame, the
    number of frames over 50 ms and the builds that caused them, since SwiftShader here says nothing about a phone (see
    "Owner questions"). At Low the run goes on until the room reaches its live cap (every live person built at the
    level they're drawn at, and the 6 spares): about 1 min of span here at about 2 fps. At HD and Ultra, where the
    whole fill would take about 5.8 and 11.5 min of span at about 0.3 fps (see "People are slow to build"), the run stops
    after the first 30 counted builds, about 2 min of span after the warm-up frames, and checks the same marks over
    them; the full room at HD and Ultra is measured through `buildAll()` at the poses. Until each person's build lands
    they're a card. No LOD 0 build happens in play at any preset.
  - **A change of graphics, both ways.** One page at Saturday 21:00, from a full room at Low (after `buildAll()`), with
    you joined to a talking group of three (Lot 57's Join, from P1b): Low to HD, HD to Ultra, Ultra to Low, Low to Ultra, Ultra to HD and
    HD to Low, every ordered pair once.
    - **At every switch:** the switch sheet shows; from the switch frame `people().live` is the new cap (36, 70 or 100)
      and never more, the rest of the guests held or fillers; your group's members are live after every switch; no
      regular or held guest is ever a filler (a held regular comes back as the same person). Going down, the held are
      the farthest units first, the standing and the regulars among them; going up, held guests come back before
      fillers.
    - **When the people quality changes** (Low to or from HD or Ultra): behind the sheet your avatar, the atlas eight
      and the atlas are rebuilt at the new quality (toon-styled first at Low), and from the next frame no body of the
      old quality is drawn (`vis()` lists every live person as a mesh at the new quality or as a card). The rebuilds
      are logged with the reason `switch`.
    - **Timed at Low to HD only,** since the scheduler is the same at every switch: the 3 warm-up frames are logged and
      not timed, and then the next 30 counted builds pass the background builds' four marks. At about 0.3 fps that's
      30 LOD 2 builds of about 0.4 s, one a frame: about 2 min of span against the 1.7 rule's 2.8 min (30 × 3.3 s ×
      1.7), by the same simulation.
    - **After each switch,** `buildAll()` leaves no body at the old quality, and `stats()` at `door` counts LOD 1 bodies
      at the preset's own cost (11.6k each at HD and Ultra, 7.5k at Low), with `people().live` at the cap. Between HD and
      Ultra no body is rebuilt and the atlas is kept.
  - **Budgets.** At every budget pose and preset, under the poses' conditions (Saturday 21:00, week 43, `seed(1)`, the
    fill seed 621, the caps reached as the poses say, every body at its preset's own quality after the `setQuality`
    that reached it, and every item model at its cap): `stats().pass` is within its
    column's pass row and budget, and `stats().frame` within its frame row. **Each shadow map** at every pose, `door`
    and `overhead` among them: `stats().maps` has the sun's map within its row and, at Ultra, each pool spot's map
    within its row (its drawn triangles at most 98.8k, and its calls at most the row's), and `vis()` lists each map's
    members as the rule says (the sun's: the venue, the streets, the trees, the cars, the items and the casting
    people; a pool spot's: its table, its lamp and the people at its slots), every person member by their `lod1` and
    no `lod2` or LOD 0 mesh casting (your avatar's LOD 0 under the fallback excepted). Outdoors, `vis()` shows no more meshes than
    the outside counts, every casting person among them, and no person drawn as a card holds an item. Simulation ms,
    the 6 decisions' ms and the frame's CPU ms are reported.
- **Screenshots.**
  - A Saturday 21:00 goal, before and after (1280 × 720 and 390 × 844).
  - The overhead view of a packed Friday.
  - Low (844 × 390), Saturday 21:00, the `door` pose: does the room read as packed?
  - The `stall` and `patio` poses at Low: do the people inside read through the glazing as cards?
  - A Tuesday 15:00 quiet afternoon.
- **As built (S3a, 2026-11-09), where the build chose within or beside the brief:**
  - **Engine first.** `engine/sim/crowd.ts` (the regulars' pool, parties, stays, teams by arrival time, the staff
    plan), `engine/sim/autonomy.ts` (the utility AI, term by term), `engine/sim/groups.ts` (the talking groups),
    `engine/sim/builds.ts` (the time budget and its log), `engine/sim/names.ts` (200 first names) and
    `engine/sim/lines.ts` (the starter 30 lines). No three.js in any of them; `tests/sportsbar-crowd.mjs` runs them in
    Node, the plan's worked arithmetic among its checks. The venue's side is `venues/sportsbar/crowd.ts` (the crowd,
    the staff wiring, fillers, the draw modes, casting, the builds, a change of graphics, the hooks) and
    `venues/sportsbar/cards.ts` (the atlas and the cards); `crew.ts` gains the sections, the flap trip, the host and the
    barback.
  - **Where the people's rule lives.** The visibility rule for people (draw modes, LODs, the casting set, the pool-slot
    people, the hidden casters under LOD 2 bodies) is in `venues/sportsbar/crowd.ts` (`drawModes`, `applyBody`),
    beside the cars' and streets' rule in `visibility.ts`, whose hidden-caster hooks and per-light members it uses; the
    fillers and the cards are the venue's own (`crowd.ts`, `cards.ts`), not `engine/sim/`, since they draw. E0 can move
    both into `engine/visibility.ts` and `engine/cards.ts` unchanged.
  - **P1c not adopted.** Lot 57's crowd (`lot57/npcs.ts`, `crowdview.ts`) is bound to its own venue and draws people
    its own way (per-person impostors, worker builds); the bar keeps the plan's atlas eight and time budget, and writes
    Lot 57's group rules into `engine/sim/groups.ts` for E0 to keep one copy of. Neither page has the murmur (no audio
    is built on either page yet).
  - **Who's live.** `people().live` counts the guests and the staff on shift (the cap: 36, 70, 100); your avatar is
    on top of it. The sums count the live cap as all the people meshes, your avatar among them, so with your avatar
    drawn there's one person mesh more than the sums' row (1 call, 1.1k to 1.5k at LOD 2), inside every margin; the LOD
    1 count takes your avatar's LOD 1 into account (the NPCs' LOD 1 count is one less while it's drawn at LOD 1).
  - **The staff.** All ten bodies are built at load (the S2a bartender and server and the house player at LOD 1 as
    before, plus their LOD 2; three more bartenders, two more servers, the host and the barback at LOD 2) and go on and
    off shift with the share: drawn and counted only on shift. The house player is always on at HD and Ultra; at Low
    she's on only while a game is set up with her, and then takes the host's place, so Low never draws more than 5. The
    bar's budgets row `staff` is 5, 10 and 10 (up to 9 and the house player). Bartenders' sections are equal stretches
    of the counter from the first gap to the pick-up (13.75 to 26.2 in u); the crew holds every bartender's lane limits
    0.6 m from its neighbours. The cooks' hands at the pass are a plate (a disc instance) for the 6 s a dish waits there.
  - **Fillers** never take the counter's stools and gaps (a guest there is a live one the bartenders serve), the staff
    spots, the water station, the jukebox's spot, the games' places or the front walk's spots (ours).
  - **Arrivals** come from the courtyard lot or the drop-off by the front aisle; a room under its live target gets
    parties at a Poisson rate of the deficit over about 6 sim minutes (ours), and a room at its cap stays at its cap:
    after 2 sim minutes short, fillers become live walk-ins in place (the plan's going-up rule), and `fastForward()` and
    `buildAll()` top the room up the same way. Leaving guests' bodies go to the spare pool when it's short (the builder
    can't recolour a built body).
  - **Room under the cap.** Whenever someone must become live with the room at its cap (a filler's unit handed over, a
    held guest coming back near you or tapped), room is made first: a whole table goes to fillers (the farthest
    seated, idle table of walk-ins, no regulars and nobody you've met) only when four or more places are wanted, and
    fewer places hold the farthest such walk-ins one by one, so the live count lands on the cap exactly (a first build
    demoted a table of four for one place, and the room sat at 98 to 99 of 100). A change of graphics holds by units
    itself, and the staff plan's own cap rule waits during one.
  - **The person menu in S3a** is the person's first name and "Say hi" (a hello caption); S3b brings the 11
    interactions. Tapping a filler hands its unit over first; a held guest comes back as themselves.
  - **NPC games** wait for S3b: NPCs don't take the play adverts; Watch pool is offered while you play.
  - **You beside the crowd** (ours, found by S2a's checks run against the crowd): your table and counter orders go to
    the least busy server on shift, and that server's trips for them go ahead of the crowd's; a server's job waits out
    its delay (the plan's arrival time) in the queue, so a job not yet due never keeps a server standing while another
    is due (alone, as in S2a, the timing is the same); at a one-person spot a guest is using (the jukebox's, the water
    station's) your action waits in the queue, the crowd leaves the spot to you and it starts when they're done
    (giving up after 2 sim minutes); and Watch on a screen whose every place is taken finds you clear floor 2.5 to 9 m
    in front of it with it in view (the patio's inside its rail), clear of people and of the crowd's places. The
    jukebox's spot is the page's own (S2a's), not a venue slot: the crowd takes it into its places so guests pick songs
    too.
  - **S1's memory check with a crowd:** the people are a moving population (who's in, who's at LOD 1; a filler made
    live is a new person), so the check takes the people's own uploaded geometries (`peopleGeometries()`: the bodies
    the crowd holds now, the guests', the spares' and the staff's) off the renderer's count and logs them beside each
    row; a body let go without being disposed is in none of the crowd's lists, so it stays in the rest and fails it.
  - **crowdAt('outside', n)** moves live walk-ins (never regulars or your party) from inside to the patio's seats and to
    standing spots on the front walk (ours: two rows between the wall and the planters, the door and ramp clear).
  - **Bodies' fill.** Inside, the builder's body material, lit only by the sky and the few real lights, drew guests as
    near-black cut-outs at Low; each body's LOD 1 and LOD 2 material gets a fill light (Lot 57's technique from
    `crowdview.ts`, written in the bar's crowd): inside 0.34 at Low and about half that at HD and Ultra, outside a little
    at night.
  - **Not exercised here:** the patio closing for rain (the page has no weather), the Retro style's toon check (O15).
  - **The repair after review (2026-11-09):**
    - **`pose()` builds where the camera is.** It moves the camera first (`placeCamera`), then `buildAll()` (whose LOD 1
      queue takes the nearest people from the camera), then the rule; before, the queue picked the nearest people from
      the previous camera, so the goal shots' nearest guests were LOD 2 faces. The `camera([...])` hook places the
      camera at once, and the goal shots call `buildAll()` after it.
    - **Spares forget their draw state.** A body sent to the spares (`removeNpc`) clears its draw signature and its
      clip; one taken by a hand-over is hidden with no signature, so its first `applyBody` sets its visibility, LOD and
      casting afresh. Before, a body sent home while drawn as a card and reused by a guest drawn as a card kept the
      old signature, `applyBody` returned early and the body stayed shown, at the old guest's place, under the card.
      `vis().people` reports `shownAsCards` and `sparesShown`; the new `spares` check builds that case at Low outside.
    - **A radial menu closes** on `pose()` and on every change of graphics (it's pinned to a point on the screen).
    - **The per-frame allocations the review listed in the people's draw path are gone:** one pooled people list, filled and insertion-sorted once a
      frame (again only if a hand-over near you changed who's live), read by the LOD 1 queue (worked out once a frame,
      not in both `hasWork()` and `nextJob()`) and by `drawModes` (two passes stand in for the casters-first copy; the
      casters are a flag, not a set); inside or not tested on (x, z) without a tuple; the camera point one object; the
      plates' scale one vector; the hand items without an array a person; the hand-over's cell check numbers, not a
      string; the scheduler's frame log a ring of records reused in place.
    - **The switch log carries its evidence:** each held guest's unit distance and every live guest's (not yours)
      after the hold, and the room under the cap before anyone came back. Going down, the check asserts the nearest
      held unit is at least as far as the farthest live one (the units' rule: a unit's distance is its nearest
      member's); going up, that held guests came back before any filler was made live (when both happened, all of the
      held came back, or as many as the room took).
    - **Drinks in a settled room (ours).** A room that settles at a set clock seated every guest with fresh needs
      (thirst 50 to 75), so their drinks ran in step: after a 30 sim-minute fast-forward from Saturday 21:00 at Low
      only 1 of 31 held a drink (a probe: the waits weren't the cause, table service 128 s median and the bar 9 s). A
      settled guest now has thirst 40 to 85, and a quarter are part-way through a drink (1 to 6 sips left), drawn from
      a stream of its own so the seating is the same as before. Arrivals still come in with the table's needs. The
      30 sim-minute run logs once a sim minute how many guests hold a drink (`drinks()`).
    - **Small parties and whole tables at HD and Ultra (ours).** With the target past the guest cap and the guest cap
      over 0.4 of the capacity (HD's 60, Ultra's 90; not Low's 31, whose guests leave tables enough), parties of two and
      three take singles close together (standing spots or stools) with p 0.75 rather than 0.35, so fewer tables of four
      hold a party of two; no table mixes fillers and live people, so a part-filled table is lost to the fillers.
      Measured at Saturday 21:00 (the fillers check, switching up from Low at the door): Low 108, HD 114 and Ultra 110
      of 130 (before, 108, 93 and 91); as loaded at each preset with you at the spawn, 98, 113 and 107. A room reached
      by switching up keeps the seating it had, so Ultra's can still come out under Low's on another seed or path (a
      probe during the repair read 100 at the door after switching up).

### S3b: interactions, relationships and conversations (done, committed 2026-11-09 after repair; see PROJECT_OC_PROGRESS.md)

- **Brief.**
  - **People advertise.** Person adverts with the expected-delta formula and the candidate rule (under "NPC
    autonomy"), scored beside the objects' adverts.
  - **The 11 interactions** with their acceptance formula and beats, for NPCs and the player: the player's radial menu
    for people, Introduce and Buy a round included, and NPCs' rounds.
  - **Groups.** Talk and Join forming and joining groups of 2 to 6, the beats inside them, and leaving.
  - **Relationships and memory,** persistence for regulars, people cards and the People here list.
  - **Conversations and lines:** about 120 lines.
  - **NPC games:** party invites by relationship and competitiveness, games on screen on the physics, games off screen
    resolved statistically.
  - **Hooks:** `rel(id?)` and `interact(targetId, kind)`.
- **Checks.**
  - **Conversations.** In every sampled group, at most one speaker at a time, and listeners face the speaker in at least
    70% of samples (Lot 57's check).
  - **People advertise.** In `decisions(n)`, every person advert's score uses the expected deltas, no decision scores
    more than 8 people or 89 adverts, and every accepted Talk or Join leaves both in one group of 2 to 6.
  - **Each interaction end to end.** Each of the 11 runs through `interact()`: the beat plays, the caption shows, and
    rapport, the needs and the memory move by the table's numbers. A round costs 4 tokens a person, and a group can't
    be bought another within 10 sim minutes.
  - **Relationship maths.** Unit tests against the formulas: rapport and friendship updates, decay, the memory ring of
    8, highlights, the level thresholds. Persistence round-trips across a reload.
  - **NPC games.** An on-screen NPC pool game uses the physics. One off screen is resolved statistically, and when the
    player walks up, the balls are laid out for the counts left.
  - **Budgets.** S3a's budget run again, at every pose and preset under the same conditions, with groups talking and
    NPC games in play. The sparks and puffs are in the HUD layer, so they add no draw calls.
- **Screenshots.**
  - A conversation with the radial menu open, and a person's card.
  - Buying a round, and a toast.
  - An NPC pool game in play, from the overhead view.
- **As built (S3b, 2026-11-09), where the build chose within or beside the brief:**
  - **Engine first.** `engine/sim/relations.ts` (the pairs: rapport and friendship by the plan's updates, the fades,
    the ring of 8, highlights, levels, 64 a person, saving), `engine/sim/interactions.ts` (the 11 interactions' table,
    acceptance, the context and memory terms, the expected deltas, a round's and an introduction's numbers),
    `engine/sim/groups.ts` (2 to 6: joining and leaving) and `engine/sim/lines.ts` (141 lines at the build, 145 after the
    repair: S3a's 30 and 115 tagged by interaction and outcome, memory (`remembers`), your state and moments). No three.js in any of them; `tests/sportsbar-social.mjs`
    checks them in Node against hand-worked numbers. `engine/sim/autonomy.ts` gains the person advert's terms (its
    trait for affinity; Excited +15 on cheer and high-five; +30 on cheer, high-five and toast for 60 s after a goal).
    The venue's side is `venues/sportsbar/social.ts` (groups, beats, your menu and exchange, rounds, cards, People here,
    saving, the hooks) and `venues/sportsbar/npcgames.ts` (invites and guests' matches); `games.ts` gains the opponent
    (the house, or a guest you challenged) and the pool tables' guests' match.
  - **Groups across parties.** A party's own group is where it sits (its members' homes' centre); a Talk or a Join forms
    a circle where the target is. Present in a group: live, not walking, within 3.2 m of its place. A decision for an
    action elsewhere takes a person out; back at their place, a party's members regroup (ours). A guest who joined
    another party's group wraps up after two or three of their own turns with a goodbye and goes back to their place
    (the plan's "two or three exchanges", for guests; yours is the exchange with the reply chips).
  - **Beats "inside a group or across a table" (ours).** Talk, Challenge and (yours) Introduce are offered at any
    distance under the candidate rule; the other beats only within 2.5 m or in the same group. A guest walks up for
    Talk and Challenge only.
  - **Guests don't start interactions with you (ours):** you aren't a candidate in a guest's decision; you start
    them. Staff and fillers aren't candidates, as planned.
  - **People who came together know each other (ours):** walk-ins in one party start at rapport 20 and friendship 30;
    a regulars' friend group at friendship 50 unless the device remembers them.
  - **Guests' rounds (ours, within "its own rule"):** outgoing above 0.6, in a group of 3 or more for 2 sim minutes, the
    group not bought one in 10 minutes, at most once a visit: a 1 in 4 chance at each of their decisions. A server
    brings everyone's favourite (yours alcohol-free) in one trip, 1 to 2 minutes after; a guest holding a drink gets the
    new one in hand.
  - **The numbers the plan leaves to the build (ours):** a highlight is a moment of 8 or more either way; a shared
    highlight (NPC choices +10) is a good one other than the first meeting; the level reads friendship rounded to a
    whole number; the 64-a-person cap drops the smallest |friendship| + |rapport| / 2, then the oldest; a rejected Talk
    or High-five gives the actor "Brushed off"; a game played together moves the pair by +5 (the bar keeps one pair's
    numbers, so the mean of the plan's +6 and +4) when both moods are Fine or better, by 0 otherwise.
  - **Invites** are answered at once (ours, for the plan's "no partner in 30 s"): the best two candidates by friendship
    + rapport / 2 + 30 competitive (+10 for their favourite game) are asked in turn, each through their own utility
    (their current action against the game's advert, with hysteresis); none, and darts become solo practice and the
    others are dropped. Guests also start matches through Challenge.
  - **Guests' games on the physics, every kind (repair; O35 closed):** a guests' match is on its spot's physics while
    the spot is on screen or within 15 m (on screen: in the camera's view within 30 m; walls aren't considered) and
    statistical otherwise. Pool as before (the balls left laid out on the way back). Darts on `DartsGame` (the house's
    throw model, the bed by what's left and sigma 0.03 - 0.02 competitive, with each side's own competitiveness; 301
    straight out; each dart flies and lands in the board, drawn as stick instances in cream and blue); shuffleboard on
    `ShuffleGame` (the plan's NPC slide: a target zone or a knock-off, speed error 0.10 - 0.07 competitive m/s and line
    error 1.5 - 1.0 competitive degrees; pucks drawn as disc instances). Off screen a darts turn and a shuffleboard frame
    are drawn from the thrower's skill as before, into the same game; the mode changes only between turns (darts) or
    frames (shuffleboard), so no piece jumps. One guest's darts practice is the same on a board of its own.
  - **Spots kept for you (repair; O36 closed):** guests never take the last free pool table or the last free dartboard
    (a game of that kind you're playing counts as yours), so on a busy night one of each stays open; the shuffleboard
    isn't kept. A spot you chose to play at is held while you walk there (90 sim s, or until your game begins). A spot
    guests are using always answers a tap: its menu has Watch (pool, darts, shuffleboard: you stand at a watcher's place
    by it, or on clear floor 1.6 to 4.5 m off when every watcher's place is taken, and face the game), and a toast says
    you're next; when their match ends nobody else starts there for 2 sim minutes and a toast says it's free.
  - **Join from your menu (repair):** a person in a group of 2 to 5 that you aren't in offers Join (after Talk), with no
    acceptance roll, as at Lot 57: you walk to the gap their circle opens and join; the members present turn to you and
    one says hello. You leave by Say goodbye or by walking 4 m from the group's place.
  - **Lines that name a moment (repair):** toast and cheer lines about a goal just now are tagged and picked only with a
    goal in the last 60 s, and a late winner's only when that goal came in its match's last fifth of play; S3a's "goal
    of the season" line too. A remembered round or toast keeps the team that had just scored (if one had), and its
    memory line names that team only then ("You're the one who bought that round. Respect." otherwise).
  - **Nobody pairs with themselves (repair):** Introduce refuses a second person who is the target (even forced),
    `rel(id, id)` is refused, and the pairs never store a person with themselves (a saved one is skipped on load).
  - **A group that filled during the walk (repair):** a Talk accepted toward a group that has 6 by the time the beat
    ends goes back to what the actor was doing (or decides anew), logged as full; and a guest whose group ends, or who
    leaves it, is never left in a 'group' action outside one.
  - **The decisions' allocations (repair):** pairs are looked up by id both ways round (no key string built), the
    person adverts' log is built only when a check asks for it, heads are read into one scratch vector, and the
    matches are stepped without copying the list.
  - **Your Challenge** walks you to the game as any game does, and the guest is your opponent (their name, their
    competitiveness, their body walking the turns), not the house; at Low the house player then isn't counted as in a
    game.
  - **No murmur** (no audio on either page yet, as S3a).
  - **The earlier phases' test hooks (repair):** `playHere` (S2b) no longer moves guests: on a spot they're using it
    says busy and makes you next there, as a tap does, and S2b's checks run the sim on until their match ends;
    `stageGames` stages a game on a free spot of each kind and leaves guests' matches alone. S2a's table-service check
    takes the first high-top with a stool free for you. S3a's `join()` returns your group's party and members' keys as before.
  - **A visitor's place** in a circle is the free spot nearest the person they came to (the actor's side breaking
    ties), so the beats "across a table" are in reach once there.

### S4: maximum graphics and polish (built 2026-11-09, uncommitted; see PROJECT_OC_PROGRESS.md)

- **Brief.**
  - **The graphics table:** Low, HD and Ultra (above), on the P1d standard and decision 15. Low turns on the shared
    Retro style module once `claude/modes` has merged (if RS1 hasn't landed by S4, Low ships at full resolution with
    the standard materials, and the handoff says so). Ultra reads the shared entitlement from RS2, with no price or
    purchase path. Before E0 the settings are the bar's marked `PRESET` copy, re-synced with Lot 57's `main.ts` by
    re-measuring "Lot 57's numbers, as measured" again (as S1 did first); after it, the shared `engine/quality.ts`. The lighting design and the
    code-made materials. The I-5 light streams. The night exterior and the neon. People lit with rim and fill.
  - **Then polish:**
    - the transitions, the audio mix and the dance-night lighting;
    - the reduced-motion and text-size settings;
    - the remaining lines, to about 250;
    - a performance pass.
  - **E0** (the move into `engine/`) if Lot 57's P1d has been committed by then; otherwise it's left as the first task
    of whoever next touches both venues.
- **Checks.**
  - **Screenshots** at 1280 × 720 and 390 × 844 at noon, golden hour and Saturday 21:00, at Low, HD and Ultra: inside
    at the TV wall, the bar, the pool tables, the patio toward the freeway, and the exterior from the lot.
  - **Before and after** against S3a's and S3b's shots.
  - **`stats()`** at every budget pose and preset, under the poses' conditions: `pass` within its column's pass row,
    `frame` within its frame row and each shadow map (`maps`) within its row, now with the final materials, the Retro
    pass at Low and the post chains measured; the pool spots' empty calls measured replace the plan's upper bounds.
  - **Low is Retro.** At Low, `RetroStyle` is attached, the render scale is 1 and the pixel ratio is at least 1; at HD
    and Ultra it's detached. A locked Ultra shows "Ultra · locked" and no price.
  - **The `PRESET` copy** matches Lot 57's `main.ts` at the time (L1 re-measured), or the difference is written up;
    the bar's own choices that L2 and L9 sit beside (Ultra's high-quality parked cars, your avatar's LOD 0 built only
    during loading or behind "Preparing Ultra…") are checked against the re-measured rows and any new difference is
    written up too.
  - No console errors, and the honesty checks.
  - **If E0 ran,** Lot 57's checks are unchanged after it.
- **Look at every screenshot:** would a player stop and take a photo of it?
- **As built (S4, 2026-11-09), where the build chose within or beside the brief:**
  - **The merge.** `origin/claude/onfoot` (Lot 57's P1d, 3386549) merged at 5c572f6; it renamed the tiers
    `low`, `hd`, `ultra`, so the merge commit renames the bar's tier-keyed tables (`def.ts`, `quality.ts`, `crowd.ts`,
    `engine/sim/broadcast.ts`) and the page's `data-q`, and reads `'high'` as HD. `origin` has no `claude/modes` branch,
    so nothing was merged from it.
  - **Low is Retro, shared with Lot 57.** RS1 hasn't landed; Lot 57's P1d wrote the same design as
    `lot57/retro.ts`, which the bar draws its Low through (`engine/retro.ts`; `look.ts`): the toon materials on every
    standard material (140 meshes and 85 toon materials at the door on a Saturday night, none kept their own, 8
    surfaces on the shared atlas), then `RetroPass`'s one full-screen draw; no composer, no lens flare. Meshes that
    appear later (a body, a held item) are styled from the next frame, found in the renderer's own list (no scene walk).
    Low keeps no sun map (owner question 1).
  - **HD and Ultra** (the previous builder's `look.ts` and `surfaces.ts`, finished here): normal maps from code-made
    height fields for the oak, the vinyl, the pool cloth, the polished floor and the steel (256 px at HD, 512 at
    Ultra); a reflection cube baked from the interior at the room's centre (128 at HD, 256 at Ultra; people, cards,
    overlays and moving instances left out), re-baked only when the night has moved by a third; physical oak, vinyl and
    cloth (clearcoat on the bar top, tables and the pool rails, sheen on the booths and the cloth at Ultra); 8× and 16×
    anisotropy; a rim and fill on every body (your avatar's too); a grade pass in display space (vignette, split tone,
    the golden hour's warmth); all inside the post chains measured (HD 15 calls, Ultra 19).
  - **Dance nights.** On a game night after dark, while open, the dance spot's floor dims to 60% and three coloured
    pools drift over it (one quad, one draw, on the 0.15 m slab: the first build put it under the floor); still under
    reduced motion.
  - **The sound** (`audio.ts`, `sfx.ts`): built here for the first time (no earlier phase built any); what's in and
    what isn't is in `PROJECT_OC_HANDOFF.md` (item 16). The mix is four sliders in the pause sheet. At the voice cap a
    sound takes the slot of a lower one (the crowd's swell, then your order and the interface, then the games'
    knocks, then single clicks), never the reverse: at Low's 12, with the 7 beds, five one-shots play at once.
  - **Ultra's rim** is 1.2 (1.6 in the first build): looking at the night shots, the room's warm rim after dark washed
    dark clothes near the camera to a flat grey at 1.6.
  - **The lines:** 254 in all (S3a's 30, S3b's 115, S4's 50 for the talking groups and 59 interaction beats), under
    the same rules; `pickLine` and `pickFor` draw from the new pools too.
  - **Not done in S4:** E0 (this run's rules forbid edits to `lot57/` and `main.ts`, and a parallel lane is
    restructuring both pages' `main.ts`; handoff item 15); O37 (owner question 3).
- **S4's repair (2026-11-11, after both reviews rejected the first build; their written verdicts were lost in the
  machine reset of 2026-11-10/11, so the repair checked every item of the brief again).** Three parts of the brief were
  missing from the first build although its log didn't say so; the repair found and built them, and fixed what the
  frames showed was wrong:
  - **The graphics table's Details row** (missing): soft additive light cones under the two pool pendants at HD and
    Ultra (one draw for both), dust turning in them at Ultra (one draw; still under reduced motion); Low keeps the
    neon only. Checked by the `look` group.
  - **The transitions** (missing): the switch sheet paints at once and fades out (0.3 s); a 0.45 s dip to the night
    violet covers the cut into and out of the overhead view; neither under reduced motion. Checked by the `settings`
    group.
  - **The text size** (broken: Small and Medium were the same size, because the old rule set an `em` size on `#hud`
    that the HUD's `px` sizes ignored): every font size on the page is now its size times `--ts` (Small 0.88, Medium 1,
    Large 1.18). The `settings` check now requires Small below Medium.
  - **The I-5's light streams:** soft streaks along the road (an alpha streak map, head lamps bright toward you and
    tail lamps going away); a far streak grows along the road but no more than 1.5 times (1.8 at Low) across it, and
    the lamps are dimmer at HD and Ultra: grown ten times over and that bright, the first repair's far lamps bloomed
    into white blobs taller than the guests on the patio.
  - **The lighting:** the ceiling's own glow 0.55 to 0.32 of the room's channel and its tiles a shade deeper (at
    night it was the brightest thing in the frame, flat end to end); Ultra's TV-wall glow up after dark; the
    pergola's light up (0.5 to 0.78) and a warm fill on guests on the patio while open; GTAO's radius 0.5 m and its
    blend 1; the screens unlit at HD and Ultra (a lit screen took a white highlight); the wordmark lime at night at HD
    and Ultra; the dance pools brighter and wider; the dartboards' sisal at HD and Ultra; the real lights' levels
    follow a set clock.
  - **The release on leaving** (for the in-game mount): `BarLook.dispose()` and `BarAudio.dispose()` free what S4
    made (the grade and Retro passes, the toon materials, the relief, sisal and cube, the physical and unlit
    materials, the dance, cone and dust meshes, the streak map; the sound's context, its radio timer and its first-tap
    listeners). The page calls them on `pagehide`; the mount layer calls the same `releaseS4` when it takes the venue
    down. Checked by the new `release` group.
  - **The performance pass** (missing): the light streams find each car's segment by a binary search (the linear walk
    ran up to a chain's whole length per car, 400 cars a frame at Ultra), timed at each mode by the `look` group; the
    budgets re-run on the final look. It is a pass over S4's own code only: the people builder's stalls (owner
    question 2) and the code size (O23) are as before.
  - **The style guide, read against the frames.** `PROJECT_OC_STYLE_GUIDE.md` isn't on this branch; the repair read
    it from the repo's history (commit 138e824, on the hypercar and live branches). Its LOW ("Retro Arcade": flat-shaded
    low-poly, hard step edges, large legible labels) matches the bar's Low in form (toon light, ink, dither, the HUD's
    large labels); its LOW palette (sunset peach, turquoise, purple) is not the bar's: the bar keeps its own identity
    (night violet, lime, coral, chalk) in every mode, as the plan's brand rules want. HD ("modern realistic", golden
    hour) and the bar's HD agree. ULTRA's silver and ice-blue is the game's chrome identity; the bar's Ultra is the
    same room at its maximum, not re-coloured. Whether the venues should take the guide's per-mode palettes is the
    owner's call (the guide's own "Decisions for the owner", 1).
  - **Not done in the repair:** E0 and O37 (as above); golden-hour frames (the repair shot noon and Saturday
    21:00).
- **S4's second repair (2026-11-11, later; the art review rejected the look, the code review kept the code):**
  - Ultra over HD:
    - the TV wall's rect-area glow 6 x 2.4 m, aimed at the standing area;
    - the cones x2 and the dust shown;
    - clearcoat 0.7 on the booths, the cube 1.45x;
    - GTAO radius 0.65 m with an 8 px denoise.
  - The I-5: lamp pairs in four lanes a carriageway, white heads toward you and red tails away, shorter streaks.
    Lanes share a speed, so the gaps hold; Low draws dots.
  - The patio:
    - a festoon on the pergola's outer beam (the neon batch, no new call);
    - the slab subdivided, so its baked light shows;
    - the shot from the east tables.
  - The ceiling: glow 0.12, tiles 0x4c4a52, environment 0.35.
  - Low:
    - ink threshold 0.04 on the bar's own pass;
    - phone bodies built with closed necklines;
    - the card atlas prefers closed tops;
    - neighbouring fillers take different looks;
    - the bar's own floor and concrete maps.
  - HD and Ultra: the floor's relief finer and at 0.12.
  - Phone: the credit one line after 12 s (full on tap); the crowd and screens chips on one row in portrait when
    they fit.
  - The code review's items:
    - game night and the big match cached a sim-minute;
    - `FORMANTS`;
    - the comment moved;
    - the puck line now a darts line;
    - `releaseS4` exported from main.ts, taking the grade out.
  - Not done:
    - the budgets on this build;
    - the before/after sheet (S3a/S3b's frames were lost in the reset);
    - E0, O37.
- **S4's third pass (2026-11-11, evening; the second repair's weak frames and open checks):**
  - **Low's glass drawn once.** The budgets on this build found Low's pass at `tv-east` over its row (119 and 120
    calls of 118, with the crowd as it fell): Lot 57's `Toon` doesn't carry `forceSinglePass` onto its toon copy, so
    the patio glass, the front and south glazing and the door leaves (single-pass at HD and Ultra since S3a, `mats.ts`)
    were drawn twice each at Low. `BarToon.one` now copies the flag: 4 calls back, the picture unchanged (flat panes).
    `lot57/retro.ts` is unchanged.
  - **The phone HUD.** When a packed night's crowd chip and screens chip miss one row at 12 px, they try 11 px
    (`#hud.chipsTight`) before stacking; at Large text they still stack. The HUD's bottom on a 390 x 844 phone at
    Saturday 21:00: about 175 px of 844 (it was about 213).
  - **The test cameras** (`tests/sportsbar-s4.mjs`): the portrait entrance stands 11 m out in the lot, short of the
    palm row, aimed further along the front, so the whole wordmark is in frame (the landscape view is unchanged); the
    patio is shot from its east end along the tables and their guests, past heater 2, with the festoon along the
    fence (the old view looked straight over the fence at the dark ground).
  - **Before and after**: the `before` group run on HEAD's own build (5c572f6, S3b, built from `git archive` in a
    scratch folder) and on this build; `tests/sportsbar-sheets.py` lays the pairs side by side.
  - Not done: E0 (waived in this lane: it needs edits to Lot 57's files, which the lane's rules forbid), O37 and owner
    questions 1 and 2 (the owner's).
- **S4's fourth pass (2026-11-12; the art review rejected the third pass's look, the code review asked for two
  allocations back):**
  - **Ultra over HD by day.** The floor at Ultra is sealed, polished concrete: a deeper grey (0x8f8a83 for 0xb9b4ac),
    roughness 0.08 (0.18), its reflection of the room 1.6 times the other materials'; and the floor's and the oak's
    reflections are box-projected (`look.ts`, `boxHook`): the reflection ray runs out to the room's box (the inner ring's
    extent in the frame, floor to ceiling) and the cube is read from its bake point toward that hit, so the screens, the
    glazing and the back bar sit where they are in the floor and the bar top. A few shader lines in two materials, no
    pass, no draw. HD keeps the light, rougher floor and the plain cube.
  - **The floor's highlights** (HD and Ultra): the real lights' direct specular on the floor is compressed to at most
    about 0.012 (the cool fill's spot read 71 of 255 on a black test floor even at a cap of 0.08), and the brightest
    part of its reflections (the downlights' own) is held down (s / (1 + 1.5 s)), so neither pools as a white oval.
  - **Ultra's TV-wall glow** follows the night (0.25 by day to 2.7 after dark; it was 2.0 by day): no green floor at
    noon or golden hour.
  - **The stools' black vinyl** keeps no sheen at Ultra: the vinyl batch holds the booths' coral and the stools'
    near-black, so the sheen is scaled by the base colour's brightness (`bar-vinyl-sheen`).
  - **A guest that read as nude** (Ultra, after dark, a bare back and hips): not reproduced with this seed. The likely
    cause is the people builder's wardrobe (`people/params.ts`, not the bar's), whose camel and tan tops and dresses
    (0xc9a77a, 0xc58b3c) and browns sit next to its own skin tones (0xc99472, 0xdcab8a ...). The bar now keeps every
    guest's body garments apart from their own skin (`venues/sportsbar/dress.ts`, applied where a guest or spare is
    made, so the card and the body agree): 347 of 5,000 random guests change colour, the same guest always the same
    way. The node crowd test checks it over 5,000 guests and the tan dress on 0xc99472. Raised with the people lane
    (`PROJECT_OC_HANDOFF.md`, item 19).
  - **GTAO's grain round feet** (Ultra): thickness 1.8 to 1.0, scale 1.6 to 1.4, radius 0.65 to 0.55 m, 24 samples (16),
    the denoise 24 samples over 3 rings, luma and depth tolerance 5 to 10.
  - **The code review:** `crowd.ts`'s `setFill` makes no array (inline frame maths, as `indoorXZ`); `games.ts` passes
    module-level `POOL_SFX` and `SHUFFLE_SFX` tuples; `look.ts` guards the `uInk` write.
- **S4's fifth pass (2026-11-12; the same reviews' items, finished after the machine reset cut the fourth pass's proof
  short):**
  - **Ultra over HD on the patio and the front walk by day** (the fourth pass changed only the room): at Ultra the
    outdoor paving's slabs (the concrete map's joints, 4 a tile) each take their own tone (0.86 to 1.08) and darken
    toward their joints, so the paving reads as laid slabs in the sun (`look.ts`, `paverHook`, behind a `PAVER_VAR`
    define); the paving takes the aggregate relief (0.45) and the patio's teak a clearcoat (0.8, roughness 0.24). HD
    keeps the even paving and matte teak; Low is unchanged. No texture, no draw.
  - **GTAO's grain round feet** (Ultra; still there in the fourth pass's settings in a third-person frame at the door):
    four settings tried on the live pass, side by side at the same frozen moment (a new `debug({ gtaoSet })` test hook):
    thickness 1.0 to 0.4, scale 1.4 to 1.0, the denoise 32 samples over 4 rings within 6 px, normal tolerance 6. The
    speckled halos are gone; a soft contact shade stays under feet.
  - **A third-person frame at the door** joins the shots (`--places=door3`), the one that showed the grain.
  - **A guest that read as bare, again** (Ultra, the phone pool frame after dark, from behind: a camel top over brown
    trousers on mid-brown skin). The fourth pass's rule caught a garment near the wearer's own skin only; a camel top
    reads as skin whoever wears it. `dress.ts` now keeps body garments apart from the builder's light to mid skin tones
    (the first six) as well as the wearer's own: 792 of 5,000 random guests recoloured (camel and the tan dress always;
    the browns only on a wearer of that skin: against every tone the rule took 1,360, the whole brown wardrobe). The
    node crowd test checks the camel case too.
- **S4's sixth pass (2026-11-12, later; the art review of the fifth pass):**
  - **The pool tables at Ultra** (the felt washed pale lilac, the black pockets pale grey discs, the dark legs chalky
    lilac by day and navy at night, from the window side): the cloth's sheen was masked only to "not warm wood", and
    the legs (0x3b2616) and pockets (0x070707) are too dark to pass the warm test, so they took the full sheen. Now the
    sheen is kept to colours that are blue over red (`smoothstep(0.02, 0.15, b - r)`, the felt and the cushions; the
    fourth pass's vinyl fix carried over), and the sheen colour is about a quarter of what it was ((0.1, 0.075, 0.26),
    was (0.62, 0.55, 1.0)). Sampled in the 1280x720 noon frame from the review's seat: pockets (8, 8, 10) and legs
    (22, 12, 8), HD's (9, 9, 11) and (26, 15, 10) (they were (126, 113, 151) and (85, 70, 97)); the felt (123, 91, 178)
    against HD's (96, 72, 145), a deeper violet than the review's lilac.
  - **The white band on the floor at Ultra at night** (between the bar and the pool tables: the polished floor's
    box-projected reflection of the pool pendant's lit underside): after dark at Ultra the floor's reflections are
    compressed harder (s / (1 + k s), k from 1.5 by day to 12 at night; a shared uniform) and the floor's cube strength
    falls from 1.6 to 0.8 (with Ultra's gain of 1.45, about HD's floor). By day nothing changes (the day's polish is
    Ultra's step); HD and Low never had it. In the review's bar seat the 2,000th brightest pixel of the floor crop went
    from 215 to 141 (HD's crop: 141); a soft warm glow is left, no white band. `lookInfo().floor` reports the cap, the
    cube strength and the roughness.
  - **Ultra's patio by day** (the review: the slab tones hard to tell from HD): each slab's tone 0.8 to 1.14 (was 0.86
    to 1.08) and the joints' edge 0.7 (was 0.8). The slabs now read in the 1280x720 noon frame; Ultra's clear step by
    day is still mainly indoors (the polished floor and bar top).
  - **The audio's moodlet scan** (`audio.ts`, every frame): an index loop, no iterator.
  - **Not fixed, not the bar's:** near guests' ragged pale fragments at the frame edge (HD and Ultra at night). A pick
    through them in the Ultra night pool frame meets `lod1` 2.7 to 2.9 m away, a vertex colour of (0.896, 0.672,
    0.552): the people builder's LOD 1 hands, which the bar draws as built (`src/onfoot/people/`, not this lane's).
    Raised in the handoff (item 20).
  - **Known hitch:** Ultra's reflection cube is re-baked in one synchronous call when the night moves by a third (a set
    clock, or dusk): 13 to 39 s under SwiftShader in these runs, far less on a GPU but still one long frame. Spreading
    the six faces over six frames is the fix; not done here. It doesn't affect Low or the walk-in (the first bake is
    behind the load).

## Owner questions

Two questions this plan records and doesn't settle. They're also listed in `PROJECT_OC_HANDOFF.md`.

1. **Does Low draw a sun shadow map?**
   - Decision 15 lists "hard shadows" in Low's look, and the game's `RETRO` preset (on `claude/modes`) turns on a 1024
     sun map, which `RetroStyle.attach()` switches to three.js's hard-edged `BasicShadowMap`.
   - The bar's Low, as planned, draws no map: its shadows are the hard-edged blobs and the baked light. Outside, Low's
     frame is already at 140 of its 150 calls and 244.3k of its 250k (see the sums).
   - **If the owner, or RS3's style guide, asks for hard sun shadows at Low,** the bar turns on the 1024
     `BasicShadowMap` with a short caster list, the same in every state so that no shadow changes at a door (as at HD
     and Ultra): the venue's own casting batches, your car's 152-triangle stand-in, and 4 people with LOD 2 bodies:
     your avatar and the 3 others outside the unit nearest the camera. No streets, trees, parked cars or items cast at
     Low. Where the detailed car shows, the stand-in stays under it as a hidden caster, and where one of the 4 is drawn
     at LOD 1, their LOD 2 stays under it as a hidden caster (every built person has a LOD 2, since the queue builds it
     first; your avatar's is built at load, and again behind a switch sheet to Low, 0.29 s); neither the detailed car
     nor a LOD 1 casts. These are the hidden casters of "Shadows in three.js 0.160.1"; a shadow layer can't do it,
     since three.js 0.160.1's shadow pass never reads a shadow camera's layers. **An estimate:** the map takes
     about 15 calls and 30k for the venue's batches (an allocation; the venue isn't built), 1 call for the stand-in and
     4 calls and 6k for the 4 people: 20 calls and 36.2k in every state; and the hidden casters add up to 5 empty calls
     to the pass (the stand-in outside, and up to 4 LOD 2s). Inside and overhead, at most 24 calls and 36.2k, it fits
     Low's margins (31 calls and 46.1k, 31 and 52.1k), leaving 7 calls and 9.9k, and 7 and 15.9k. Outside, at most 25
     calls and 36.2k against 10 and 5.7k, it doesn't without the first three outside fallbacks (`parked.near` 4 to 0,
     LOD 1 from 7 to 4, the far props: 21 calls and 34.1k back, leaving 6 calls and 3.7k), so Low outside would show no
     detailed parked cars and fewer LOD 1 people.
   - **The question:** keep Low without a sun map, as planned, or turn it on and take those fallbacks?
2. **Person builds stall the page, worst on a phone.**
   - Each person build is one synchronous call to the people builder, on a desktop CPU: 0.29 s at LOD 2 and 0.71 s at
     LOD 1 at phone quality, 1.0 s at LOD 1 at high quality, 4.6 s for a phone LOD 0 and 7 to 9.5 s for a
     high-quality LOD 0 (Lot 57's plan, 14 October). A phone is slower, by an amount nobody has measured.
   - **What the plan does meanwhile, at every preset:**
     - the room fills on a time budget that works at any frame rate (one build a frame at most, builds taking at most a
       third of the time), with cards standing in for anyone not yet built; it's full in about 46 s at Low, 2.5 min at
       HD and 5.9 min at Ultra on a desktop CPU;
     - **no NPC is ever built at LOD 0, at Low, HD or Ultra,** so starting a conversation never freezes the page: the
       person you talk to stays at LOD 1. At Low that saves a 4.6 s freeze; at HD and Ultra a 7 to 9.5 s one, for each
       new person you talk to. **The cost is faces.** Only LOD 0 has a face that moves, so no NPC smiles, laughs with
       its face, blinks, looks about with its eyes or moves its mouth, at any preset; the person you talk to, about 1 m
       away, has a still, painted face until NPC LOD 0 comes back. Mood shows in the body (clips, posture, walk speed,
       talk gestures, head turns), the captions, the sparks and the mood face on their card instead (see "Who is at
       which LOD");
     - your avatar's LOD 0 exists only at Ultra and is built once, during loading or behind the paused "Preparing
       Ultra…" sheet, never mid-walk (Lot 57's page, as measured, builds it in play: L9).
     Each LOD 1 or LOD 2 build is still a frozen frame of 0.29 s to 1.0 s on a desktop while the room fills.
   - Removing the stalls needs the people builder to build in a worker, or to yield between steps. That's in
     `people/`, which the bar doesn't edit before E0 (F5's builders and Lot 57's P1d own it), and it would serve Lot 57
     too.
   - **The question:** accept the fill's stalls, and LOD 1 with a still face for the person you talk to, with S3a's
     log as the record, or ask `people/`'s owners for a worker or step-wise build before S3a? With one, NPC LOD 0 comes
     back for the person you talk to, and with it a face that moves. It costs about 198.4k more in the pass (a 210k
     LOD 0 for an 11.6k LOD 1) and 19 calls, and twice that in Ultra's frame, where GTAO draws the pass again; overhead
     has no LOD 0. At HD it fits inside and outside (frame margins 381.1k and 245.4k). At Ultra it fits outside
     (588.1k); inside, where everything outside the unit now casts, the frame's 340.8k margin is short by about 56k, so
     it needs Ultra's inside LOD 1 count cut from 41 to 36: 5 people moved to LOD 2 save 5 × (11.6k − 1.5k) = 50.5k in
     the pass and 101.0k of the frame, which covers the 56k (38 would also do, at 60.6k of the frame). The calls fit
     either way: 38 more in Ultra's inside frame make 1,193 of its 1,400. At Low it fits
     inside only with Low's first inside fallback (LOD 1 from 7 to 4), and outdoors at Low it stays off beside your
     car.

3. **Does friendship's rise slow within one visit?** (O37, found reviewing S3b; S4 left it as built.) Accepted Jokes
   one after another (+9 each) take a stranger to Good friend (90) in one visit, and nothing limits repeating one
   interaction with one person. Two options, either a small change in `engine/sim/relations.ts` (the unit tests'
   hand-worked numbers move with it): diminishing returns for the same interaction with the same person in a short
   time (say each repeat within 10 sim minutes counts half the one before), or a cap on friendship's rise per visit
   (say +30). It changes how the bar feels to play, so it waits for the owner.

## Risks

- **Scope.** A life sim is a huge genre.
  - This is a slice: one bar, five needs, about a dozen object actions, eleven social interactions, two fictional
    leagues and three games.
  - Each phase ships something playable.
  - If time runs short, cut lines and polish before cutting systems. Fewer interactions done well beat more done badly.
- **Two workflows, one engine.**
  - Lot 57's files are moving under the bar's feet: they changed while this plan was checked against them.
  - The guard: S1 to S4 only import (`engine/` as a facade). They subclass or wrap where Lot 57 is coupled (`BarPlayer`,
    `BarInput`, `BarHud`). They copy only the marked `PRESET`, the page loop and the build plugin. E0 is one mechanical
    move after P1d, checked by Lot 57's own tests.
  - If Lot 57's APIs change before E0, the bar adapts; Lot 57 doesn't.
  - The plan describes Lot 57's modules as contracts and keeps every number from Lot 57's code in one measured table
    (L1 to L21). The S1 builder's first step is to re-measure that table and update the plan, so a constant that moves
    under the bar costs a table row and a re-run of the sums, not a broken design.
- **Three writers on `people/`.**
  - F5's builders, Lot 57's P1d and the bar's clips all want to change the people builder.
  - The guard: the merge order under "Who changes `src/onfoot/people/`". The bar's clips stay outside `people/` until
    E0, and look bones up by name.
- **Fillers can look flat.**
  - Impostor cards at 6 to 9 m can read as cut-outs, especially from above.
  - The mitigations: 8 directions, three poses, the cheer, and the promotion radius.
  - In the overhead view the distance is measured from the camera's target, so what you're looking at is live.
- **People are slow to build and costly indoors.** At about 0.5 s per person on a desktop CPU, phones are slower, and
  each build is one synchronous call, so each is a stalled frame (an owner question). Building on a time budget with
  cards standing in, reused bodies, no NPC LOD 0 and the LOD caps are the plan. Without NPC LOD 0 no NPC's face moves,
  the person you talk to included, so mood has to read from bodies (owner question 2). Low's triangle margins are 18.4%
  inside and 2.3% outside (see the sums); outside is the tightest column in the plan, with four fallbacks behind it,
  and the venue, street, tree and item rows are allocations or estimates until S1 and S2a measure them.
- **New animations.**
  - Cheering, dancing, pool and darts are new clips on a rig built for talking, walking and sitting.
  - Procedural clips can look stiff. The mitigation is timing variety.
  - If a clip can't be made to read well, it's written up for review instead of shipped stiff.
- **AI that looks dumb.**
  - Utility AI can dither, crowd one object, or make everyone do the same thing.
  - The guards: hysteresis, reservations, the softmax top three, occupancy costs, the watchdog, and the decision log for
    tests.
- **Too close to the real bar.**
  - The site is real, on purpose. The guard is the rule set: our name (searched), our look, no photos, the real name
    only in the tooling (checked by grep).
  - The real bar's unit size and layout are unknown to us; ours is an assumption, and it's ours.
- **Sports and brands.**
  - Fictional leagues can still collide with a real team's name; the blocklist test and a search before release guard
    it.
  - No series' trade dress is copied; "Sims-like" stays out of the product.
- **Alcohol, rounds and ratings.** A bar in a driving game, with rounds bought.
  - The player's menu is alcohol-free; rounds are "their usual", never named; nobody is shown drunk; nothing rewards
    drinking.
  - Store ratings may still care that glasses are on screen and that it's a bar.
- **Gambling perception.** Sports bars show odds; ours never does. Tokens can't be bought, sold, exchanged or staked.
- **Data quality.**
  - No parking area is mapped: the lot is derived, and the stalls are ours.
  - No sidewalk is mapped on our side of Claudina Way.
  - The place point is approximate.
  - The building is one footprint with 11 other businesses' records in it.
  - The street world is as accurate as OpenStreetMap's mapping, and we don't claim more.
- **Phones are unmeasured.** As for everything in this game, the budgets are targets until someone runs it on a phone.
- **Honesty drift.** Broadcast graphics invite "LIVE" in the corner. Check 3 reads every string drawn on a canvas on
  every screenshot run.
- **The Retro look on people and screens.** The toon swap keeps skinning and colours, but the people builder's own
  shaders (eyes, strand hair) and the broadcast canvases under the palette and dither may not read well. A LOD 0
  body's skin and hair stay physically lit (the skin under the hook-fit rule; the hair by `retroSkip`, since its toon
  version wouldn't compile); Low draws no LOD 0, so it's a future item for RS3, RS1 and `people/`. S4 looks at
  every Low screenshot, and the RS3 style guide is the reference.
- **Shadow hooks.** Your avatar's shadow and Ultra's pool-lamp shadows rest on three.js 0.160.1's `onBeforeRender`,
  `onBeforeShadow` and zero-count draws, read in its source and not yet run (open item O9). S1 and S3a check them on
  the page; a three.js upgrade checks them again; the fallback (your avatar's LOD 0 casting itself) and Ultra's fourth
  fallback (no pool-spot maps) are costed.
- **The visibility rule can show.** Cars swap from stand-ins to detailed models at the doors, your car swaps at Low and
  HD, and people beyond the outdoor count are cards through the glass. The street world can't pop: both street sets
  and the trees are drawn in every state, so everything the glazing shows, at any distance, is drawn on both sides of
  each door. The far set (beyond 210 m in the glazed sectors, or behind the building) is simple at Low and HD; S1's
  door screenshots look at that and at the swaps,
  and S3a's card screenshots at the people. Shadows can't pop at a door either: what casts is the same in every state,
  and no fallback changes the street world in one state only. If a swap reads badly, the fallbacks under the sums say
  what to give back instead.

## Data sources and licences

From Overture Maps release `2026-09-23.1`, as recorded in the slice's `licences`:

| Theme / type | Used for | Licence in the rows | In the page? |
| --- | --- | --- | --- |
| `transportation/segment`, `connector` | Streets, aisles, driveways, footways, speed limits | ODbL-1.0 (OpenStreetMap; 23 pieces also list TomTom, ODbL-1.0) | Yes, credited |
| `buildings/building` | Footprints and heights, building 61 | ODbL-1.0 (OpenStreetMap 560, Microsoft ML Buildings 123). USGS lidar heights (119) carry no licence string; USGS 3DEP data is US public domain. | Yes, credited |
| `base/land_use`, `water`, `infrastructure` | The substation, power poles, signals, crossings, bridges, fences | ODbL-1.0 (OpenStreetMap) | Yes, credited |
| `base/land_cover` | Ground cover | CC-BY-4.0 (ESA WorldCover) | Yes, credited |
| `places/place` | Locating the real bar | CDLA-Permissive-2.0 (Overture, Meta, Overture signals) | **Only the bar's point:** the slice's `venue` x, z, lon and lat, with no name and no id, credited. The places file never ships. |
| Game terrain | Ground height | As in `tools/oc-network/README.md` | Already in the game |

The credit line is the game's, plus the two sources this slice adds (see "Honesty labels"). Not used: Google Maps, Apple Maps, or any photo of the real bar.

## How these numbers were measured

Every measurement was taken on 2026-10-21.

- **The bar's point, category and confidence** come from S0-data's `tools/anaheim/data/sportsbar-venue.json`. That's
  the Overture places record found by address and confirmed by the lookup key in `tools/anaheim/venue.py`.
- **The host building** is building 61 in `src/data/anaheim/sportsbar-slice.json`: footprint ring, height, lidar flag,
  class. Its area and the 11 other place records in it come from the slice's site block. Its shape, the arm's
  direction and depth, and the building frame were computed from that ring.
  - A, the arm's axis, is the mean of the two long edges' unit vectors.
  - B is A turned 90° toward the courtyard.
  - The table's (u, v) values are dot products with A and B.
- **The lot** is the slice venue block's `lot_p` ring, `lot_aisles` and `lot_entries`. Its area moved from 3,018 to
  3,031 m² across S0-data's runs while this was written; the latest run gives 3,025 m².
- **The stall estimate** comes from the lengths of aisle 415's legs and the clear depth beside them, at 2.75 m × 5.5 m
  per stall. A layout of four rows on the two east-west legs, kept inside the derived lot (0.3 m tolerance) and off
  building 61, fits 62. It's ours, not the data's. The fill bias in the module map (0.75 to 0.94, mean 0.84) is Lot 57's
  `fill()` rule applied to those 62 stalls.
- **Streets, speeds, the substation, the bridge and signals** were read from the slice and from the Overture cache in
  `tools/anaheim/data/` (`segments-5km.parquet`, `city-building.parquet` and `slice-infrastructure.parquet`).
  Distances are from the bar's point to each feature's nearest edge, in game metres.
- **Ground heights** were sampled from the terrain grid in `src/data/oc-network.json`, decoded as
  `Network.decodeTerrain()` does it, with bilinear lookup. The site's range is from every 2 m grid point inside building
  61 or the derived lot (1,487 points).
- **Our unit and the patio** were tested against building 61 with shapely:
  - The unit (u 0 to 36) has an area of 529 m², all of it inside the footprint, and so does every interior zone in the
    "Inside" table.
  - The patio (u 2 to 24, v -5.5 to 0) has an area of 121 m² and doesn't overlap the building or any mapped land use,
    infrastructure shape or other building. 25 m² of it lies in the derived lot, and it's 4.17 m from aisle 416's
    centreline at the closest point, which is also where the driveway (seg 418) meets 416. Its earlier extent, u 2 to
    20 (99 m²), had the same closest point.
  - The walls: the footprint was shrunk 0.25 m and cut at u 35.8, giving 505 m² inside. The old booth line (v 0.5)
    was 0.46 m² inside the south wall.
  - **The layout** was checked in shapely by `tools/anaheim/sportsbar_zones.py`, which holds the "Inside" table's
    zones and slots and tests them under S1's rule (radii 0.45 m for seats and 0.3 m for spots; furniture-spaced seats
    exempt from each other):
    - every zone lies inside the inner faces: at least 0.15 m clear, except the kitchen and the TV wall, which are
      meant to meet the walls (the TV wall's zone starts at v 0.8; the south wall's inner face is at v 0.65 there);
    - no two zones overlap, and no slot overlaps another slot or another zone. The high-tops stop at v 10.0, so the
      water station's spot (29.3, 10.85) and the pass's server spots (30.6, 10.35 and 11.0) are clear of them. The
      bar's 9 stools (u 14.6 to 23.0), its 4 gaps (u 13.75, 23.8, 24.45, 25.1) and the pick-up spot (u 26.15) clear
      each other by 5 cm or more;
    - the front wall's inner face is u = 0.388·v + 0.27, and the window-rail stools stand 0.6 m in from it, so the
      first south rail stool's centre is (2.04, 2.9), 1.59 m from the shuffleboard thrower's spot at (2.7, 1.45);
    - run against the round-3 layout (the TV wall from v 0.5, the high-tops to v 11.5, 12 stools), it reports the
      faults the review found;
    - the patio's 14 zones (rail, door approach, heaters, planters, six tables) and 30 seats pass the same rule inside
      the fence's inner faces;
    - **walking:** it models Lot 57's walk grid with every one of L12's conditions: world-aligned 0.5 m cells; a cell
      in the region when its centre is; a cell free when it and its four neighbours are in the region and its centre
      is at least 0.32 m from every wall and collider; 8-connected with no corner cutting. (L12's other two terms
      don't change the result: `path()`'s 3 m snap of an end is looser than the 0.6 m the test asks, and the two
      heights don't change which cells are free.) The region is painted as S1
      paints it, over the walls and the patio fence to 0.5 m past their inner faces, less the lane and the flap.
      (Painted only to the inner faces, the four-neighbour rule leaves patio table 1's east stand points, at u 2.9, up
      to 1.75 m from a reachable cell; round 5's model left the rule out.) The colliders are our
      furniture sizes: the counter, its return and the back bar; the flap's gate; the restroom block, the kitchen and
      the water station; the dart surround, the shuffleboard, the booth run, the host stand, the TV wall and the
      jukebox; two 1.25 m × 2.24 m pool tables; 0.35 m high-top tables and 0.2 m stools; the window rails' 0.3 m
      shelves; and on the patio the six bench tables, the rail's shelf and stools, the heaters and the planters. At 25
      grid offsets (0.1 m steps in x and z), a flood fill from just inside the front door reaches a free cell within
      0.45 m of H and of each of the 103 stand points; a second fill, with the lane and the flap put back in the
      region, reaches no cell in either. On the same model, the round-4 lane (1.15 m, open at a 0.6 m flap) breaks
      into 7 to 10 pieces of free cells, as the review found (the four-neighbour rule doesn't bind there: that lane
      lay inside the region, between colliders);
    - **the lane path:** the 0.3 m body along it clears every collider but the gate by at least 0.10 m, and H is 0.81 m
      from every wall and collider.
- **The front** was laid out in a front-wall frame (d out from the wall's outer face, s along it) and tested with
  shapely against the slice:
  - aisle 416's mapped centreline is 4.44 m out at the south-east corner, 3.69 m at the door's centre and 2.95 m at
    the north-east corner (4.36 to 3.04 m along the glazing, s 1 to 16.7);
  - our redrawn 4.5 m aisle ribbon (79.8 m long) clears building 61 by 3.75 m, the patio by 1.93 m and the power pole
    by 2.74 m;
  - it clears Claudina Way's kerbs (11 m class width) by 5.85 m on the main leg (north of the bend; 6.28 m south of
    it) and 3.66 m on the south-west leg;
  - it clears the front walk and the ramp by 0.45 m, the bike rack by 0.85 m and the planters by 1.05 m;
  - S0-data's derived lot's east edge in front of the unit is at d 5.47 at the south-east corner and d 9.44 at the
    north-east corner.
- **The budget sums** are arithmetic. They add Lot 57's plan's measured people costs (quoted in the budgets section),
  the car costs below, Low's sky as counted from the code (below), and our allocations for the venue, the streets, the
  trees, the items, HD's and Ultra's sky and the pool spots. The street and tree allocations stand on the estimate
  below. For this revision every column was re-added from the quoted costs by a short script, and Ultra's inside
  column by hand as well (shown under the Ultra table); all nine match the tables. Only Ultra's calls changed this
  round: the empty calls of the hidden casters and the per-light members, counted as upper bounds ("Shadows in
  three.js 0.160.1").
  - HD's LOD 2 cost is an assumption, since only the phone's was measured.
  - The post-quad counts were read from three.js 0.160.1's `UnrealBloomPass` (13 full-screen draws), `OutputPass` (1)
    and `GTAOPass` (3 besides its normal pass).
  - **The shadow pass** was read in `node_modules/three` (0.160.1) on 2026-10-21: `WebGLRenderer.render` calls
    `shadowMap.render(shadowsArray, scene, camera)` with the main camera (`WebGLRenderer.js`:1201);
    `WebGLShadowMap.render` returns at once only when `autoUpdate` and `needsUpdate` are both false (:75), skips a light
    whose shadow has both false (:110) and clears `needsUpdate` at the end (:197); its `renderObject` returns for an
    invisible object (:333), tests `object.layers.test(camera.layers)` with the main camera (:335), takes a mesh when
    `castShadow` is on and it's `frustumCulled = false` or meets the light's frustum (:339), and calls `onBeforeShadow`
    and `onAfterShadow` around each draw (:359 to :377). `WebGLRenderer`'s own `renderObject` calls `onBeforeRender`
    and `onAfterRender` around each colour draw (:1563, :1588), and `renderBufferDirect` returns early only for a
    negative or infinite draw count (:834), so a zero count is still an (empty) call that `WebGLInfo` counts.
    `GTAOPass.renderOverride` draws its normal pass with `renderer.render(this.scene, this.camera)` under an override
    material (`GTAOPass.js`:471). In `src/onfoot/people/person.ts`, LOD 0's meshes are set `castShadow`,
    `receiveShadow` and `frustumCulled = false` with the lashes and brows not casting (lines 447 and 448), and each coarse level's
    mesh `frustumCulled = false` with `castShadow` on LOD 1 only (line 538); `setLod` sets every built level's
    `visible` (line 583). Nothing here has run on a page: S1 and S3a check it (open item O9).
  - `RetroPass`'s one full-screen draw and `RetroSky`'s 32 × 16 sphere were read from `src/game/render/style.ts` in the
    `tsu-modes` worktree (`claude/modes`, uncommitted) at about 02:20 UTC.
  - **Low's sky** was counted from the same worktree at about 05:30 UTC. `RetroStyle.render()` hides only the world's
    realistic `sky` and its `flare`. `src/game/env/Environment.ts` keeps its cloud deck (a part sphere, 48 × 16
    segments to 0.42π: 1,488 triangles, which `RetroStyle` alpha-cuts), its mountain ring (256 quads: 512 triangles)
    and its stars (1,400 points). With `RetroSky`'s 960 that's 4 calls and 2,960 triangles. The round-3 code review
    counted the same 4 calls and about 3.0k from the code; nothing has measured it on a page yet, and S1's budget run
    is the first measurement.
  - **The hook-fit rule** was re-run on 2026-10-21 at about 10:40 UTC, as `style.ts` writes it (blob 5a1598bdd2:
    each material's own hook is run over a copy of three.js 0.160.1's toon shader, and fits unless the result names a
    physically based identifier), bundled with the shared `people/` materials at phone and high quality:
    `skinMaterial` face and body, `clothMaterial`, `hairCapMaterial`, `cardMaterial` with its hair hook (the hair
    cards) and without it (the lashes and the brows), `eyeMaterial`, `accMaterial`, and `lodMaterial`: 19 in all. The
    four skin materials are kept (their hook adds `computeSpecularOcclusion`); the other fifteen convert. The test then
    resolved each converted shader's includes and looked for the hooks' own shading variables (`gHairT`, `gHairSpec`,
    `gHairShift`, `gWrap`, `gSss`) set without a declaration: the hair cap and the hair cards, at both qualities, set
    `gHairT`, `gHairSpec` and `gHairShift` and never declare them, so their toon versions can't compile; no other
    converted material sets one. Round 5's run left `cardMaterial` out. Nothing here compiles GLSL; S3a's forced
    LOD 0 run, which fails on any shader error, is the compile test.
  - The crowd at the budget poses: 130 × 0.95 (Saturday 20–23) × 0.9 to 1.1, capped at 130.
  - The poses' game coordinates come from the building frame's O, A and B.
- **The car and tree costs** were measured on 2026-10-21 by building each model in Node from the game's own builders,
  the ones Lot 57's `lot.ts` and `main.ts` import:
  - **How.** `src/preview/car.ts`'s `buildCar` with `cabin: 'full'`, and `src/preview/traffic.ts`'s `trafficParts` with
    wheels, with a stub canvas for their textures. Each mesh's index count over 3 was summed, with three.js 0.160.1.
    Those files are the same in this worktree and in `tsu-foot`.
  - **Your car, phone and high.**
    - GT: 62,158 triangles in 25 meshes, and 118,304.
    - Brio: 60,646 and 113,810.
    - Corsa: 65,567 and 121,091, in 26.
    - Vela E: 56,776 and 108,978.
    - The GT's shell cabin: 55,152 and 111,298, 7,006 less.
  - **Parked cars.** Each traffic kind's 4 parts total 2,872 triangles (sedan, SUV, coupe, van) or 2,884 (pickup) at
    phone quality, and 5,584 (sedan, SUV, coupe, van) or 5,596 (pickup) at high. Paint and trim, the parts that cast
    (L5), are at phone quality 2,688 (sedan), 2,520 (SUV), 2,716 (coupe), 2,308 (van) and 2,740 (pickup), and at high
    5,108, 4,668, 5,216, 4,032 and 5,228. The budgets take the most of each: 2.88k and 2.74k at phone, 5.60k and 5.23k
    at high.
  - **Trees.** The game's `Props` (`src/game/road/props.ts`, the same file in this worktree and in `tsu-foot`):
    `treeCanopy(1)` 400 and `treeCanopy(3)` 1,600, `treeTrunk()` 28, `palmCrown(0)` 222 and `palmCrown(1)` 382,
    `palmTrunk()` 108.
  - **A stand-in** is 152, counted from Lot 57's `proxyGeometry`: two 12-triangle boxes and four 8-sided, 32-triangle
    cylinders.
  - `renderer.info` counts the same triangles for each mesh it draws. The S0 code review measured the same figures for
    the GT and the parked cars.
- **The street sets and the trees** were counted from `sportsbar-slice.json` by `tools/anaheim/sportsbar_sets.py`,
  which a reviewer can re-run:
  - **The rule.** A feature, on any layer, is in the near set if any part of it (shapely's `intersects`, so a piece
    crossing the region with no vertex in it counts) lies in the glazed sectors within 210 m of frame (18, 8). The
    glazed sectors are the half-planes beyond the line of the front wall's outer face (-0.932 u + 0.362 v ≥ 0) and
    beyond the line of the arm's south wall (v ≤ 0.012 u). Everything else is the far set. Both are drawn in every
    state. Building 61 is left to the venue, and seg 416 is dropped (`site.dropSegs`).
  - **The count.** Near: 60 of 614 street pieces, 8 of 425 buildings, 33 of 205 infrastructure shapes, 38 of 536
    points, and none of the 67 land-use or 18 water areas. Far: 554, 417, 172 and 498, all 67 and all 18. Of the far
    set, 94 pieces, 38 buildings, 22 shapes, 115 points, 11 land-use and 2 water areas lie wholly outside the glazed
    sectors (behind the building); the rest reach them beyond 210 m.
  - **Why 210 m, not 150.** At 150 m (round 4) the near set held only the I-5's northbound carriageway: seg 560 runs
    into 362, one-way, sharing connector 603. The southbound carriageway, 222 into 358 into 438 (connectors 423 and
    598), is 164 to 202 m away, and Katella 136, Anaheim Way 137, the railway's 141 and buildings 24, 26 and 411 are 157
    to 204 m away, all in the glazed sectors, so round 4 hid them from inside. At 210 m they're all near; and since the
    far set is now drawn from inside too, nothing in the sectors is hidden at any distance.
  - **Which set.** The substation across the street (infra 167, its fence, its two transformers and the power lines
    over it) is near; the two other substations in the slice (infra 48 and 126, 469 m and 545 m away) are far. 14
    power poles are near, the four along Claudina Way at x -6605 among them. Within 400 m, every I-5 carriageway piece
    is near except 232, the northbound carriageway's continuation past 362, which lies wholly behind the building.
  - **The light streams** run on the five near carriageway pieces (560, 362, 222, 358, 438): 2,013 m of carriageway,
    reaching 670 m from frame (18, 8).
  - **The triangles are an estimate,** not a measurement: a cost model of `engine/streets.ts` drawing as Lot 57's
    `data.ts` does, from its `Batch` primitives (ribbon 2 triangles per edge, slab 6, walls 2, cap n - 2, a cylinder 4
    per segment), with the plan's bridge rule (the decks' and the ramps' sides 4 per edge, a 32-triangle pier every
    28 m, no tunnel span drawn) and our own small props for the point features (a pole 36, a signal 68, a lamp 50). It
    gives the near set 9.9k (9,850) in 12 batches, 2.4k (2,394) of it road markings and crosswalk paint, and the far
    set 23.5k (23,522) drawn simple (5.1k of that its poles, towers, signals and lamps; 11 batches by material, merged
    into 4 untextured ones) or 61.6k (61,630) in 14 batches in full. The far set's part wholly behind the glazed
    sectors is 3.8k simple and 10.9k full. Round 5's 9.7k, 23.4k and 61.5k had no ramp sides and drew the tunnels, and
    its "5.6k of it road markings" was the whole cost of the marked roads, their ribbons and decks included; their
    paint alone was 2.4k then too. S1 measures the real figures.
  - **The bridge rule** (the module map's `data.ts` row) is checked by the same script on the slice: 29 drivable
    pieces have `br` spans; each connector's height comes from its distance along the drivable network to the
    nearest span (a shortest-path search in which a span counts as distance 0), so it has one height whichever piece
    is asked. Of the 29, 21 are motorway pieces and links and 8 are tertiary pieces of East Gene Autry Way (447, 470,
    566, 574, 576, 578, 598 and 600), all in the far set, which the rule draws as decks like the rest; the ramps
    raise only four pieces without a span of their own, all motorway (183, 244 and 362 of the I-5, and link 591); and
    every crossing without a junction is at least 5.5 m apart in height or in a tunnel span (5 are, all on the `tn`
    spans of Disney Way, seg 221, and of link 562). **The piers:** placed every 28 m along each span, the first 14 m
    in, 0.9 m in radius, there are 131 (83 on near pieces); 33 of them (19 near) have footprints on the ribbon of a
    piece drawn beneath the deck (at least 5.5 m lower) and are left out, under Katella's 355 and 423 among others. The
    estimate counts every pier, so it's high by about 1.1k (33 × 32). It also prints the near I-5's drawn widths and
    lengths: the five carriageway pieces 14 m wide over their whole length, the seven links 8 m, 562 less its tunnel.
  - **The trees** are placed by the plan's rule (palms every 6 m at d 10.1 from s -6 to 24; shade trees every 6 m at
    v -19 from u -2 to 22), each dropped if it's within 1.0 m of a road or aisle edge (the widths `engine/streets.ts`
    draws: `ROAD_W` as measured, L14; our aisle 416 at 4.5 m; motorways at 14 m and motorway links at 8 m, ours), 1.5
    m of a power pole or 1.0 m of building 61 or the patio, or
    outside the near set. 10 stand: 6 palms and 4 shade trees; the shade tree at u 22 falls on seg 418's ribbon. None
    stands in a mapped land-use or infrastructure shape: 3.7k at Low and 9.5k at HD and Ultra.
- **The utility arithmetic** under "Urgent needs" was computed from the formulas as written, with the traits, needs,
  distances and occupancy stated there.
- **Lot 57's code:** every number this plan takes from it is in "Lot 57's numbers, as measured" (L1 to L21), with the
  files' blob ids, measured at the `tsu-foot` worktree's uncommitted state over `022f988` on 2026-10-21 at about
  06:00 UTC, except L14 (measured again), L20 and L21 (added), at about 10:33 UTC; the files that changed after the
  06:00 read are listed under the table. Earlier reads that day (about 01:00, 01:45, 02:20 and 05:30 UTC) are
  superseded by it; between 05:30 and
  06:00, `main.ts` changed at 05:41 to build Ultra's parked cars at high quality, detail 12 cars on Low, and rebuild the
  parked cars on a quality change (L2, L3), which this revision follows. For this revision `main.ts` was read again at
  3ab822eb73 (11:09 UTC), for L9's first-person layer only (unchanged there: the body on layer 1, and
  `env.sun.shadow.camera.layers.enable(1)` at setup; it also builds your avatar's LOD 0 at High now, a drift S1's
  re-measure takes up), and `walkgrid.ts` (671715d7a0, unchanged since 00:20) for its painting methods. The S1 builder
  re-measures the table first.
- **The railway's distance** is the nearest rail piece in the slice to the bar's point.
- **Exits and routes** come from `src/data/anaheim/sportsbar-freeway-link.json`.
  - The signals on each route are the slice's `transportation:traffic_signals` points within 20 m of the decoded route
    polyline.
  - The route turns were read from the decoded polyline of the I-5 North route.
- **Sizes:** `sportsbar-slice.json` is 133,400 bytes, 47,177 gzipped at level 9, in its latest run.
- **The name searches** were one web search per candidate on 2026-10-21. Their results are in "The name".
- **Lot 57's plan's figures** (people LOD costs, build times, the phone LOD 0 triangle count) are quoted from
  `PROJECT_OC_ON_FOOT.md`, measured there on 2026-10-14. High-quality LOD 2's build time (0.4 s) is an assumption.
- **The fill times** under "People are slow to build" are arithmetic: each build plus twice its duration, plus the
  frame it lands in (33 ms at 30 fps; at 2 fps each wait rounded up to whole 0.5 s frames; at 0.3 fps, whose 3.3 s
  frames are longer than twice any build, one build a frame, so the frames plus the builds), summed over the builds
  listed there. A frame-by-frame simulation of the rule gives 45 s, 2.5 min and 5.8 min at 30 fps, 58 s for Low at
  2 fps, and 5.8 and 11.5 min for HD and Ultra at 0.3 fps. The SwiftShader rates are the game's, as
  `PROJECT_OC_PROGRESS.md` records them ("Frame rates here are low": Low about 1.6 to 2.3 fps, High and Ultra about
  0.3 fps, and "the first three frames after a switch took 108 s on High and 271 s on Ultra" at 640 × 360), assumed
  for the bar's page, which isn't built.
- **S3a's span bound** (1.7) is arithmetic on the rule, checked by a frame-by-frame simulation: frames of a steady
  non-build length F, the scheduler at the top of each frame checking the gap and starting a build there, over the
  fill table's builds. The span came to 1.00 to 1.31 times Σ max(F, 3 d) at 30, 2 and 0.3 fps for Low, HD and Ultra, and
  1.09 for 30 LOD 2 builds at 0.3 fps (108 s of span against 168 s allowed). With the check at the frame's start and
  the build after the render, the same simulation gives 1.76 for Low at 2 fps and 2.06 to 2.19 at 0.3 fps: that's why
  the plan fixes the check and the build at one point in the frame. The round-6 review's own simulation gave 1.08 to
  1.36.
