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

## The hands step

In progress on this branch after the on-foot commit; this section is filled when it is checked.
