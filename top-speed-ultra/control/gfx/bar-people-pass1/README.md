# Graphics pass 1: Vega & Vinnie's and the people (2026-12-01, branch `claude/gfx-bar-people`)

The brief: `owner-refs/briefs/graphics-passes-2026-12-01.md`, item 2 (the owner: "Keep rendering freeway graphics and
Vega vinnies and the npcs"; the freeway and the cars are other passes). Cut from `claude/pursuit-one` at c2ee7fe.
Nothing published. Every frame here is the bar's standalone page (`npx vite build --config
src/onfoot/vite.sportsbar.config.ts`) in headless Chromium (SwiftShader) on a phone: 390 x 844, deviceScaleFactor 2,
Retro Low (a new player's default), the crowd seeded (week 43, seed 1, 20 minutes fast-forwarded), the scene frozen for
each shot. "Day" is Sunday 12:30, "night" a packed Saturday 21:00. Triangles and draw calls are `__onfoot.stats()`'s
frame figures; they are draw counts in a software renderer, not a phone's frame time (no phone was measured).

## The audit (before any change)

48 frames at Low (the phone tour's 13 stops, top-down, the lot, your own character close and from behind, guests at 2
and 4.5 m; by day and on a packed night) and 12 at HD at night, 390 x 844 at deviceScaleFactor 1 (`scripts/shots.mjs`),
0 page errors.
Ranked, worst first:

1. **The far-detail guests' legs** (LOD 2, every guest beyond the nearest 7 at Low, beyond 17 at HD): thin dark shins
   that break in the middle, feet short or missing, 3 to 10 m away, in nearly every frame inside, day and night. The
   6 cm mesh misses a 5 cm ankle. Measured on the builder's 12 random guests: 6 of 192 slices of shin with no leg,
   shins 0.77 of LOD 1's width, feet 0.78 of its length; on 18 of the bar's own crowd: 3 of 288, 0.90, 0.66.
2. **Your own character in third person at Low** (LOD 1, 34 mm): a ragged grey zigzag where the white shirt meets the
   trousers, the sleeves smeared into the hands, the hands pointed blobs.
3. **The parked cars on Low**: 27 of 31 by day (the 4 nearest are detailed) are a box with a dark box on top and four
   black 8-sided drums (128 of their 152 triangles were the drums). The first thing you see on arrival and from top-down.
4. **The patio's chairs at Low**: solid 42 cm black cubes under a back (by design for Low, but they are the patio's
   foreground on a phone, and the owner's night photos are of that patio).
5. **The lot at night**: black between the pole lights (a 6 m pole's pool of light, its texture down to a quarter at
   60% of its 6.6 m radius, lit about 4 m round its foot; the poles stand 12.5 m apart), at Low and HD.
6. The nearest guests at LOD 1 (34 mm on a phone): claw-like hands and blocky sandals; costs about 1k triangles a person
   to fix, 7 people at Low: over budget. Not done.
7. Far-detail faces are blank ovals (no eyes or mouth) on the builder's random guests; the bar's crowd (the cast's bodies)
   has the cast's coarse face. Not done.
8. Low's ink (Retro pass) leaves dark specks along some garment edges and fingers (S4's known one). Not done.
9. HD: nothing new at the level of the above; at night the lot is as dark as at Low (item 5 covers both).

## The changes

Before frames are the build at c2ee7fe; each after frame is the build with that change and the ones above it (the
pairs are 390 x 844 at deviceScaleFactor 2, PNG, in this folder). Costs are per change; the whole frame's numbers are
under "Checks".

### 1. Far-detail guests' lower legs (`src/onfoot/people/person.ts`, `src/onfoot/people/lod.ts`)

- **What:** for a body with bare shins (no jeans, trousers, cargo, work or suit trousers), LOD 2 meshes the legs from the
  soles to 80% of the way to the knee at 5 cm instead of 6 cm, the two meshes overlapping by 5 cm with the coarse one
  pulled 2 mm in under the fine one, and the surface let out by up to 1 cm round the ankle (fading over 10 cm). New:
  `LodField.setGrow` (lod.ts), `FAR_LEG_STEP`, `FAR_ANKLE_GROW`, `LONG_BOTTOMS` and a `pullIn` helper (person.ts).
- **Why:** item 1. The broken legs in the audit frames I looked at closely were bare shins, and so were all three
  bodies with gaps in the crowd sample (the rule took them to 0 and left everyone else's legs as they were).
- **Measured** (`scripts/lodcost.ts`, Node, the builder itself): the bar's crowd sample, 0 of 288 slices without a leg
  (3 before), the narrowest slice 0.81 of LOD 1's width (0 before). Feet of trouser-wearers unchanged (0.69).
- **Cost:** the crowd's LOD 2 bodies 2,005 to 2,041 triangles on average (+36; a bare-shin body about +200); 0 draw
  calls. Doing every body (also tried, below) left the Low overhead pose at 231.6k of its 232.0k row.
- **Pairs:** `1-legs-before-night-entry.png` / `1-legs-after-night-entry.png` (the guest in shorts at left; the
  people beyond the pool table differ a little between the two builds' crowds); `1-legs-before-day-pool.png` /
  `1-legs-after-day-pool.png` (the guest walking toward you, the same crowd). Frames: 108 calls / 227,109 to 108 /
  229,085 triangles; 104 / 228,557 to 104 / 229,505.

### 2. Your own character at Low: clean hem and cuffs, hands (`src/onfoot/venues/sportsbar/main.ts`, `person.ts`, `params.ts`)

- **What:** at Low only (HD and Ultra show LOD 0 in third person), your LOD 1 is built with two new options:
  `cleanLines` (the cast's clean-line cut, `splitLooks`, without the rest of `Look.cleanLod`) and `handStep: 0.016` (the
  hands meshed on their own at 16 mm past the wrist seams, running 3 cm under the sleeve with the body pulled 1.5 mm in).
- **Why:** item 2, the owner's "ragged hem and hands".
- **Cost:** the default driver's LOD 1 7,810 to 9,604 triangles (+1,794; the female 7,438 to 9,023), 0 draw calls; only
  in third person and overhead (first person draws no body at Low). 12 mm hands were tried: +0.8k more and only a little
  better at third-person distance.
- **Pairs:** `2-avatar-before-day-third.png` / `2-avatar-after-day-third.png` (third person, as you play);
  `2-avatar-before-day-close.png` / `2-avatar-after-day-close.png` (a camera 1 m away: the hem, cuffs and hands).
  Frames: 95 / 219,015 to 93 / 218,670; 99 / 223,027 to 97 / 222,646 (the after crowd drew 34 people as meshes
  against 36, so these totals are not the change's cost; the avatar's own count is above).
- **Not fixed:** at 1 m the hands still show the Retro ink's specks along the fingers; the loafers show skin at the
  instep (no socks in the builder).

### 3. Parked cars' stand-ins (`src/onfoot/lot57/lot.ts`, `proxyGeometry`)

- **What:** each stand-in is the car's own side profile from its spec (bumper, hood, raked windscreen, roof, back glass,
  deck), a glasshouse narrower than the body with dark glass and a painted roof, dark bumper bands, and 8-sided wheels with
  only their outer faces and treads.
- **Why:** item 3.
- **Cost:** 140 triangles a stand-in, from 152 (`scripts/standins.ts`); the same 5 instanced draws. The `cars` check's
  cap (152 a stand-in) still holds.
- **Pairs:** `3-cars-before-day-top-down.png` / `3-cars-after-day-top-down.png` (the talk caption hidden in both);
  `3-cars-before-day-lot.png` / `3-cars-after-day-lot.png` (the far ones, past the white car on the right). Frames:
  101 / 214,989 to 101 / 217,418; 73 / 177,237 to 72 / 179,994 (changes 1 and 2 are in these after builds too).
- Lot 57's page uses the same class, so its far cars change the same way.

### 4. The patio's chairs at Low (`src/onfoot/venues/sportsbar/venue.ts`)

- **What:** Low's chair is a seat on four thin legs under its back, as the HD chair stands (the seat 1 cm under HD's).
- **Why:** item 4.
- **Cost:** 52 triangles a chair from 24: +784 for the patio's 28, 0 draw calls (the same batch). Measured between two
  earlier builds that differed only by this change and the lot light (which adds no triangles): the night lot view
  185,203 to 185,987.
- **Pair:** `4-chairs-before-night-patio.png` / `4-chairs-after-night-patio.png` (the near chair had a guest in it in
  the before run's crowd). Frames: 77 / 181,739 to 77 / 179,975.

### 5. The lot's light at night (`src/onfoot/venues/sportsbar/main.ts`, `mats.ts`)

- **What:** each pole light's pool on the ground 1.8 times the pole's height across its radius (from 1.1) and its
  opacity 0.5 at full night (from 0.42).
- **Why:** item 5.
- **Cost:** 0 triangles, 0 draw calls (the same seven quads, only their size and opacity change); more fill (additive,
  about 2.7 times the area) on a phone, not measured.
- **Pair:** `5-lot-light-before-night-lot.png` / `5-lot-light-after-night-lot.png`. Frames: 77 / 184,372 to 77 /
  184,902 (changes 1 to 4 in the after build).

## Checks

All on frozen copies of the builds (the bar page at c2ee7fe and with this pass, f41173a; the game the same).

- `npx tsc --noEmit -p tsconfig.json` and `-p tsconfig.game.json`: clean. `npm run build`: the artifact page has one
  `data-build="owner-test"` mark.
- `node tests/sportsbar-s4.mjs --only=budgets --presets=low,hd --page=<bar copy>`: **16 of 16** before and **16 of 16**
  after. The pass (and at HD the frame) against each row:

  | Pose (Saturday 21:00, caps reached) | Row: pass (frame) | Before | After |
  | --- | --- | --- | --- |
  | Low door 844x390 | 118 / 243.0k | 108 / 230.5k, 35 people meshes | 109 / 235.7k, 36 |
  | Low tv-east (third person) | 118 / 243.0k | 113 / 218.0k, 31 | 114 / 223.8k, 32 |
  | Low stall | 139 / 244.3k | 100 / 198.9k | 100 / 199.4k |
  | Low patio | 139 / 244.3k | 86 / 186.8k | 86 / 178.6k |
  | Low overhead 844x390 | 118 / 232.0k | 113 / 220.3k, 35 | 114 / 225.9k, 36 |
  | Low door 390x844 | 118 / 243.0k | 106 / 229.0k | 107 / 233.6k |
  | Low overhead 390x844 | 118 / 232.0k | 111 / 220.5k, 35 | 112 / 225.9k, 36 |
  | HD door 844x390 | 190 / 715.0k (294 / 888.0k) | 149 / 546.9k (205 / 714.8k) | 151 / 543.1k (207 / 709.2k) |
  | HD tv-east | 190 / 715.0k (294 / 888.0k) | 181 / 688.2k (236 / 857.1k) | 182 / 688.9k (237 / 854.9k) |
  | HD stall | 176 / 500.0k (328 / 854.6k) | 123 / 321.9k (213 / 635.9k) | 123 / 330.7k (213 / 652.5k) |
  | HD patio | 176 / 500.0k (328 / 854.6k) | 135 / 482.2k (222 / 801.1k) | 135 / 481.7k (222 / 801.9k) |
  | HD overhead 844x390 | 222 / 713.0k (374 / 1014.5k) | 199 / 670.5k (287 / 989.0k) | 200 / 678.8k (288 / 1000.7k) |
  | HD door 390x844 | 190 / 715.0k (294 / 888.0k) | 146 / 541.6k (202 / 711.8k) | 147 / 541.0k (203 / 707.1k) |
  | HD overhead 390x844 | 222 / 713.0k (374 / 1014.5k) | 199 / 679.1k (287 / 997.6k) | 200 / 685.2k (288 / 1007.2k) |

  Low's whole frame stays inside 150 calls and 250k triangles at every pose (the tightest, Low door 844x390, 110 /
  235.7k). In every inside and overhead row of the after run one more of the 36 (HD 70) live people was drawn as a mesh
  than in the before run (36 against 35; HD 70 against 69), which is one draw call and a whole far body (about 2k
  triangles) of each difference; why the crowd drew one more was not established (the two runs are the same seed and
  steps; the crowd has differed a little run to run before). The Low patio pose drew one LOD 1 person fewer.
- `BAR_HTML=<bar copy> node tests/sportsbar.mjs --only=cars`: **3 of 3** after (Low: 4 detailed + 39 stand-ins =
  17.7k in 13 calls, cap 18.3k; HD 12 + 31 = 36.4k in 18, cap 41.9k; Ultra 36 + 7 = 208.6k in 20, cap 209.9k).
- `GAME_HTML=<game copy> node tests/regression.mjs --only=venues,venues-trips,cast-venues`: **19/19** before and
  **19/19** after (Lot 57 and the bar mounted from the game, walks, round trips with no renderer or heap growth, the
  cast as the avatar and the crowd, no page errors).
- The pairs' own runs (`scripts/pairs.mjs`): 0 page errors in each.

## Tried and dropped

- Finer legs for every far body: a 4 cm step to the knee (+415 triangles a body on the random guests) and a 4.5 cm step
  to 45% of the way (+301 on the bar's crowd) had the best widths; a 5 cm step to 35% of the way for every body (+181
  on the crowd, with the 4 cm ankle fade and 16 mm hands, chairs and lot light) was built and measured at 231.6k of the
  Low overhead row's 232.0k (16 of 16, by 0.4k): too close, so bare shins only.
- A 2 cm overlap at the legs' seam: the floor showed through in specks there (the first after frames). Now 5 cm.
- A 4 cm fade on the ankle's let-out: the lower shin pinched to half its width just above it. Now 10 cm.
- 12 mm hands for your character (see 2).

## Scripts (in `scripts/`)

- `shots.mjs`: the audit frames (stops, people close-ups) with the frame's calls and triangles.
- `pairs.mjs`: the before-and-after frames (seeded crowd, frozen scene).
- `lodcost.ts`: the people's LOD triangles and the legs' slice measure (`random` or the bar's `crowd`), in Node.
- `standins.ts`: the parked cars' stand-in triangles and face directions, in Node.
