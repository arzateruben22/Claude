# The blocky cast (2026-12-06/07)

The eight characters as blocky toy figures, on foot everywhere the cast appears; then the driving view's hands.

- Brief: `owner-refs/briefs/blocky-cast-build-2026-12-06.md`; the sheets transcribed in
  `owner-refs/briefs/blocky-cast-sheets-2026-12-06.md`; the owner's images (eight four-view sheets, seven face decals)
  in `owner-refs/images/blocky-cast-2026-12-06/`.
- Branch `claude/blocky-cast` (from `claude/pursuit-one`; `origin/claude/pursuit-one` merged in again before the hands,
  f57d7bfc). Not on any link; for review.
- Our own style throughout: rounded matte blocks. No other toy maker's names, marks or likenesses; Mateo's cap carries
  our own OC mark.

## Frames in this folder

| File | What |
| --- | --- |
| `compare.jpg` | Each character: the owner's sheet (top) above the blocky figure's front, three-quarter, side and back (below). Then the venues on a phone. |
| `vv-phone.jpg` | Vega & Vinnie's at 390 x 844, DPR 2, as Kate: Retro Low and HD, 13:00 and 21:00, you (third person) and the crowd. |
| `lot57-phone.jpg` | Lot 57, the same eight frames. |
| `vv-phone-before.jpg` | V&V on the start build (2a437413, the realistic cast), the same eight frames. |
| `portraits.jpg` | The picker's eight portraits, rendered from the blocky figures. |
| `picker.jpg` | The picker on b3, from the suite's own frames: 390 x 844, 1450 x 767, and Leila's turntable front-on at DPR 3. |
| `seat-retro.jpg` | The hands step: the seat on a phone as Kate, Retro Low. The GT, the OC Hypercar and the Rovente, wheel straight and 0.65 rad each way; the realistic hands (b3) above the blocky hands (b5). |
| `seat-ultra.jpg` | The same on Ultra. |
| `seat-cast.jpg` | The eight from the seat (the suite's cast-seat frames, the GT by day, 390 x 844): b3 above, b5 below. |

## What was built

**1. The blocky figure builder** (`src/onfoot/blocky/`, beside `src/onfoot/people/`):

- `geo.ts`: `MeshBuild`, softly bevelled boxes (a per-face bevel grid, tapers, shears, rings, superellipsoid blobs for
  hair and fur), each rigid on one bone, its colour in the vertex colours.
- `spec.ts`: the eight `LOOKS` from the sheets, colour codes as printed (skin, hair, top, outer, bottom, shoes,
  accessories), proportions as shares of each character's height. Chadaline curvy, Marcus tall and broad, Jas petite.
- `figure.ts`: a Look to the skeleton and three levels of detail. The skeleton is the people builder's own
  (`people/body.ts` BONES and PARENT), so its animator, the bar's clip layer and the venues' hold and hand poses drive
  it unchanged. Square head as wide as the shoulders, torso, shoulder blocks, upper and lower arms and legs with the
  knee's seam, block hands with a thumb, shoes with soles; hair, clothes and accessories as blocks.
- `faces.ts`: the faces' atlas (below).
- `person.ts`: `buildBlocky`, the figure behind the people builder's `Person` interface (group, rig, setExpression, say,
  lookAt, play, update, setLod, eyes, stats, dispose). One skinned mesh a level, one draw call each, the people
  builder's coarse-level material with the atlas as its map; blinks and a talking mouth through the atlas's rows.
- `index.ts`: `blockyFor(options)`: every cast member (`cast:<id>` options from `cast.ts` castPerson, crowdPerson,
  staffPerson) is built blocky. `BLOCKY = false` puts the realistic cast back.

**2. Faces as decals.** The owner's seven decals are the textures (Chad, Chadaline, Danny, Jas, Kate, Leila, Marcus;
face 1 is Jas), cropped to the features, 512 px wide WebPs with alpha in `src/onfoot/blocky/decals/`: **187,424 bytes
together** (the single-file game inlines them). One atlas, 256 px a cell: a column a character, rows for the decal, a
blink and a talking mouth (both drawn over the decal in code), and a white row the body samples. Mateo's decal was not
sent: his is the sheets' shared simple face, drawn in code in the decals' style.

