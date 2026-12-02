# Graphics pass 3: Chad close up, then the crowd's Chads (2026-12-02, branch `claude/gfx-people-3`)

Cut from `claude/pursuit-one` at ce93a85. Nothing published. Notes kept as the pass goes (the container can restart).

**The brief.** The owner, on the default character on foot: "Bro that npc is ugly switch it immediately to our default
chad for right now and also all the npcs should be our character selection and make sure to keep rendering them to get
them looking as close to our reference images", then "keep rendering everything". Pass 2 moved Chad's suit tone, skin
and lower face toward his sheet and filled the coarse levels' hands. Still rough up close: thin, pointed hands; the open
shirt collar breaking into white shards at the neck; the face plain next to his sheet. Order: Chad close up (LOD 0),
then his LOD 1 and LOD 2 (the crowd's Chads, and your own LOD 1 on Low), then Chadaline and the six.

## Status (kept current)

- [x] before builds frozen (bar page and game of ce93a85, in the scratchpad) and the before tests run (below)
- [x] the audit frames (before): Low and HD by day, third person and the close cameras
- [x] change 1 (the avatar's clean cuts) committed
- [x] change 2 (Chad's fuller hands, `handFull`) committed
- [x] change 3 (your avatar's 16 mm hands filled) committed
- [x] change 4 (the shirt collar over the jacket at LOD 0) committed
- [x] change 5 (the oxfords' toe box) committed
- [x] merged origin/claude/pursuit-one at f6fa831 (UI only: the loading screen, the garage); its bar page is byte for
      byte the bar page of ce93a85, so the bar's before frames stand; the game's before was rebuilt at f6fa831
- [x] change 6 (room on the Low frame: the crowd's LOD 1 heads at 15 mm) committed
- [x] the final build's tests (budgets, cars, regression groups) and the progress log entry

## What a phone showed, worst first (the audit, on ce93a85)

The default phone look is Retro Low, where your own Chad is LOD 1 (16 mm hands, clean lines); HD and the close
cameras at HD show LOD 0.

1. **Low, your own Chad: the open collar and the cuffs drawn as staircases of white and grey shards**
   (`1-cuts-before-low-day-face.png`, `...-hand.png`). Measured with `scripts/mixed.ts`: your LOD 1 had 228 uncut look
   boundaries (triangles whose corners carry two colours) at the neck and 183 at the wrists, against 18 and 8 on a crowd
   Chad of the same level. The cause: the clean cuts' budget (`splitLooks`, capped at 13,600 triangles at 'phone') counted
   your avatar's own 16 mm hand meshes (about 1,000 triangles), so it had no room left; the Low look's toon steps drew
   each uncut blend as bands.
2. **Low, your own Chad's hands: claws.** Thin pointed fingers, a dark ink line through the palm, the thumb a spike.
3. **HD (LOD 0): the open collar's leaves stand as white points beside the neck**, angular with grey wedges between
   them and the lapels (`b0-hd-day-face`).
4. **HD (LOD 0): the hands are long and thin**, the fingers splayed, the thumb a long finger; the sheet's hands are
   fuller, the fingers together and curled.
5. **The face at LOD 0**: a bulge under the cheeks toward the jaw, a small mouth, the brows thin against the sheet's
   heavy straight ones; the hair cards' ends ragged above the forehead (the owner's wavy choice stays).
6. **The suit at LOD 0**: the chest reads as a bust under the jacket, the waist as a barrel; the shoes lumpy.

## Method

- Bar frames: `scripts/pairs.mjs` (pass 1's, with close cameras on your own character added: `face`, `neck`, `hand`,
  `hand-front`), the bar's own page, 390 x 844 at DPR 2, week 43 seed 1, 20 minutes on, frozen; day Sunday 12:30, night
  Saturday 21:00. On Low your own Chad is LOD 1 with 16 mm hands and clean lines (`sportsbar/main.ts` buildAvatar); at
  HD third person and the close cameras show LOD 0.
- Reference sheets: `scripts/castshoot.mjs` on the cast test page, `scripts/refpair.py` beside the owner's sheets.
- Per-body costs: `scripts/castcost.ts` (the builder in Node).

## Changes

### 1. Your avatar's clean cuts get their own room (`src/onfoot/people/person.ts`, `buildPerson` → `buildCoarse`)

- **What:** a counter `handTris` (the triangles of LOD 1's own hand meshes, built only when `o.handStep` is set: your
  avatar at Low) is left out of the clean cuts' budget passed to `splitLooks` (`- (idx.length / 3 - handTris)` where it
  was `- idx.length / 3`). Nothing else changes; a body without `handStep` (every crowd member, every staff member, HD's
  LOD 1) builds exactly as before.
- **Why:** audit item 1. With the room, the cuts reach the collar, the shirt's V and the cuffs as they do on a crowd Chad.
- **Measured** (`scripts/mixed.ts`, Chad as your avatar, LOD 1 'phone'): uncut boundaries at the neck 228 to 18, at the
  wrists 183 to 12, in all 1,453 to 947. The crowd Chad is unchanged (942; 18 and 8).
- **Cost:** your LOD 1 at Low 13,597 to 14,617 triangles (+1,020), 0 calls; any cast member as your avatar gains about as
  much. Frames at Low: night third 97 / 237,027 to 97 / 238,047 (36 people meshes in both: the +1,020). Day third
  94 / 233,123 to 92 / 233,718, but the after run drew one person mesh fewer (35 against 34), so that difference is not
  the change's; the night close-up drew 36 in both and measured 240,965 to 240,095 (who was at which level was not
  compared). Only when your avatar is drawn (third person, overhead). LOD 0 and HD untouched.
- **Pairs:** `1-cuts-before-low-day-face.png` / `1-cuts-after-low-day-face.png`; `1-cuts-*-low-night-face.png`;
  `1-cuts-*-low-day-third.png`; `1-cuts-*-low-night-third.png`; `1-cuts-*-low-day-hand.png` (the cuff).

### 2. Chad's hands, fuller and relaxed (`BodyShape.handFull`: `params.ts`; `body.ts` `buildRig` → `buildArm`; Chad's entry in `cast.ts`)

- **What:** a new body field `handFull` (0..1; 0 or unset builds every term exactly as before), set to 1 for Chad only.
  In `buildArm`'s hand: the palm's thickness x1.3 and width x1.05, the carpus thicker (x1.15), the thenar pad x1.35
  thick and x1.2 wide, the hypothenar x1.3; the fingers' radii x1.12, held closer together (their spread x0.4), curled
  more (14/22/12 to 20/32/20 degrees), their tips blunter; the thumb's radii x1.14, its last two joints 8 and 10 %
  shorter, turned down along the index finger (its direction from 0.62/0.62/0.42 along, forward and toward the palm to
  0.85/0.45/0.20) and curled less (10 to 6 degrees a joint): it stood out toward the thigh as a peg.
- **Why:** audit item 4 (and it carries to every level: the field is the hand at LOD 0, the avatar's 16 mm hands and the
  crowd's filled ones). The sheet's hands are full, the fingers together and curled, the thumb down in front of them
  (`ref-chad-hands.png`).
- **Cost** (`scripts/castcost.ts`, Chad): LOD 0 'high' 200,101 to 200,047; LOD 0 'phone' (the picker's budget row)
  83,727 to 83,754; the crowd's LOD 1 13,595 to 13,595 (at its cut cap; its hand triangles 254 to 278, out of the cut
  lines' room); LOD 2 2,242 to 2,242; your LOD 1 at Low 14,617 to 14,716. 0 calls. HD day third frame 189 / 795,150 to
  189 / 795,096. (The HD hand close-up frame measured 193 / 795,932 to 195 / 812,377: its main pass 719,960 to 719,906,
  the rest is the sun's map, as pass 2 saw; why the map drew more was not established.)
- **Pairs:** `2-hands-before-hd-day-hand.png` / `2-hands-after-hd-day-hand.png`; `2-hands-*-hd-night-hand.png`;
  `2-hands-*-low-day-hand.png`; `2-hands-*-hd-day-third.png`; the sheet beside the cast page: `ref-chad-hands.png`.
  (The night pair's frames measured 210 / 817,331 and 210 / 818,979, the main pass 741,227 and 742,471 with 70 people
  meshes in both, against the avatar's -54: the +1,244 is not the change's and was not explained.)

### 3. Your avatar's own Low hands filled (`person.ts`, `buildPerson` → `buildCoarse` → `meshIn`; new `AVATAR_HAND_FILL`)

- **What:** the hand meshes your avatar gets at LOD 1 (`o.handStep`, 16 mm at Low) are meshed from the reduced field
  with every hand primitive past its wrist let out by `AVATAR_HAND_FILL` = 3 mm (pass 2's `fillHands`, which until now
  ran only on the crowd's coarse levels, at a quarter of their step). Only a mesh at exactly `o.handStep`; every other
  body and level as before.
- **Why:** audit item 2. Even with change 2, a 2 cm finger at a 16 mm step meshed as a thin point with the Low look's
  ink in the gaps. Filled, the fingers close into the hand's mass with the thumb apart (`ref-chad-hands-low.png`:
  the starting point, after change 2, after change 3). Tried at 5 mm: no better than 3 on the cast page, and the
  thumb's notch more ragged from the front.
- **Cost:** your LOD 1 at Low 14,716 to 14,860 (+144; its hand triangles 938 to 1,082). 0 calls. Crowd bodies unchanged
  (13,595 / 2,242). Frames at Low, night third 97 / 238,146 to 97 / 238,290 (36 people meshes in both).
- **Pairs:** `3-avhands-before-low-day-hand.png` / `3-avhands-after-low-day-hand.png`; `3-avhands-*-low-night-hand.png`;
  `3-avhands-*-low-night-third.png`; the sheet: `ref-chad-hands-low.png`.

### 4. The open collar lies over the jacket at LOD 0 (`garments.ts`: `collarLoft`, new argument `over`; `buildGarments`, after its loop)

- **What:** `collarLoft` takes an optional `over` garment: the collar's leaf (its two outer rows) is pushed out of that
  garment's shell to a clearance of 10.5 mm at the back rising to 15.5 mm at the front (`lerp` by the row's place round the
  neck), clear of the lapels, which stand 3.5 to 8 mm off the jacket's shell. At the end of `buildGarments`, a collared
  top (layer 2) under a `suitJacket` has its collar lofted again with the jacket as `over` (the jacket is built after the
  top). Only Chad wears a suit jacket. The coarse levels do not use the loft.
- **Why:** audit item 3. Lofted under the jacket, the leaf went in and out of the lapels' collar ends: white points and
  shards beside the neck from the front, a notched band at the back. Now the wings spread over the lapels' notch, as the
  face sheet's open collar does, and the back is one clean band over the jacket (`ref-chad-collar.png`).
- **Cost:** 0 (the loft has the same 116 vertices and 168 triangles): Chad's LOD 0 'high' 200,047 and 'phone' 83,754
  before and after; LOD 1 13,595, LOD 2 2,242. HD frames: day third 189 / 795,096 both; day face pass 724,250 both (the
  frame 199 / 800,222 to 201 / 816,721: the sun's map again); night face 216 / 823,668 both.
- **Pairs:** `4-collar-before-hd-day-face.png` / `4-collar-after-hd-day-face.png`; `4-collar-*-hd-night-face.png`;
  `4-collar-*-hd-day-third.png` (the back of the collar); the sheet: `ref-chad-collar.png`.

### 5. The oxfords' toe box (`garments.ts` `shoe`: a new `toeBox` region for `oxfords`, unioned on with the sole)

- **What:** for the `oxfords` kind only (Chad's), an ellipsoid in the foot's own frame (centre 0.4 cm out, 6 cm under the
  ankle, 12.5 cm forward; half-axes 4.6 x 3.2 x 9 cm, in s units) is added to the shoe's extra volume beside the sole and
  heel (`Math.min`, blended on by the shell's `kx`); the sole's accent still reads only the sole and heel. The coarse
  levels take it with the shoe's `sdf.extra`, as they take the sole.
- **Why:** audit item 6 (the shoes). The upper followed the foot's own toes and ball 3.5 mm out, so the toe read as
  lumpy, two bumps and creases, a slipper; the sheet's cap-toe oxfords have a smooth, raised toe.
- **Measured** (`scripts/shoeprof.ts`, the left shoe's top above the ground every 2 cm from the heel): from the ball
  forward 8.4, 7.9, 6.9, 6.1, 6.0, 5.6, 4.8 cm before; 8.7, 8.6, 8.4, 8.0, 7.6, 6.8, 5.7 after. Chad's far foot (LOD 2)
  measures 27.7 to 29.1 cm long (`castcost.ts`), LOD 1 30.2 to 30.3.
- **Cost:** the LOD 0 shoe mesh 10,420 to 10,636; Chad's LOD 0 'high' 200,047 to 200,263, 'phone' 83,754 to 83,850;
  LOD 1 13,595 and LOD 2 2,242 unchanged (cap; same count); your LOD 1 at Low 14,860 unchanged. 0 calls. HD feet
  close-up: day 190 / 798,855 to 190 / 799,071, night 205 / 818,242 to 205 / 818,458 (70 people meshes in both): +216.
- **Pairs:** `5-shoes-before-hd-day-feet.png` / `5-shoes-after-hd-day-feet.png`; `5-shoes-*-hd-night-feet.png`; the
  sheet: `ref-chad-shoes.png`. The toe reads smoother from above; the shoe is still lower and shorter than the sheet's
  and has no heel lift of its own (left for later).

### 6. Room on the Low frame: the crowd's LOD 1 heads at 15 mm (`person.ts`, `buildCoarse`; new `COARSE_HEAD_STEP`)

- **What:** at 'phone' (Low), a body with `Look.cleanLod` (all eight, so every guest and staff member) meshes LOD 1's head
  outside the face (the hair, the ears, the cranium and the nape) at 15 mm instead of 13. The face's own 6.4 mm mesh, its
  laid-on features, the body (34 mm) and HD's LOD 1 (10.5 mm) are unchanged; your own avatar (`o.handStep`) keeps 13 mm.
- **Why:** the coordinator's heads-up: on `claude/pursuit-one` at f69de4c the budgets check's Low door 844x390 measured
  245.2k against its 245.0k row. On this machine the starting point measured 241.1k in the check and 243.4k in a second
  run of the same pose (`scripts/doorbreak.mjs`): the crowd's draw varies from run to run. A body's LOD 1 head was 3.2k to
  4.7k of its 11k to 13.6k triangles (`scripts/zones.ts`), a few pixels of hair outline at a phone's 3 to 12 m: the room a
  phone cannot see. 14 mm was measured too (a mean of 436 a body against 15 mm's 869) and left for 15.
- **Cost (a saving):** LOD 1 'phone' per body (`castcost.ts`): Mateo 13,329 to 12,322; Danny 10,962 to 10,207; Marcus
  11,691 to 10,919; Leila 13,589 to 12,686; Jas 11,654 to 10,681; Kate 12,508 to 11,505; Chad 13,595 to 12,885;
  Chadaline 12,249 to 11,420. The Low door pose (`doorbreak.mjs`, the same seven characters at LOD 1 in both runs): the
  LOD 1 bodies 86,735 to 80,500 (-6,235); the pass 243,445 to 235,212 (that run also drew one far body fewer). Bar frames
  at Low with the same mesh counts: day entry 237,074 to 232,408, day third 237,811 to 232,165, night entry 234,667 to
  230,594, night third 236,662 to 231,119; **but which guest stands where differed between the two runs** (the frames show
  other people at the same spots), so these are not exact pairs of the same bodies.
- **Pairs and sheets:** `ref-6-heads-eight.png` (the eight at LOD 1 in the Low look, a phone's camera at 3 m, before and
  after) and `ref-6-heads-near.png` (Leila and Chad at about a metre, front and back): the hair's outline is a little
  blockier at the back at a metre, the faces are unchanged. The bar frames `6-heads-*-low-night-entry.png` and
  `6-heads-*-low-day-third.png` (see the caveat above).

## Builder functions changed

- `person.ts` `buildPerson` → `buildCoarse` (change 1: the clean cuts' budget; `handTris`).
- `body.ts` `buildRig` → `buildArm`, the hand (change 2: `handFull`); `params.ts` `BodyShape.handFull` (new field).
- `person.ts` `buildPerson` → `buildCoarse` → `meshIn` (change 3: `AVATAR_HAND_FILL`, `fillHands` on `o.handStep` meshes).
- `garments.ts` `collarLoft` (change 4: the `over` argument) and `buildGarments` (change 4: the collar lofted again under a
  suit jacket).
- `garments.ts` `shoe` (change 5: `toeBox` for `oxfords`; the shell's extra volume `outerX`).
- `person.ts` `buildPerson` → `buildCoarse`, LOD 1's head mesh at 'phone' (change 6: `COARSE_HEAD_STEP`).

## Checks

Frozen copies in the scratchpad. **Before** is `claude/pursuit-one` at f6fa831 (its bar page byte for byte the one of
ce93a85, where the pass began); **after** is this branch at bdec72e (the six changes and the merge of f6fa831).

- `npx tsc --noEmit -p tsconfig.json` and `-p tsconfig.game.json`: clean. `npm run build`: one `data-build="owner-test"`
  mark (in `artifact.html`; `top-speed-ultra.html` carries none, as the suite expects).
- `node tests/sportsbar-s4.mjs --only=budgets --presets=low,hd --page=<copy>/sportsbar/sportsbar.html`: **16 of 16**
  before and **16 of 16** after. Every Low frame after is at or under 235.6k (the hard limit 150 calls / 250.0k, the rows
  245.0k). The same people meshes were drawn in every row before and after.

  | Low pose (row 245.0k; outside 244.3k) | Before | After |
  | --- | --- | --- |
  | door 844x390 | 109 / 241.1k | 109 / 235.6k |
  | tv-east | 114 / 233.8k | 114 / 229.8k |
  | stall (outside) | 101 / 205.9k | 101 / 199.5k |
  | patio (outside) | 87 / 194.1k | 87 / 189.6k |
  | overhead 844x390 | 114 / 236.4k | 114 / 235.1k |
  | door 390x844 | 107 / 240.6k | 107 / 233.0k |
  | overhead 390x844 | 112 / 236.9k | 112 / 233.7k |

  HD frames before / after: door 205 / 749.2k both; tv-east 238 / 935.2k and 935.4k; stall 213 / 662.1k both; patio
  224 / 857.9k and 858.3k; overhead 288 / 1033.3k both, and 287 / 1031.5k and 1028.7k; door 390x844 202 / 735.6k both.
  (The coordinator measured Low door 844x390 at 245.2k on f69de4c; this machine's runs of the starting point gave 241.1k
  in the check and 243.4k in `doorbreak.mjs`: the crowd's draw varies from run to run.)
- `BAR_HTML=<copy>/sportsbar/sportsbar.html node tests/sportsbar.mjs --only=cars`: **3 of 3** before and after (Low: 4
  detailed + 39 stand-ins = 17.7k in 13 calls, cap 18.3k).
- `GAME_HTML=<copy>/top-speed-ultra.html node tests/regression.mjs --only=venues,cast-venues,cast-pack-venues,cast,cast-pack`:
  **43/44** before and **43/44** after, the same checks passing. The one failure is the same in both, already there
  before this pass (the 01 check expects the crowd's 01-based members in tees, jeans and sneakers with varied tints; since
  the owner's "all the npcs should be our character selection" the crowd is the eight in their picker outfits): "cast: 01
  follows the owner's reference of 2026-11-15 (...); the crowd's 01-based looks follow it". The phone budget rows
  (LOD 2 / 1 / 0, 'phone'): Chad 2,242 / 13,595 / 83,727 to 2,242 / 12,885 / 83,850; the six's LOD 1 as in change 6;
  every LOD 0 of the six unchanged.
- Every `pairs.mjs` run of the pass: 0 page errors.

## Tried and dropped

- **Your Low hands filled by 5 mm** (change 3): on the cast page no fuller than 3 mm, and the notch between the thumb and
  the hand more ragged from the front. 3 mm kept.
- **The thumb turned in toward the palm** (change 2's first try: its palm-ward share kept, 8 degrees more curl a joint):
  it poked out toward the thigh as a peg. Replaced by the thumb turned down along the index finger.
- **The collar's leaf over the jacket at one clearance, 10.5 mm** (change 4's first try): the lapels' collar ends came
  through the leaf's front corners as black specks. Replaced by 10.5 mm at the back rising to 15.5 mm at the front.
- **A smaller toe box** (change 5's first try, 2.4 cm half-height): the profile barely moved. 3.2 cm kept.
- **The face's fields on the cast page** (Chad, LOD 0: `jawSquare` 0.5 and 0.4, `cheekFill` 0.25, `jawRise` 0.65,
  `hooded` 0.7, `brow` 1.65, `cheeks` 0.85, alone and together): the head shots changed by 400 to 6,000 pixels of
  500 x 600 and none read as a clear step toward the face sheet. No face data was changed.
- **Room on the Low frame by the clean cuts' caps** (change 6's alternatives, `castcost`-style trial, not committed): LOD 1's
  cap at 13,000 saved only on the three at their cap (Chad 600, Leila 600, Mateo 322) and took their hairline's cuts;
  LOD 2's cap at 2,200 saved 4 to 134 on four characters. A 14 mm head saved half of 15 mm's (a mean of 436 a body).

## Left, worst first

1. **Chad's face at LOD 0 still reads plain next to his sheet** (the brow's depth, the set of the eyes, the lower face's
   bulge below the cheeks). The face's fields alone did not move it (above); it is the head field's shapes (`head.ts`),
   Fable-class under CLAUDE.md's triage.
2. **The suit's shape at every level:** rounded, raised shoulders, the chest reading as a bust, a barrel waist (pass 2's
   item 1; the suit jacket's drape in `garments.ts`, Fable-class).
3. **Your Low cuffs:** dark wedges of the jacket sleeve's coarse triangles cut into the white cuff
   (`ref-chad-hands-low.png`).
4. **The crowd Chad's LOD 1 collar at the back of the neck:** white bits remain (`ref-6-heads-near.png`, the back), and
   small white wedges at the collar's sides on your own (`1-cuts-after-low-day-face.png`).
5. **The shoes:** smoother, but still lower and shorter than the sheet's oxfords, with no heel of their own.
6. **Chadaline and the six:** not started (only change 6's 15 mm heads touch them).
7. **Not explained:** the HD close-ups' sun map drawing up to 16.5k triangles more in some after frames with the same
   main pass; the crowd putting other guests at the same spots from run to run (change 6's frames).

## Scripts (in `scripts/`)

- `pairs.mjs`: pass 1's bar frames with close cameras on your character (`face`, `neck`, `hand`, `hand-front`).
- `castshoot.mjs`: pass 2's cast page frames; `--root=` serves another copy of the source (the frozen starting point).
  The cast page (`src/onfoot/test-cast.ts`) gained `&avatar=1` (your avatar's options) and `shot('handR<deg>')`.
- `castcost.ts`: the eight's triangles per level (LOD 0 now in Node too, with a stand-in canvas; `PARTS=1` each mesh;
  `WHITE=1` the white pieces at the neck and wrists); a fourth argument `avatar` builds them as your own.
- `mixed.ts`: a coarse level's uncut look boundaries at the neck and the wrists.
- `shoeprof.ts`: a shoe's side profile.
- `zones.ts`: a coarse level's triangles by zone (face, head, hands, body).
- `doorbreak.mjs`: the budgets check's Low door pose with the frame's draw breakdown and the people drawn.
- `refpair.py`, `refsheet.py`, `compare.py`: pass 2's sheets.
