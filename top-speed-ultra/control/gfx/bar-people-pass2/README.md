# Graphics pass 2: the people at Vega & Vinnie's, toward their sheets (2026-12-01, branch `claude/gfx-bar-people-2`)

Cut from `claude/pursuit-one` at aaa70cd. Merged in from it: 246b940 (on foot you walk as Chad by default; every crowd
member is one of the eight characters in the selection, in the picker's outfit) and 8721b0c (the bar's budget rows
re-based to that crowd). Nothing published.

**The brief changed during the pass.** It started from pass 1's leftovers: the parked cars, the guests' claw hands and
sandals, blank far faces, short far feet and the Retro look's ink specks. Then came the owner, on pass 1's sheet: "Bro
that npc is ugly switch it immediately to our default chad for right now and also all the npcs should be our
character selection and make sure to keep rendering them to get them looking as close to our reference images". The
coordinator's direction was to make the eight characters look as close to their reference images as a phone sees
them in the bar, Chad first, Retro Low first.

The parked cars and the random-guest leftovers were dropped. Pass 1's "builder's random guests (Lot 57's)" are
`randomPerson`, and no venue builds them: the bar, Lot 57 and the staff all build from the cast. Only the builder's
test page uses them.

## Method

**Phone frames.** Every frame in the bar is the bar's own page (`npx vite build --config
src/onfoot/vite.sportsbar.config.ts`) in headless Chromium (SwiftShader):

- 390 x 844 at deviceScaleFactor 2, the crowd seeded (week 43, seed 1, 20 minutes on) and the scene frozen (pass 1's
  `scripts/pairs.mjs`, and `scripts/guestpair.mjs` here for a guest close up)
- "Day" is Sunday 12:30 and "night" a packed Saturday 21:00
- Triangles and calls come from `__onfoot.stats()`. They are draw counts in a software renderer, not a phone's frame
  time: no phone was measured.

**Reference comparisons.** These are on the cast test page (`src/onfoot/test-cast.html`, dev server,
`scripts/castshoot.mjs`), beside crops of the owner's sheets (`scripts/refpair.py`, `scripts/refsheet.py`):

- one character at a level of detail, or the eight in a row (`?view=eight`, new)
- in the studio's HD-like look, or in the bar's Low look (`&retro=1`, new: Lot 57's toon materials and Retro pass at
  the bar's ink 0.04)
- with a phone's camera (`phone<metres>`, new)

**Per-body costs.** These come from `scripts/castcost.ts`, the people builder in Node, `'phone'` quality unless
noted.

## What a phone showed, worst first (the audit, on 246b940)

1. **Chad, the character you now walk as, is a flat black shape on Low.**
   - His suit, `0x111113`, fell below the Retro look's first albedo step, so it drew as pure black (0, 0, 0).
   - In third person and close up that meant no lapels, sleeves, hem or trouser legs.
   - The sheet's suit reads 17 to 38 (sRGB) across its folds.
2. **The nearest guests' hands at LOD 1 were broken, for all eight characters.** Each hand drew as a short wedge
   with a hooked tip and loose fragments below it, plus a thin ink line between them. LOD 2 was the same at a smaller
   size. The reduced field keeps the fingers, but a 9 mm finger and a 27 mm palm are thinner than LOD 1's 34 mm step.
3. **Chad's face.**
   - Measured in eye spacings against the face sheet's front, the lower face was too wide: 1.92 at the jaw's angle
     against the sheet's 1.67, and 2.01 at the mouth against 1.90. That is the jowls at the jaw's corners.
   - The chin was short: 1.70 below the eyes against 1.77.
   - His skin rendered pale and yellow. On the studio at LOD 0 his lower cheek read (217, 187, 163); the sheet's cheek
     reads (205, 133, 115).
4. **Chad's pocket square**, the sheet's first thing to read on the black suit, exists only at LOD 0. Every crowd Chad
   and your own LOD 1 at Low had a plain front.
5. **Chad's jacket is boxy at every level:** rounded, raised shoulder pads and no waist taper. Not fixed (see "Tried and
   dropped" and "Left").
6. **Others from the lineups** (the `ref-N-*.png` sheets):
   - Chadaline's fur shrug covers her upper arms from just below the shoulder, where the sheet's sits from mid upper
     arm to past the elbow.
   - Mateo's far body (LOD 2) has no vertex below the ankle on its left foot: the lowest is 7.6 cm up.
   - Leila's far feet are 12.9 cm long against LOD 1's 27.6.
   - Your own 16 mm hands at Low show blade fingers and a jagged white cuff at 1 m.

## The changes

Before is 246b940 (the crowd switch, no change of mine) and after is 673741a. All pairs are in this folder.

### 1. Chad's suit tone (`src/onfoot/cast.ts`, Chad's entry: data, no function)

- **What:** the jacket and the trousers (and Chad's crowd tints) go from `0x111113` to a new constant
  `SUIT = 0x1d1d20`, the sheet's middle tone and the Low look's first black step. The cockpit's sleeve
  (`arms.sleeve`) keeps `INK`.
- **Why:** item 1. On Low the suit now shades: shoulder blades, sleeves, hem and trouser legs read in third person.
  In the third-person frame, a box over his back (x 180 to 400, y 900 to 1300 of the 780 x 1688 frame) went from
  (0, 0, 0) at its 5th and 50th percentile pixels to (8, 8, 8) and (16, 12, 16). At HD it reads charcoal-black.
- **Cost:** 0 triangles, 0 calls.
- **Pairs:** `1-chad-suit-before-low-day-third.png` / `1-chad-suit-after-low-day-third.png`;
  `2-chad-before-low-day-close.png` / `2-chad-after-low-day-close.png`;
  `5-chad-before-hd-day-close.png` / `5-chad-after-hd-day-close.png`.

### 2. Chad's skin (`src/onfoot/cast.ts`, Chad's `look.skin`: data)

- **What:** `0xd6a886` to `0xc4876a`, chosen from four candidates rendered on the cast page (`0xd6a886`, `0xc98c70`,
  `0xc4876a`, `0xbc7f63`) against the sheet. The lower cheek now reads (208, 155, 128) there, from (217, 187, 163).
- **Why:** item 3.
- **Note:** `src/game/drivers.ts` gives the cockpit's arms the chosen character's `look.skin`. A save playing Chad (a
  pack character) gets the same tone on the seat's hands. drivers.ts itself is unchanged.
- **Cost:** 0.
- **Pairs:** the same frames as change 1, and `ref-chad-head.png`.

### 3. Chad's lower face (`src/onfoot/cast.ts`, Chad's `face`: data)

- **What:** `width` 1.07 to 1.04, `jaw` 1.2 to 1.0, `chinLen` 1.0 to 1.04, `jawSquare` 0.8 to 0.75.
- **Why:** item 3.
- **Measured on candidates:**
  - jaw 0.98 / chinLen 1.05 / width 1.03 / jawSquare 0.7 measured 1.84 at the mouth, 1.61 at the angle and 1.83 for
    the chin: slightly narrower and longer than the sheet.
  - The value set here sits between that candidate and the one before it.
  - **The shipped value set itself was not measured on the ruler again.** It is shown in `ref-chad-head.png`.
- **Cost:** your LOD 0 at HD went from 201,377 to 200,277 triangles (the bar's stats). The coarse levels are covered
  under change 4.
- **Pair:** `ref-chad-head.png`: the sheet, before, after; cast page, LOD 0, HD look.

### 4. The coarse levels' hands, all eight characters (`src/onfoot/people/person.ts`)

- **What:**
  - New `fillHands(f, rig, t, dropFingers)` and constants `HAND_FILL = 0.25` (of the step) and
    `HAND_FILL_MAX = 0.0085` m.
  - In `buildPerson` → `buildCoarse` → `meshIn`, a level meshed at 2 cm or more with no `handStep` gets the reduced
    field with every hand primitive past its own wrist's seam (by 3 cm; not the carpus, so the cuffs are unchanged)
    let out by min(8.5 mm, a quarter of the step).
  - At LOD 1 the fingers fuse into one mass with the palm.
  - At LOD 2 (`dropFingers`, a step of 5 cm or more) the fingers and the thumb's outer joints are dropped and the palm
    alone is let out. At 6 cm, filled fingers still broke into loose bits.
  - Your own LOD 1 at Low has its own 16 mm hands (pass 1) and is not filled. LOD 0 is not touched.
- **Why:** item 2.
- **Measured (`castcost.ts`, the hand's triangles within 25 cm past each wrist):**

  | Character | LOD 1 hand tris | LOD 2 hand tris |
  | --- | --- | --- |
  | Mateo | 154 to 290 | 9 to 33 |
  | Danny | 80 to 224 | 12 to 45 |
  | Marcus | 154 to 290 | 19 to 37 |
  | Leila | 40 to 201 | 24 to 40 |
  | Jas | 148 to 196 | 12 to 32 |
  | Kate | 106 to 226 | 20 to 32 |
  | Chad | 156 to 254 | 44 to 40 |
  | Chadaline | 98 to 197 | 25 to 38 |

  The lineups show whole hands with no loose fragments at LOD 1 (`ref-N-*.png`), and stubs with no fragments at LOD 2.
- **Cost per body ('phone'):**

  | Character | LOD 1 | LOD 2 |
  | --- | --- | --- |
  | Mateo | 13,193 to 13,329 | 2,064 to 2,092 |
  | Danny | 10,818 to 10,962 | 1,908 to 1,940 |
  | Marcus | 11,555 to 11,691 | 2,216 to 2,236 |
  | Leila | 13,589 to 13,589 | 2,016 to 2,038 |
  | Jas | 11,606 to 11,654 | 1,980 to 2,000 |
  | Kate | 12,388 to 12,508 | 2,204 to 2,216 |
  | Chad | 13,589 to 13,595 | 2,246 to 2,242 (change 5 included) |
  | Chadaline | 12,145 to 12,249 | 2,333 to 2,345 |

  - The mean is about +87 at LOD 1 and +18 at LOD 2.
  - HD's LOD 1 ('high', 28 mm, fill 7 mm): +72 to +132, or 0 to +5 for the two at their cut cap.
  - Leila's and Chad's LOD 1 stay at their clean-cut cap (13,600 less extras). Their larger hands come out of the
    triangles `splitLooks` may spend on cut lines, so their look's cut lines get about 100 fewer triangles (not
    looked at separately).
  - 0 calls.
  - **Tried:** at LOD 2, the 8.5 mm fill with the fingers kept still left loose fragments in the lineup, and a 15 mm
    fill measured +52 to +84 a body (about 1.7k inside at Low). Both were dropped for dropping the fingers.
- **Pairs:** `3-hands-before-low-night-guest.png` / `3-hands-after-low-night-guest.png` (guest 45 "Melissa", Mateo's
  look, LOD 1, from 1.3 m); `4-guests-before-low-night-entry.png` / `4-guests-after-low-night-entry.png`. The lineups
  are in `ref-1` to `ref-8`.

### 5. The pocket square at LOD 1 and LOD 2 (`src/onfoot/people/person.ts`)

- **What:** new `coarseSquare(n, pos, idx)` inside `buildPerson`, joined in `buildCoarse` after `coarseFace`.
  - When `acc.pocketSquare` is set (Chad), it lays a white fold over the left breast pocket on the level's own mesh
    from the front, as `coarseFace` lays the face.
  - It is skinned to the chest and is in the same mesh, so it adds no call.
  - It is 1.7 cm tall against LOD 0's 1.3 so a phone a few metres off still shows it.
- **Why:** item 4.
- **Cost:** Chad's LOD 1 +6 triangles (3 quads), LOD 2 +2.
- **Pairs:** `ref-chad-body.png` (LOD 1 in the Low look at 2.5 m before and after, and LOD 0 at HD); `ref-7-chad.png`.

### The frames' cost

Bar frames, before and after, with the same people drawn in both (36 meshes, 7 or 6 at LOD 1). Calls are unchanged
in every pair.

| Frame (Low) | Before | After | Change |
| --- | --- | --- | --- |
| day entry | 233,057 | 234,209 | +1,152 |
| day pool | 233,405 | 234,587 | +1,182 |
| day third | 232,502 | 233,420 | +918 |
| day close | 235,457 | 236,419 | +962 |
| night entry | 232,226 | 233,274 | +1,048 |
| night pool | 236,759 | 237,777 | +1,018 |
| night third | 231,259 | 232,211 | +952 |
| night close | 235,802 | 236,606 | +804 |

- **Low guest close-up:** 93 / 224,835 to 93 / 228,426 (35 meshes in both). The +3.6k is more than the bodies'
  measured cost and was not explained.
- **Your avatar's LOD 1 at Low:** 13,661 to 13,597.
- **HD third person:** 189 / 792,009 to 189 / 793,118.
- **HD close (frame):** 190 / 792,885 to 192 / 810,552. The pass is 716,918 to 718,081; the rest, and the 2 calls, are
  in the sun's map. Why the map drew more was not established.

## Checks

On frozen copies of the builds: before is 246b940's bar page and game (the bar's code is the same at 8721b0c), after
is 673741a's.

- `npx tsc --noEmit -p tsconfig.json` and `-p tsconfig.game.json`: clean. `npm run build`: one `data-build="owner-test"`
  mark.
- `node tests/sportsbar-s4.mjs --only=budgets --presets=low,hd --page=<copy>` (the rows re-based at 8721b0c):
  - **16 of 16** before and **16 of 16** after.
  - On 246b940 with the old rows it was 10 of 16. That was the crowd switch, before any change of mine (reported to
    the coordinator, who re-based the rows).

  | Low pose (pass, of the row 245.0k; outside 244.3k) | Before | After |
  | --- | --- | --- |
  | door 844x390 | 109 / 242.2k, 36 meshes | 108 / 239.1k, 35 meshes |
  | tv-east | 114 / 230.1k, 32 | 113 / 231.7k, 31 |
  | stall (outside) | 100 / 201.9k, 12 | 100 / 203.9k, 12 |
  | patio (outside) | 86 / 190.6k, 11 | 86 / 192.0k, 11 |
  | overhead 844x390 | 114 / 237.4k, 36 | 113 / 234.5k, 35 |
  | door 390x844 | 107 / 240.7k, 36 | 106 / 237.1k, 35 |
  | overhead 390x844 | 112 / 235.7k, 36 | 111 / 234.9k, 35 |

  - Every Low frame is within 150 calls and 245k (the coordinator's ceiling under the hard 250k). The tightest is
    the after door at 110 / 239.1k frame.
  - In the inside and overhead rows, the after run drew one live person fewer as a mesh: 35 against 36, with one more
    card. Those totals are therefore not the change's cost (a far body is about 2.1k). Why the crowd drew one fewer
    was not established; pass 1 saw the same kind of difference the other way.
  - The outside rows drew the same people: +2.0k and +1.4k.
  - HD passes after: door 564.7k, tv-east 753.3k, stall 330.7k, patio 528.2k, overhead 697.9k and 698.0k. HD frames
    after: 747.1k, 933.2k, 660.0k, 856.1k, 1029.6k and 1029.7k. Every one is within its row; HD drew 69 people meshes
    against 70.
- `BAR_HTML=<copy> node tests/sportsbar.mjs --only=cars`: **3 of 3** before and **3 of 3** after. Low: 4 detailed + 39
  stand-ins = 17.7k in 13 calls, cap 18.3k.
- `GAME_HTML=<copy> node tests/regression.mjs --only=venues,venues-trips,cast-venues,cast`: see the progress log's
  entry (run on both builds after this README was written).
- The pairs' runs: 0 page errors in each.

## Tried and dropped

- **Chad's waist** -0.35 to -0.8, to -1 (with hips -0.3), and shoulders 2.4 to 2.0. Rendered on the cast page at LOD 0,
  none visibly changed the jacket's outline. The suit jacket hangs from the chest (`drapeK` 1.5), so its shape is the
  garment's (garments.ts), not the body's.
- **A 15 mm hand fill at LOD 2 with the fingers kept:** +52 to +84 a body (about 1.7k inside at Low), dropped for its
  cost before it was rendered. An 8.5 mm fill with the fingers kept was rendered and left loose fragments at LOD 2.
- **Pass 1's list (the parked cars, the random guests' faces and shins):** set aside by the new direction before any
  change. One finding for the cars, from the code (`lot57/lot.ts`, `proxyGeometry`): the stand-ins' wheels sit 2 cm inside
  the body's flat side, which reaches down to 16 cm on a sedan, so from the side only the wheels' bottom 16 cm can
  show. A plan with wheel arches cut in the side, recessed wheels and own-colour lamps came to
  about 136 to 144 triangles against the cars check's 152 a stand-in. It was worked out on paper only: not built, not
  measured.

## Left, worst first

1. **Chad's jacket at every level:** rounded, raised shoulders and no waist taper, where the sheet's double-breasted
   jacket is square at the shoulder and suppressed at the waist. This is the suit jacket's drape in
   `garments.ts`, the people builder's geometry: Fable-class under CLAUDE.md's triage.
2. **Chadaline's shrug:** worn from just below the shoulder (`d0` 7.5 cm along the arm) to mid forearm. The sheet's
   sits from mid upper arm to past the elbow, the shoulders bare (garments.ts, the `shrug` branch).
3. **Far feet:** Mateo's LOD 2 has no vertex below the ankle on its left foot, and Leila's far feet are half LOD 1's
   length. Every trouser-wearer's far feet are short (pass 1's item, still open).
4. **Your own 16 mm hands at Low at 1 m:** blade-like fingers and a jagged white cuff (pass 1's Retro ink specks too).
5. **Chad's stubble** is barely visible at LOD 0 (the sheet has a clear shadow). His head reads a little large for the
   body against the sheet. His hair stays the owner's wavy choice (2026-11-23, "too curly"), not the sheet's curls.
6. **The other seven were compared only in the lineups** (`ref-1` to `ref-8`); none of their data was changed.
7. **The parked cars on Retro Low** (pass 1's item 1) and the builder's random guests (not used by any venue).

## Scripts (in `scripts/`)

- `castshoot.mjs`: the cast test page's frames (one character or the eight; LOD; quality; the Low look; variants of
  skin, wear, face and body).
- `castcost.ts`: the eight's triangles at each level, their feet and their hands, in Node.
- `guestpair.mjs`: a guest close up in the bar, the same guest in both builds (`--id`).
- `refpair.py`: a sheet crop beside renders.
- `refsheet.py`: the eight, each beside its sheet, from the cast page's rows.
- `compare.py`: `compare.jpg`.
- Pass 1's `pairs.mjs` made the bar pairs.