**3. Into the game on foot.** `people/index.ts` `buildPerson` sends every cast member to the blocky builder and keeps
the realistic one for everything else (`buildRealistic`, still in the code). So, with no venue code changed:

- your character at Lot 57 and Vega & Vinnie's;
- the crowd (every NPC is one of the eight, `CROWD_CAST`);
- the venues' staff (`cast.ts` staffPerson names them `:staff`, so the figure wears the venue's uniform);
- the picker's turntable and the garage's character card.

The animations those places use (walk, idle, sit, talk, the walk out to the car) run on the blocky skeleton. Lot 57's
worker-built patio crowd samples the atlas (`lot57/crowdview.ts`, one line). The picker's eight portraits
(`src/ui/assets/cast/*.webp`, 320 x 400) are rendered from the blocky figures: 67,876 bytes for the eight (were
89,684). The card's turntable is framed for the bigger head (`castStage.ts`, `CastPicker.tsx`).

**4. The driving view's hands** (the step after; see "The hands step" below).

## Decisions

- **Decals as textures, not traced.** The owner's drawings at 512 px read crisper on a phone than a tracing would, and
  they are exactly the owner's faces. A head is about 100 to 220 device pixels tall on a phone (third person, the
  picker), so a 256 px cell matches the closest view and mipmaps carry the farther ones.
- **Danny's glasses:** the frame is the one drawn on his decal (the owner's). Added in 3D: only the arms (temples) from
  the frame's ends back to the ears (LOD 0 and 1), so the side and three-quarter views show glasses too. No 3D front frame, since
  the decal already draws it (the brief's "no separate 3D glasses unless they read better": the arms are the part the
  decal cannot show).
- **Mateo** gets the shared simple face, drawn in code to match the decals (slab brows, rounded square eyes with a
  black rim, a dark iris and a highlight, a small nose, a smile with curled ends).
- **The realistic builder stays.** `src/onfoot/blocky/index.ts` `BLOCKY = false` puts it back.
- **No venue camera change.** At Lot 57 the walls pull the third-person camera in close; I left the game's camera as it
  is and swept the avatar's heading in the proof script instead.

## Proof (on foot)

All measured on frozen builds in the scratchpad: **base** = the start (2a437413, the realistic cast); **b3** = the on-foot
work (94d461f1); each `top-speed-ultra.html`, `artifact.html` (one `data-build="owner-test"` mark),
`sportsbar/sportsbar.html` and `onfoot/index.html`. Headless Chromium with SwiftShader on 4 shared cores, with another
agent's browser running (the logs record the load).

**Four views beside the sheets** (`compare.jpg`): rendered at LOD 0 from `src/onfoot/test-cast.html` on a dev server of
the same figure code (front, three-quarter, side, back; `&exp=0.66&lit=view`, the key light following the view so the
backs aren't black).

**The venues on a phone** (390 x 844, DPR 2, as Kate; Retro Low and HD; Saturday 13:00 and 21:00):

| Venue, build | Low 13:00 | Low 21:00 | HD 13:00 | HD 21:00 | You (LOD 1) |
| --- | --- | --- | --- | --- | --- |
| Lot 57, b3 | 49 people | 49 | 49 | 49 | blocky (count not read there) |
| V&V, b3 | 42 | 41 | 60 | 70 | 6,004 tris (Low and HD) |
| V&V, base | 42 | 41 | 60 | 70 | 13,200 tris Low, 18,122 HD |

Everyone in every frame is one of the eight (`notCast` 0 in all twelve runs); no page errors. Lot 57, 13:00 Low: Mateo 7,
Danny 6, Marcus 8, Kate 9, Chad 3, Chadaline 4, Leila 6, Jas 6. The crowd frames are the side picked by eye of four
shots round the busiest cluster (the script's brightness pick chose close walls).

**The figures' cost** (the suite's `cast` and `cast-pack` budget checks; the phone budget is LOD 0 90,000 tris and 24
calls, LOD 1 14,000 and 2, LOD 2 2,500 and 1):

| Character | Blocky (b3) LOD 2 / 1 / 0 tris, calls | Realistic (base) LOD 2 / 1 / 0 tris, calls |
| --- | --- | --- |
| Mateo | 540 / 4,704 / 16,324, 1 call each | 2,092 / 12,322 / 75,861, 18 calls at LOD 0 |
| Danny | 744 / 5,296 / 14,928, 1 | 1,940 / 10,207 / 65,864, 21 |
| Marcus | 612 / 4,908 / 13,836, 1 | 2,236 / 10,919 / 67,854, 17 |
| Leila | 816 / 5,400 / 14,656, 1 | 2,038 / 12,686 / 68,512, 20 |
| Jas | 804 / 5,448 / 14,760, 1 | 2,000 / 10,681 / 64,873, 19 |
| Kate | 924 / 6,004 / 17,412, 1 | 2,216 / 11,505 / 68,170, 19 |
| Chad | 768 / 4,840 / 13,608, 1 | 2,242 / 12,885 / 83,850, 21 |
| Chadaline | 876 / 5,536 / 14,904, 1 | 2,345 / 11,420 / 81,439, 18 |

Build time per figure in the suite: 2 to 17 ms a level blocky, against 152 to 3,990 ms realistic (Kate 2+4+7 ms
against 156+759+2,936 ms).

**Download size.** The single-file game: base 4,446 KB of script (+ 7 chunks, 1,615 KB) and 389.7 KB of images
inlined, 6,469,239 bytes; b3 4,418 KB (+ 7 chunks, 1,894 KB) and 605.5 KB of images (the seven decals and the new
portraits), 6,725,126 bytes. The bar page 2,154,155 to 2,438,760 bytes.

## The venues' budgets

**`tests/sportsbar-s4.mjs --only=budgets --presets=low,hd`** (the bar's current budget check, Saturday 21:00, every cap
reached): base **15 of 16**, b3 **16 of 16**. Base's one failure, verbatim: `budgets hd overhead 390x844: the final
look; the pass and the frame within the sums; each shadow map within its row; the post chain measured  pass 200/713.8k
> 222/713.0k`. On b3 that row is 200/421.4k. The pass (calls / triangles) against its row, base to b3:

| Row | Base | b3 | Row's sum |
| --- | --- | --- | --- |
| Low door 844x390 | 109 / 238.1k | 109 / 152.3k | 118 / 245.0k |
| Low tv-east 844x390 | 114 / 235.1k | **118** / 155.1k | 118 / 245.0k |
| Low stall 844x390 | 100 / 202.8k | 100 / 146.4k | 139 / 244.3k |
| Low patio 844x390 | 86 / 190.5k | 86 / 136.4k | 139 / 244.3k |
| Low overhead 844x390 | 114 / 236.0k | 114 / 148.2k | 118 / 245.0k |
| Low door 390x844 | 107 / 237.1k | 107 / 151.3k | 118 / 245.0k |
| Low overhead 390x844 | 112 / 234.9k | 112 / 147.6k | 118 / 245.0k |
| HD door 844x390 | 151 / 561.7k | 149 / 268.7k | 190 / 785.0k |
| HD tv-east 844x390 | 184 / 762.3k | 163 / 284.5k | 190 / 785.0k |
| HD stall 844x390 | 123 / 335.5k | 123 / 221.1k | 176 / 545.0k |
| HD patio 844x390 | 137 / 531.1k | 116 / 227.8k | 176 / 545.0k |
| HD overhead 844x390 | 201 / 706.2k | 199 / 417.0k | 222 / 713.0k |
| HD door 390x844 | 147 / 553.0k | 147 / 264.5k | 190 / 785.0k |
| HD overhead 390x844 | 200 / 713.8k (over) | 200 / 421.4k | 222 / 713.0k |

Triangles fall by about a third on Low and about half on HD. Draw calls are the same except Low tv-east: 118, exactly
its row's sum (base 114). That view drew 36 people's meshes on b3 against 32 on base; each figure is one call either
way, so four more people were in view or not culled there. HD compiles fewer shader programs (225 against 252). The
frame CPU times in these logs are single samples on a loaded, shared machine; I don't compare them.

**`tests/sportsbar.mjs`** (the bar's own checks, every group; `BAR_HTML` the frozen bar page): b3 **148 of 164**.
Base: **146 of 164**. The base run was stopped by the shell's time limit in `shadows at ultra`, so its `shadows`,
`memory` and `shots` groups were run again with `--only=shadows,memory,shots` (65 of 66) and its `cars`, `vv` and
`lot57` groups with `--only=cars,vv,lot57` (12 of 12). Every b3 failure fails on base too:

- 15 in the `budgets` group (S1's first budget check; the progress log of 2026-12-01 records that it counts the crowd
  S3a added later against a row written before there was one, so it fails whatever is built; `sportsbar-s4.mjs` above
  is the current one): `budgets 844x390` and `budgets 390x844`, Low and High door, tv-east and overhead, `pass less the
  people and items ... > 74, 101.4k` (Low) and `> 94, 174.4k` / `> 139, 328.2k` (High); Ultra door, tv-east and
  overhead, `pool-1's map draws 15880 triangles, its table and lamp 684` (390x844: 20584). On base the same rows fail
  with `pool-1's map draws 55191 triangles` (390x844: 74736), and base also fails Ultra stall and patio, which b3 passes.
- `memory: Low -> HD -> Ultra -> HD -> Low comes back to the same textures and geometries, round after round`: b3 `at
  ultra (step 2) the second round reads 193t/163g, the first 191t/163g`; base `192t/163g, the first 190t/163g`.

## The suite: the cast groups

`node tests/regression.mjs --only=cast,cast-venues,cast-pack,cast-pack-venues,cast-seat` (`GAME_HTML` the frozen build):
base **33/33**, b3 **33/33**.

**Checks changed (two):** `cast: the six presets build within the phone budget (LOD 2, 1 and 0)` and `cast pack: both
build within the phone budget (LOD 2, 1 and 0)`. Each also asked that LOD 1 and LOD 2 carry the face as triangles: 60 or
more at LOD 1, 12 or more at LOD 2, in one draw call. That is the realistic builder's face. A blocky figure's face is the
decal, a texture on the head's front, with no feature triangles. For a blocky figure the line now asks that the decal is
there at LOD 0, 1 and 2 and that each level is one draw call. The realistic builder's line is unchanged, and the budget
lines (triangles and calls per level) are unchanged for both.

Noted, not changed: `cast phone: the picker's turntable front-on ... shows Leila's face` passes with the head box's
skin share at 0.193 (floor 0.12). It was 0.482 on b2, before her front locks of hair came down over the shoulders.

## Tried and dropped

- Leila's and Chadaline's front locks as a column of small blocks: they read as beads. Now one long lock a side with a
  curl at its end, and a lower wave of the curtain.
- A closer camera fix at Lot 57 (the walls pull the third-person camera in): left the game as it is; the proof script
  sweeps the avatar's heading for the freest view instead.
- Picking each venue's crowd frame by its brightness spread: it chose close walls and backs. Picked by eye from four
  sides.

## What looks worse

- **The head in a close third person.** The blocky head is as wide as the shoulders, and the figure looks bulkier than the
  realistic one at the same height. At Lot 57 the camera sits close (2.41 m) and Kate covers more of the view ahead
  (`lot57-phone.jpg`; V&V before and after: `vv-phone-before.jpg`, `vv-phone.jpg`).
- **Hair reads as a helmet from behind**, Kate's most: the ponytail is three blocks on a rounded slab.
- **Backs at night** are near-black silhouettes at both venues (flat back faces turned from the lights). The realistic
  figures were dark there too.
- **The side views are thin**: in `compare.jpg` our torsos and heads are visibly shallower front to back than the
  sheets' side views draw them, and the front views a little slimmer (the body's widths are 0.95 of the sheets', for
  neighbours on the bar's stools and benches).
- **Lot 57's crowd frames show few people**: the cluster by the bar is three people; the rest of the 49 are spread
  over the lot.
- **The bar's Low tv-east view** is at its draw-call sum (118 of 118), above.

## What's left (on foot)

- The owner's look at the figures (`compare.jpg`, `picker.jpg`): the hair especially (Leila's and Chadaline's long
  waves and Kate's ponytail are blocks).
- More poses: hands in pockets, a drink held, leaning on the bar; the blocky figure plays the people builder's clips
  as they are.
- The coarse levels: LOD 2 is 540 to 924 triangles against a budget of 2,500; nothing was cut further.
- Faces far away: the decals are mipmapped; not checked at the crowd's farthest LOD 2 distance on a phone.
- The realistic builders stay in the code until the owner has seen the blocky cast; then they can go.
- `PROJECT_OC_HANDOFF.md`'s blocky-cast entry is the coordinator's to update.

## The hands step: the driving view

The owner's "yes make the hands blocky" (the brief's item 4): block fists with a thumb on the rim and each character's
own forearm, sleeve or cuff, watch and rings from the sheets, in every car. `origin/claude/pursuit-one` was merged in
first (f57d7bfc; it changed only `src/ui/LoadingScreen.tsx` in the game's source, so b3 is the hands' baseline).

**Builds:** **b3** = the on-foot commit's build (94d461f1, the realistic arms); **b5** = this step (the blocky arms).
b4 was this step's first build, before the Rovente fix and the forearm's cuts below. One `data-build="owner-test"`
mark in each `artifact.html`.

### What was built

- **`src/onfoot/blocky/arms.ts`** (new): `buildBlockyArms`, on the realistic arms' own contract (`DriverArms`,
  `src/preview/hands.ts`), so `PlayerCar` takes one or the other. The same bones (upper, fore and hand a side), the
  same two-bone reach, the same close-door arm room, the same off-wheel poses (knee, watch, wave) and the same cabin
  sun shade (`hands-sun.ts`).
- **The fist.** Five blocks: the back of the hand, the fingers over the rim's outer edge and round behind it, the
  fingertips, the palm on the inner side, and the thumb along the inner face toward twelve. They are built in the
  rim's own frame and bent along it, and they follow the size of the rim's section under them, so their inner faces sit
  a hair off the leather: the nearest skin is 0.48 mm off the Rovente's leather in the suite (b5). On the shared rim,
  in node, it is 0.58 mm, with none inside. Rings are gold bands across the index and middle fingers.
- **The arms, per character** (`armLookOf`, from `spec.ts` LOOKS, the sheets' colours):

  | Character | Forearm | Watch, bangle, rings |
  | --- | --- | --- |
  | Mateo | short sleeve #292a2d on the upper arm, bare forearm | none |
  | Danny | rolled sleeve #6b7851, bare forearm | steel watch, left |
  | Marcus | short sleeve #bec4ca, bare forearm | none |
  | Leila | long sleeve #b48a5d to the wrist | none |
  | Jas | long sleeve #202124 with the bomber's rib #292a2d | none |
  | Kate | rolled sleeve #8fb4d9, bare forearm | none |
  | Chad | long sleeve #1e2a49 with a white shirt cuff | none |
  | Chadaline | the fur shrug #f5eee1 over the upper arm, bare forearm | gold watch right, gold bangle left, gold rings |

  Without a character (the archetype drivers), the arms come from the driver's look. The Closer wears his shirt to the
  wrist, the Ace his suit with knit cuffs, and the Wrench a rolled work shirt. Gloves, watch, ring and bracelet are
  kept.
- **`BLOCKY_HANDS = true`** in `arms.ts`. Set it to false to bring back the realistic arms; `src/preview/hands.ts` is
  unchanged.
- **`geo.ts`:** a `div` option cuts the flat faces at a spacing. The fists use it so they can bend round the rim, and
  the forearm's long block is cut every 3 cm. **`scarlatta-wheel.ts`:** `GRIP_U` is exported, the Rovente's grip on its
  rim. **`PlayerCar.ts`:** `CarConfig.character`; a change of character rebuilds the arms. **`Game.ts`:** passes the
  playable character's id.

**The Rovente's castings (found on b4, fixed in b5).** On b4, the suite's `scarlatta` cabin check found 43 skin
vertices of the fist inside the bronze castings at rest, up to 20 mm deep (`{"skin in bronze":43}`). They were the palm
and the fingertips, where the castings meet the rim's inner side under the grip. On the Rovente only, the palm now
starts 3 mm toward the driver, and the fingertips behind the rim stop at its inner face. The casting now passes between
the palm and the fingers, as a spoke does. On b5 no vertex is inside at any angle.

**The forearm's cuts (b5).** An uncut forearm block had no vertices between its ends. So at full lock, the suite's
wheel-centre check found no arm vertex over the centre, and the forearm crossing the centre was never measured. The
long block is now cut every 3 cm along its length.

### Frames

- `seat-retro.jpg` and `seat-ultra.jpg`: the seat on a phone (390 x 844, DPR 2) as Kate. The GT, the OC Hypercar and
  the Rovente, with the wheel straight and at 0.65 rad each way (the arrow keys at low speed, paused, the pause sheet
  hidden). b3's realistic hands are on top, b5's blocky hands below.
- `seat-cast.jpg`: the eight from the seat, from the suite's own frames (the GT by day, 390 x 844). b3 on top, b5 below.

### The cockpit's cost

Measured in the seat on a phone (390 x 844, DPR 2) as Kate, with `seat.cjs`. The arms are counted directly. The
frame's draw calls and triangles are the renderer's counts for one draw, every pass included (shadows too). That is
why the frame falls by more than the arms' own triangles on Ultra.

| Preset, car | Arms b3 (realistic): tris, calls, build | Arms b5 (blocky) | Frame b3: calls / tris | Frame b5 |
| --- | --- | --- | --- | --- |
| Retro Low, GT | 51,116, 3 calls, 795 ms (the page's first build) | 12,416, 2 calls, 33 ms | 382 / 552,453 | 370 / 513,649 |
| Retro Low, OC Hypercar | 51,116, 3, 15 ms | 12,416, 2, 17 ms | 404 / 655,622 | 391 / 578,118 |
| Retro Low, Rovente | 51,116, 3, 29 ms | 11,400, 2, 26 ms | 396 / 654,747 | 383 / 575,211 |
| Ultra, GT | 93,248, 3, 967 ms (the page's first build) | 26,976, 2, 70 ms | 1,354 / 4,116,417 | 1,350 / 3,859,009 |
| Ultra, OC Hypercar | 93,248, 3, 23 ms | 26,976, 2, 25 ms | 1,367 / 4,214,823 | 1,363 / 3,957,415 |
| Ultra, Rovente | 93,248, 3, 42 ms | 24,728, 2, 60 ms | 1,352 / 4,298,201 | 1,348 / 4,031,801 |

The blocky arms are 22 to 24 % of the realistic arms' triangles on Low and 27 to 29 % on Ultra, in two calls instead of
three (no nails mesh). Chadaline's metal (watch, bangle, rings) adds a third call. In node: 14,396 tris on phone
quality, 30,812 on high. The forearm's cuts cost 800 triangles on Low and 1,120 on Ultra (Kate on the GT: b4 11,616 and
25,856). No page errors in either preset on either build.

### The suite: the hands' groups

Run on the frozen builds with `GAME_HTML`:

| Command | b3 (realistic) | b5 (blocky) |
| --- | --- | --- |
| `node tests/regression.mjs --only=scarlatta,cast-seat,cast-seat-phone,cast-pack-seat,cast-pack-seat-phone` | **25/25** | **24/25** on the first run (change 2 below); after it, `--only=scarlatta` **14/14**; the other four groups' 11 checks passed in the first run, and no change touches them |
| `node tests/regression.mjs --only=phone '--check=sleeves\|forearms\|steering wheel centre'` | **4/5** | **5/5** |
| `node tests/regression.mjs --only=render '--check=Retro seat view'` | **2/2** | **2/2** |

b3's failure (the realistic arms, before this step), verbatim:

```
FAIL  sleeves from the seat on a phone: in front of the near plane, shaded and creased, not clipped white  straight R: detail 2.25; full lock R: luminance spread 25; full lock R: detail 2.17
```

On b5 the same check passes, with its detail floor not asked of block arms (change 3 below). The block sleeves'
spread is 51 to 118, where the floor is 30.

Before the last two check changes, b5 failed twice, verbatim:

```
FAIL  scarlatta: the hands are clear of the rest of the cabin too (...)  at 0.5 rad the hands are not near the wheel and the cabin: {"a":0.5,"verts":8159,"tested":597,"inside":0,"deepMm":0,"by":{},"blocky":true}
FAIL  steering wheel centre: the arms and hands stay clear of it at full lock both ways (GT, Hypercar, Vela E)  rossini-gt: no arm vertex lies over the centre at either lock (the crossing forearm was not measured)
```

Measured on b5:

- The rim: the nearest skin is 0.48 mm off the leather at every angle (b3: 0.56 mm), with 7,093 to 7,211 skin
  vertices at the rim.
- The cabin: none inside, with 597 to 1,653 vertices within 2 cm of the cabin's other parts (b3: 1,681 to 3,980).
- The wheel centre at full lock: 9 arm vertices over the GT's and the Vela E's centre, with least clearance 148.1 mm,
  and 38 over the OC Hypercar's at 121.4 mm. On b3: 150 and 212 over the GT and the Vela E at 87.7 to 95.7 mm, and 446
  over the Hypercar at 81.8 to 83.2 mm.
- The forearms on an iPhone: seen 100 %; the hands 70.3 to 100 %. The floors are 90 % and 70 %.

**Checks changed (four).** Each change applies to block arms only, read from `arms.group.userData.blocky`; the
realistic arms' lines are unchanged.

1. `scarlatta: the hands hold the rim and are not sunk into it`. The floor of the arm vertices read was 20,000, the
   realistic skin mesh's count; for block arms it is 5,000 (in node, the block arms are 7,900 to 9,316 vertices at
   phone quality). What the check asserts is
   unchanged: none inside the rim, and the nearest within 2 mm.
2. `scarlatta: the hands are clear of the rest of the cabin too`. The same 5,000 vertex floor. The floor of vertices
   tested, those within 2 cm of the cabin's other parts, is a quarter of the realistic one as well: 250, against 1,000.
   Block hands have fewer vertices: b5 tested 597 at 0.5 rad, where b3's realistic hands tested 1,681 to 3,980. What it
   asserts is unchanged: none inside.
3. `sleeves from the seat on a phone: in front of the near plane, shaded and creased, not clipped white`. The detail
   floor (2.6, the mean Laplacian inside the sleeve) measures the realistic sleeve's creases. Block sleeves are
   flat-faced by design and have none. On b4, before the change, the failure read `straight L: detail 1.3; straight
   R: detail 1.26; full lock L: detail 1.35; full lock R: detail 1.04`. For block arms the detail is reported, not asked. The near
   plane, the spread (at least 30; b5 51 to 118) and the clipping are still asked of both.
4. `steering wheel centre: the arms and hands stay clear of it at full lock both ways (GT, Hypercar, Vela E)`. The
   check reads arm vertices over the centre in a band up to 12 cm toward the driver, where the realistic forearm
   crosses (b3: least clearance 81.8 to 95.7 mm). The block forearm crosses higher, 121.4 to 148.1 mm (b5), so the GT's
   band held none of it. For block arms the band reaches 20 cm. Asserted unchanged: some arm vertex over the centre at
   either lock, and every one of them in front of its surface.

### Tried and dropped (hands)

- The first fist closed its palm round the rim's whole depth on every wheel, so on the Rovente it went into the
  castings (above). The palm now stops short there.
- The forearm as one uncut block: it left the wheel-centre check nothing to read. Fixed with the cuts above.
- The b4 seat frames showed the pause sheet (the game is paused to hold the wheel). They were taken again on b5 and b3
  with the sheet hidden.

### What looks worse (hands)

- **The forearms read as long pale planks** (`seat-retro.jpg`, `seat-ultra.jpg`). Flat faces take the light evenly. In
  the turned frames the crossing forearm covers more of the GT's dials than the realistic one did.
- **The fists are small and dark** beside the forearms in these frames, and the thumb hardly shows at phone size.
- **No creases** in the sleeves: their detail is 1.04 to 1.32. That is below the old flat sleeve the owner objected to
  (2026-11-16: 1.97 to 2.23), though their spread of 51 to 118 is well above that sleeve's 20 to 22.
- **The crossing forearm rides higher** over the wheel at full lock than the realistic one: 148.1 mm over the GT's
  centre against 95.4 to 95.7 mm.
- **Rings and nails.** Chadaline's rings are hard to make out at 390 x 844. The blocky hands draw no nails, so the
  driver's own polish (`CarConfig.nails`) is not shown.

### What's left (hands)

- The owner's look at `seat-retro.jpg`, `seat-ultra.jpg` and `seat-cast.jpg`.
- Only the GT, the OC Hypercar and the Rovente are framed. The Brio, the Corsa and the Vela E are covered only by
  checks: the Vela E's wheel centre, the Retro seat view's shadow check of every car, and the node check of the shared
  rim.
- The off-wheel poses (knee, watch, wave) as blocks are not framed.
- Nails on the block fists, if the owner wants the polish back.
