# OC Chad: skeleton, skinning and the game's GLB path (2026-11-30)

Fable prompt K. Branch `claude/chad-3d`. The inputs in `01_Source_GLB/` are unchanged (SHA-256 before and after:
V1 `cb0a51e5…e533`, V2 `d62db806…26e4`). Free tools only; nothing was uploaded anywhere (no Mixamo).

**Status against the owner's decision.** While this ran, the owner decided in another chat to stay with the
code-built Chad and add sunglasses later (`04_Decision_2026-11-29.md`), after that chat's texture, sunglasses and head
passes on V2 (`02_Textures_Materials_Sunglasses.md`, `03_Head_Hair.md`) did not reach the reference's face. This
document agrees with that decision (section 5) and nothing here changes the game's Chad: the GLB path is off by
default and the code-built Chad is both default and fallback. What stays useful whatever happens to the GLB Chad:
the shared loader (the hypercar's GLB needs it), the finding in section 1 (the hypercar's TRELLIS mesh should be
checked for the same thing), and a rig-and-skin tool that takes any future character mesh in under a minute.

What exists now, and how each was checked:

| Piece | State | Checked by |
| --- | --- | --- |
| A 26-bone skeleton fitted to V2, same bones and rest rule as the people builder | built | `rig/chad_skeleton.json`; the runtime refuses a file that breaks the rule |
| Skin weights for the fused mesh (a geodesic voxel binding with six clothing rules) | built | test-pose renders in the game's own runtime (`rig/previews/`) |
| Skinned, packed tier files (Ultra / HD / Low) | built from the other pass's cleaned-up P5 model, with this chat's head pass on top: curl locks, wayfarers, a lower hairline, a narrower jaw, stubble (section 4, "Tier files") | `rig/export.json`, the suite's `onfoot` group, `likeness/glb_p5_in_game.jpg` |
| Baked LODs with new UVs and normal maps (`scripts/chad_lods.py`) | **not finished** (`lods/README.md`) | — |
| One GLB loader shared with Fable prompt H, a GLB person behind a flag, code-built Chad as default and fallback | built | `npm test -- --only=boot,onfoot,phone`: 66/67, the one failure the known phone sleeves check; the new `onfoot` group 11/11 (`PROJECT_OC_PROGRESS.md`); in-game frames in `rig/previews/in_game.jpg` |
| Sunglasses, curls and ear studs as separate meshes on the head bone | in the tier files: wayfarers and curl locks built by `scripts/chad_p5.py`, the other pass's studs | `likeness/glb_p5_in_game.jpg` |
| Facial likeness | **not achieved** (see "Likeness") | `rig/previews/likeness.jpg` |

## 1. A finding the audit missed: V2 is a stack of nested shells

Measured, not assumed (`scripts/chad_visible.py`, exact ray casts against the mesh):

- Only **77,510 of V2's 293,386 triangles (26.4 %)** can be seen from outside with backface culling on (128 rays a
  face; 32 rays keep 65,996 and leave pinholes in the curls). The visible surface is 3.15 m² of the file's 9.7 m².
- All 100 floating parts of the welded file are hidden, the "pocket square" part included: the white square the
  player sees is texture on the jacket's outer wall (found by the LOD pass, `lods/README.md`).
- On a ray through the left sleeve the layers are: the black outer wall, a black wall facing inward 2–3 mm under it,
  then a skin-coloured shell (facing out, then in) 4–10 mm deeper. About half the faces of any patch face inward.
- About 40 % of the 4K atlas is skin-coloured fill that belongs to those hidden walls.

Consequences:

- The triangle budgets apply to the visible surface. **Ultra needs no decimation at all**: the visible surface is
  already inside 60–100k.
- The visible surface is a patchwork (about 23,000 open edges, most of them in the hair) on an atlas of thousands of
  tiny charts. That is what broke both attempts at textured lower tiers (section 4).
- Any tool that samples the texture per vertex reads fill colour a third of the time. The rig tool classifies skin,
  cloth and gloss from visible triangles only.
- The audit's "101 parts, 5,055 open edges" describes the whole stack, not the surface the player sees.
- Where an inner wall shows through an opening (under the jacket hem, inside the cuffs and trouser hems) it carries
  skin-coloured fill. That is a texture fix (Opus queue), not a rig problem.

## 2. The skeleton

**Rule: the GLB's skeleton is the people builder's own**, bone for bone (`src/onfoot/people/body.ts` `BONES`,
`PARENT`), so nothing is retargeted. There is no name map to keep in step because the names are identical.

| # | Bone | Parent | Joint (m, game frame) | How it was placed on V2 |
| --- | --- | --- | --- | --- |
| 0 | root | — | 0, 0, 0 | the ground between the feet |
| 1 | hips | root | 0, 0.991, −0.031 | 2 cm above the hip joints |
| 2 | spine | hips | 0, 1.141, −0.045 | 26.5 % of hips→neck (the builder's own proportion) |
| 3 | chest | spine | 0, 1.321, −0.051 | 58.2 % of hips→neck |
| 4 | neck | chest | 0, 1.558, −0.056 | 3 cm above the shoulder's top surface, at the neck column's centre |
| 5 | head | neck | 0, 1.666, −0.042 | 6.2 cm above the measured chin (1.604), as the builder sets it |
| 6 / 12 | clavL / clavR | chest | ±0.024, 1.493, −0.021 | beside the sternum, 1.5 cm above the shoulder joint |
| 7 / 13 | armL / armR | clav | ±0.221, 1.478, −0.071 | 6.5 cm inside the jacket's outer shoulder point, 5 cm under its top |
| 8 / 14 | foreL / foreR | arm | ±0.273, 1.193, −0.076 | 54 % of shoulder→wrist, on the sleeve's centre line (the bend in z is there) |
| 9 / 15 | handL / handR | fore | ±0.317, 0.951, −0.011 | 2 cm below where the skin goes into the cuff |
| 10 / 16 | fingL / fingR | hand | ±0.324, 0.857, 0.013 | half way to the fingertips, the four knuckles' middle |
| 11 / 17 | thumbL / thumbR | hand | ±0.313, 0.916, 0.023 | 3.5 cm down and 3.4 cm forward of the wrist |
| 18 / 22 | thighL / thighR | hips | ±0.092, 0.971, −0.026 | level with the wrist of the hanging arm + 2 cm; 4.9 % of the height off centre |
| 19 / 23 | shinL / shinR | thigh | ±0.136, 0.535, −0.042 | half way hip→ankle, on the trouser leg's centre line (the knee is hidden) |
| 20 / 24 | footL / footR | shin | ±0.159, 0.100, −0.063 | 5.3 % of the height, on the leg's centre line |
| 21 / 25 | toeL / toeR | foot | ±0.164, 0.035, 0.072 | the ball: 42 % of the shoe's length ahead of the heel |

The left side is measured on both sides and mirrored (the mesh mirrors to about 1.5 mm). `scripts/chad_rig.py field`
re-measures everything from the mesh and prints the landmarks it used; `rig/chad_skeleton.json` is its output.

### Rest rules (what a character GLB must obey; the runtime checks them and refuses a file that doesn't)

1. **Frame.** Metres, +Y up, the character faces +Z, **+X is his left**, feet on y = 0, origin between the feet. This
   is glTF's own frame and the builder's, so no axis flip exists anywhere.
2. **Translation-only joints.** Every joint node has a translation and nothing else: identity rotation, unit scale.
   A bone's local axes are then the body's axes in the rest pose, which is exactly what the builder's clips assume
   (they are rotations about +x left, +y up, +z forward). This is why the tool writes the GLB itself: Blender's glTF
   exporter gives every bone its own rest rotation.
3. **The rest pose is the mesh's own pose.** V2 stands with the arms **10.3° out** from hanging and the legs **5.7°**
   apart; the builder's own rest is 42°. The pose is not baked to 42° because that would bend a fused suit 32° at the
   shoulder before the first frame. Instead the runtime measures the rest angles from the skeleton and hands them to
   the builder's `Animator`, whose poses are written relative to `rig.armAngle` and `rig.legAngle`. For Chad that is
   lucky: the builder's idle holds the arms 8.5° out, 2° from his rest, so the everyday poses barely deform him.
4. **Names.** The skinned mesh nodes are `<name>_L0`, `_L1`, `_L2` when one file carries several levels. Anything
   else parented to a joint is a rigid attachment (the sunglasses on `head`).
5. **A future A-pose base** (if the owner regenerates Chad): 30–45° arms, legs 5–8° apart, palms to the thighs,
   fingers apart, the jacket hanging free of the trousers. Rule 3 means the runtime needs no change for it.

### What drives it

- `Animator` (`people/anim.ts`): idle, talk, walk, sit, laugh, turn, and the head and neck aim. It reads from the rig:
  `armAngle`, `legAngle`, `heel` (0: the shoes are in the mesh), `dims.thigh`, the hips joint's height and `s`.
  `glbRig()` gives it the builder's rig for Chad's body with those taken from the GLB.
- `ClipLayer` (`engine/sim/clips.ts`): finds bones by name and reads `p.rig.armAngle`, so the bar's clips work as they
  are. A new clip, **`drive`** (hands at nine and three, played with `upper` over `sit`), is the driving pose; it
  works on the code-built people too. Nothing in the venues plays it yet.
- Not driven: the face. A GLB person has no morphs, lids, eyes or teeth. `say()` still runs the speech timing, so the
  hands gesture, but **the mouth does not move**. On this head the baked sunglasses hide the missing blink and gaze.

## 3. Skinning

`scripts/chad_rig.py` (numpy, scipy, Pillow; no Blender, 25 s for the field, 5 s per mesh).

1. **Solid.** The source is voxelised at 6 mm (the arm–torso gap is 38 mm, the leg gap 32 mm). The solid is what an
   outside flood cannot reach once the shell is one voxel thicker, eroded back, so real gaps keep their width:
   597,732 voxels in one part.
2. **Regions.** Each bone gets source lines: its own segment, plus cross bars for the wide trunk bones (a yoke at the
   shoulders and a rib bar for `chest`, a waist bar for `spine`, a pelvis bar for `hips`), so the jacket's side belongs
   to the trunk and not to the arm hanging 4 cm from it. A voxel goes to the bone whose lines are nearest **through
   the solid** (a geodesic distance), never across a gap.
3. **Six rules a fused clothed surface needs**, from the visible triangles' colour and roughness:
   - R1 everything above the jaw plane is the head, rigid (face, eyewear, ears, hair): 56,746 of the 84,638 visible
     vertices (two thirds of what the player sees of him is hair). The plane is 3 cm higher at the nape than at the chin.
   - R2 cloth at the neck (shirt collar, lapel tops) goes to the chest, never the neck; nape hair stays with the head.
   - R3 matt cloth over the shoe is the trouser hem and goes to the shin; the glossy shoe is the foot.
   - R4 the cuffs are the forearm's, not the hand's.
   - R5 the jacket's front skirt below the hip joints goes with the thighs, so a seated thigh lifts it instead of
     coming through it; the back skirt stays with the hips.
   - R6 the armhole: below the armpit the sleeve is the arm's alone and the jacket's side the trunk's alone; the blend
     returns over the 5 cm above the armpit, where the sleeve head joins the shoulder.
4. **Falloff.** A second geodesic pass measures each vertex's distance from every region. The weight is the builder's
   own `exp(−(d/σ)²)` with the builder's own σ per bone (`body.ts` `sigma`, scaled to 1.88 m: 2.6 cm default, 3.7 cm
   upper arm and clavicle, 3.5 cm thigh / hips / spine, 1.1 cm hand, 0.8 cm fingers, 1.5 cm foot), so he bends like
   the code-built people do. Then three smoothing passes over the welded mesh, the head re-pinned, the four largest
   kept and normalised (1.42 influences a vertex on average).
5. **Every tier is skinned from the same field**, so the levels of detail deform alike and a new LOD mesh needs no
   rig work: `chad_rig.py skin --mesh <lod.glb>`.

### Deformation review

Read from `rig/previews/joints.jpg` and `poses_vs_reference.jpg`, rendered by the game's runtime (three.js linear
blend skinning, the same code path the player sees), not Blender.

| Region | What the renders show | Fix | Class |
| --- | --- | --- | --- |
| Shoulders | Clean at rest, idle, walk, talk, drive and at the 42° A-pose. At T (80° above rest) the armpit is a sharp wedge and the sleeve head kinks; at the cheer's 150° the sleeve thins by the shoulder. R6 removed the bat-wing web the first pass had. | Short term: keep GLB Chad to clips whose upper arms stay under about 60° (idle, walk, talk, sit, drive, drink, clap are fine; cheer, arm-pump and groan degrade). Proper: two corrective shapes per shoulder (arm at 90° and 150°) driven by the arm's elevation, **or** an A-pose base. A clean armhole needs **manual retopology**. | corrective shapes (Opus can script the driver; the shapes are a sculpt) / manual |
| Elbows | Smooth to the talk pose's ~75° and the drive pose; the cuff and shirt cuff follow the forearm. Not tested past 90° (groan is 142°). | None for the current clips. Past 110° expect a pinch: one corrective shape per elbow, or a half-angle helper joint. | later |
| Fingers | The four fingers move as one block and the thumb on its own, which is all the builder's 26 bones have. Relaxed hands read well; on the wheel they stay open, not gripping. | A grip needs finger bones (a rig extension for every character, not Chad's alone) or one "grip" shape per hand. | later |
| Hips | Walk is clean from the side and back; the trouser tops follow the thighs, the seat stays with the hips. | None. | — |
| Knees | Walk's 58° bends the trouser leg without collapse; the pressed crease stretches a little. Seated (86°) the knee is sharp but holds. | Weight smoothing only if a close-up shows it. | — |
| Neck | The head and jaw are rigid, the collar stays on the chest and the neck skin twists between them. At the aim's limit (75°) the skin texture stretches and the collar's inner edge shows jagged. | Cap GLB Chad's head yaw at about 50° (one line in his animation settings), smooth the collar's edge weights, paint the collar's inner wall. | weight smoothing + texture |
| Lapels | Stable in every pose: they are chest-rigid and nothing pulls them. The pocket square and buttons ride with them. | None. | — |
| Jacket hem | Standing and walking: the front skirt swings a little with each thigh, which reads as cloth. Seated from the side it lies on the thighs. **Seated from the front the fused front panels stretch into an apron between the thighs.** | Two skirt helper joints, or one seated corrective shape, or the skirt as its own mesh. In a car it is under the dash; on a bar stool it shows. | corrective shape / manual retopology |

General limit: the suit, shirt, skin and hair are one surface with no edge flow. Weights cannot make a sleeve slide over
a shoulder or a jacket hang off a hip. Everything marked manual above is the same job: retopologise the visible
surface into parts (head, hands, jacket, trousers, shoes).

## 4. Runtime

### Files

| File | What |
| --- | --- |
| `src/assets3d/glb.ts` | **The shared loader** (characters now, the hypercar's GLB for prompt H): three's `GLTFLoader` + `MeshoptDecoder`, a cache with in-flight de-duplication and a user count, texture capping, GPU-cost accounting, `instantiate()` (shared geometry and textures, own skeleton and materials), `warmGlb()` (textures uploaded one a frame, shaders compiled before first show). |
| `src/onfoot/people/glbPerson.ts` | A `Person` from a character GLB: checks the rest rules, measures the rig, runs the builder's `Animator`, exposes the same interface. |
| `src/onfoot/castGlb.ts` | The flag, the tier choice, `preloadCastGlb()`, `buildCastPerson()` (GLB when ready, else `buildPerson`, always synchronous), `castGlbReport()`. |
| `src/onfoot/assets/cast/chad/` | The three tier files and one tiny module each, so a tier's bytes load on demand. |
| `src/ui/castStage.ts`, `src/onfoot/main.ts`, `src/onfoot/venues/sportsbar/main.ts` | The picker's turntable and both venues' avatar call `buildCastPerson`. With the flag off they run the code they ran before. |
| `scripts/single-file.mjs`, `package.json` | `npm run build:glb` writes `dist-glb/` with the Low and HD files folded into the page as data addresses. |

### The flag

Two switches, both off by default:

- **Build:** `VITE_GLB_CAST=1` compiles the Low and HD files in (`VITE_GLB_CAST_ULTRA=1` adds Ultra). Without it the
  default page contains **no GLB byte and no loader code** (the suite checks the page's text for it).
- **Player:** `?glb=1` on the address or `localStorage tsu.glbCast = '1'`.

Fallback: the code-built Chad is built first in every case. The GLB replaces him only after the file has loaded, its
skeleton passed the rest rules, and (in the picker) its textures and shaders are warm. A missing file, a failed decode,
a 20 s timeout or a broken rig leaves the code-built Chad in place and records the reason in `castGlbReport()`.

### Tier files (what is in `src/onfoot/assets/cast/chad/` today; `rig/export.json`)

**Since the evening of 2026-11-30 the tier files are built from the other pass's cleaned-up model**
(`exports/OC_Chad_V2_P5.glb`: corrected texture, per-part materials, 268 curl ringlets, chunky sunglasses, ear studs),
by `scripts/chad_p5.py`. P5's body is V2's body in the same frame, so the skeleton and the bind field above fit it
unchanged. The owner had seen the 3D-file Chad in this chat's renders and preferred it to the code-built one.

| Tier | File | Triangles | Surface colour | File size | GPU (measured by the loader) |
| --- | --- | --- | --- | --- | --- |
| Ultra | `chad_L0.glb` | 96,578: body 77,074 (P5's visible surface, five materials, and the face as a sixth part), curl locks 18,564 (300 textured locks), sunglasses 900, studs 40 | P5's 4096² atlas (repaired, the owner's photos projected on the head), the face's own 2048² texture, a 256 × 1024 hair-strand texture | 2.43 MB, meshopt | 2.8 MB geometry + 108 MB textures, 11 draws |
| HD | `chad_L1.glb` | 32,016: body 25,364, curl locks 5,712 (120), sunglasses 900, studs 40 | the face's 2048² texture and the strands; everything else a colour per vertex | 1.02 MB | 0.7 + 22.7 MB (a phone: 6.7 MB after the 1024 cap), 6 draws |
| Low | `chad_L2.glb` | 9,460: body 6,900 (HD's face kept whole), curl locks 1,620 (48), sunglasses 900, studs 40 | the face's texture at 1024², the strands at 128 × 512, vertex colours elsewhere | 316 KB | 0.2 + 5.7 MB, 6 draws |

- All three are inside the pack's suggested budgets now (Ultra 60-100k, HD 20-35k, Low 5-10k). Ultra was 121,754 while
  it carried P5's ringlet ribbons, which needed about 42k triangles and still read as zigzags.

**The head pass (2026-11-30, late; the owner: "keep rendering Chad").** Every item is an option of `chad_p5.py`, so
each can be compared or undone; the values below are its defaults. `rig/export.json` records what was used.

| What | How | Option |
| --- | --- | --- |
| Curl locks instead of P5's ringlet ribbons | 135 coiled tubes (loop 14-22 mm across, strand 6-9 mm, 1.4 to 3 turns), each along a guide path that leaves the hair at a root, runs away from the crown, sags, and stays on the surface it crosses; a third are the fringe, rooted along the front hairline and hanging down the forehead to just above the sunglasses. A lock that would run onto an ear, the neck or the glasses is not made. The lower tiers get the first 50 and 24 of the same locks, a little thicker. Smooth normals, a dark brown per lock, one in six lighter | `--ringlets locks`, `--locks count:sides:segments:thickness` a tier |
| Hairline | P5's forehead is about 75 mm from the sunglasses to the hair at its middle, the photos' about 60. The top 14 mm is painted in the hair's colour with a soft uneven edge (nothing at the temples), under the fringe | with `locks` |
| Hair colour | Lifted from near black as before, then its contrast halved about the median: lifted whole, the light and dark patches read as camouflage | always |
| Sunglasses | Wayfarers built to the photos: two rounded, top-heavy lenses each in its own rim, a high bridge, wings with a silver rivet, and temples swept along the head's side (eight stations from hinge to ear, 0.8 mm off the surface). 900 triangles, the same mesh on every tier | `--glasses wayfarer` (`p5`: the other pass's frames) |
| The baked pair under them | Its front is painted skin, each point in the colour of the clean skin nearest it. Its temple arms are spread over three of P5's materials (it classed by colour). Where an arm stands off the head as a blade (the head's own surface is behind it: 366 faces) it is dropped; where it is fused into the head (196 faces: dropping those opens a hole in front of the ear) it stays, flattened to the membrane between its edges and painted skin. Dark texels the pair left on the nose and temples are healed the same way | with `wayfarer` |
| Jaw | P5 widened the jaw and chin; the owner judged that unlike the photo. P5's head vertices are matched back to V2's by their UVs and moved three quarters of the way back (10,174 vertices, at most 14 mm). The studs follow the ears | `--face 0.25` (1 as P5, 0 as V2) |
| Stubble | A day's growth painted on the jaw, chin and upper lip, soft-edged, the lips left clear | `--stubble 0.35` |
| Mouth | The model's lips are about 28 mm tall with next to no upper lip above them, and red-brown from the nose's base down. That whole band is brought to the skin's colour (its shading kept) and a mouth of the photos' size is painted at the model's own mouth line (55 mm above the chin): an upper lip with a cupid's bow, a fuller lower lip, a dark line between | `--mouth 0.85` |
| Eyebrows | The model has none (the baked sunglasses covered them). Painted over the frames in the hair's dark brown: thick at the nose, a low arch, a thinner dropping tail | `--brows 0.85` |
| **The face's own texture** | P5's atlas is thousands of tiny charts at about one texel a millimetre: it cannot hold a lip line or a brow, and it does not survive simplification, which is why HD and Low had only a colour per vertex and a blur for a face. The face (3,482 faces: forehead to chin, 66° each way from straight ahead; not the undersides of the chin and nose) is unrolled from a cylinder about the head's vertical axis into one clean chart, 6 to 7 texels a millimetre at 2048². Each texel takes its colour from where its point on the head was in the healed atlas, blurred over about a millimetre (the atlas gives every triangle its own tone: a mosaic at this size), and then the hairline, mouth, brows and stubble are painted at the new resolution, by each texel's place on the head (`face_paint`, the same function that paints the atlas). One chart survives simplification, so **every tier wears it** | `--face-texture 2048` (0: none, as before) |

**The head fitted to the photos by measurement (2026-11-30, night; the owner: "keep rendering to closely match our
provided reference image").** `photo_warp` in `chad_p5.py` (`--warp 1`, `--outline fit`). The photos' landmarks were
read off a pixel grid and scaled by the eye-line-to-chin distance (112 mm on the model, taken as the same on the
photos); the model's were measured on shots with no perspective (`tests/chad-glb-shoot.mjs --cams`, an 8 m camera with
a 3.2° field). `likeness/glb_p5_photo_overlay.jpg` is the front photo laid over the model at that scale.

| Measure (mm) | Photo | Model before | Model now |
| --- | --- | --- | --- |
| Top of the hair above the eye line | 130 (front photo) to 148 (profile) | 164 (the hair's mass), 180 with locks | 148 |
| Hair's width | about 220 | 264 | 225 |
| Mouth line above the chin | 47 (both photos) | 55 | 47 |
| Outline's half-width 80 above the chin (cheeks) | 66 | 73.8 | 67.5 |
| ... 63 above | 65 | 69.8 | 64.3 |
| ... 47 above (mouth) | 61 | 68.5 | 60.8 |
| Jaw's edge from the middle, 30 above the chin | 57 | 46 (after the first fit: see the correction) | 57 |
| ... 20 above | 50 | 40 | 48 |
| ... 10 above | 37 | 33 | 35 |
| Neck's half-width under the jaw | 58 | 62 to 72 | 59 to 61 |
| Upper lip behind the nose's tip (profile) | 7 | 19 | 11 |
| Lower lip behind it | 9 | 21 | 12 |
| Fold under the lower lip behind it | 18 | 25 | 21 |
| Chin's front behind it | 15 | 25 | 17 |

The five moves, each a smooth function of a point's place on the head, so parts that share a position move alike and
the studs, locks and sunglasses follow:
1. The head above the brow squashed to 72 % (slope eased in over 2 cm): the model's forehead was 79 mm from brow to
   hairline (a real one is about 60) and its hair far too tall.
2. The hair's overhang past the skull's side pulled in to 80 %.
3. The mouth lowered 7 mm, the nose's base and the chin staying.
4. The width. The head and the neck narrow by a plain factor at each height (0.86 to 0.93; not the shoulders).
   **Correction (the owner: "and his jawline still").** The first fit read the photo's JAW EDGE as its outline and so
   slimmed the neck to 46 mm and pulled the jaw in to a V. Under a millimetre grid (`likeness/glb_p5_jaw.jpg`) the
   photo's neck is 58 mm from the middle, nearly the jaw's own width; the jaw's edge is seen against it only because
   the skin under the jaw is in shadow. That fit is undone; the jaw is move 6.
5. The profile below the nose: three quarters of the measured difference, across the whole front of the lower face
   (the full difference on the lips alone made a muzzle), with the fold under the lip kept so the chin has a front.
6. **The jaw.** Its lower border is a line set by depth (`JAW_Y`: 2 mm above the chin's bottom at the chin, 10 at a
   third of the way back, 19, 28, and 32 at the jaw's corner 120 mm behind the nose's tip, where it turns up to the
   ear). The model's side wall tucked in up to 18 mm over its last 15 mm above that line, so its jaw cut in early with
   no corner under the ear and ran flush into the neck. Along the line: the 2 cm of jaw above it come out sideways to
   the photo's half-width at each depth (58 mm at the corner, 51, 38.5, 27, 14 at the chin), only the wall, not the
   face's front; what is just under it goes in up to 4 mm. **And the shadow is painted** (`--jaw 1`, `face_paint`): on
   the photo the skin just under the jaw is about half as bright as the cheek (107, 74, 56 against 201, 134, 117) and
   back to nine tenths 4 cm down the neck. The game casts no shadow on a face, so that shadow, with a hard top edge
   on the line, is what makes the jaw read on every tier.

7. **The nose's base** (`--nostrils 1`, `--nose-smooth 5`). Under a millimetre grid the nose's size and place already
   matched the photo (tip 86 mm above the chin, base 74, 34 to 38 mm across the wings). What was wrong was the
   surface: each nostril is a HOLE with a ragged rim (what was inside was culled as hidden), through which the game
   showed the dark inside of the head as jagged triangles. The rims are smoothed along themselves and capped 2 mm
   inside; the caps' atlas UVs are a spare patch painted as a nostril (dark at the middle, shadowed skin at the edge);
   the nose's underside gets five rounds of non-shrinking smoothing (plain smoothing pulled the base up 5 mm).

8. **The hair's curls** (owner: "it's for sure looking better but we need to keep rendering"). The photos' curls are
   big and loose: a C or an S of one to two turns, 2 to 3 cm across, the strand a band about a centimetre wide, and
   the hair comes down over the ears to just above the lobes. The first locks were tight springs (2 to 3 turns,
   1.5 cm across, round strands) and read as coils. Now: 220 locks of 0.9 to 2.2 turns, 17 to 27 mm across, the
   strand's section a flat oval lying on the coil like a ribbon's turns; three in ten are the fringe, two in ten hang
   from the hair's lower edge over each ear; near black with one strand in six a lighter brown (a quarter of them
   lighter read as ginger).

9. **The body** (`--body-fit 1`, `body_fields`). The full-body photo against the model at one scale (chin and soles
   level, an orthographic camera): the model was 6 to 10 % wider almost everywhere (the torso 337 mm across against
   317, the deltoids 310 from the middle against 288, the legs 230 against 212) and its shoulder line sat 3 cm high,
   which shortened the neck. A displacement field per bone family, blended by the skin weights, and the joints moved by
   the same fields (the rig stays consistent with the mesh): the torso to 0.94 across (0.92 at the shoulders) and 0.97
   front to back, the shoulders down 30 mm, the neck 30 mm longer; the arms down 25 mm and in 18 to 2 mm from shoulder
   to fingers, their girth 0.88 to 0.92; the legs in 5.5 to 11 mm, their girth 0.89. Every outer width is now within
   7 mm of the photo's (`likeness/glb_p5_body.jpg`).
10. **The owner's photos on the head** (`--photo 0.92`, `photo_project`). The head being fitted to the photos, each texel
   of the face's chart and of the atlas's head takes its colour from the front photo where it faces the front and from
   the profile photo (mirrored for the left side) where it faces the side, all weights soft: how squarely it faces each
   camera, a depth test against the head itself, the photo's skin mask (not hair, shirt, jacket, stud, the photo's own
   sunglasses' arm, whose band is filled from the skin round it), the ear left out (its folds do not land on the model's
   ear). The photos' broad lighting is divided out over 20 mm (the game lights the head itself); the profile's colour is
   matched to the front's where both see the cheek; the skin the photos do not reach is toned to the projected skin.
   Painted afterwards: the brows (the frames hide the photos' own) and a tint of the lips to the front photo's colour.
11. **The ear and the temples.** The profile photo's ear runs down to its lobe 75 mm above the chin; the model's stopped
   at 87: stretched down from its top by 1.34 (the studs follow). The hair comes down to the sunglasses' arm at the
   temples: locks allowed there and the hair's colour painted.
12. **The hair.** The front photo's hair is a dome about 18 cm across at the temples, 244 mm above the chin at the top;
   the model's shell alone was that size and the curls on it made it 25 cm. The shell is drawn in up to 19 mm (the sides
   most, the crown a third as much) and the curls sit on it: now 22 to 23 cm across, 247 mm high. The curls are tubes of
   three sides carrying a strand texture (`hair_texture`; 300 locks at Ultra) whose normals point mostly out from the
   head (lit as one volume: lit on their own they read as noodles), near black with one lock in seven lighter brown.
   Tried and not kept: alpha-cut strand cards (`--hair cards`), which read as wood shavings.
13. **The side and the back, to the profile photo.** The hair comes down the back of the neck to 30 mm above the chin
   (locks from the back's lower edge, the nape's skin in the hair's colour), as on the photo, where it had stopped 45 mm
   higher; the sideburn in front of the ear is the photo's own (taken as it is, hair included); the temple above the
   frame's top corner in the hair's colour; the sunglasses' arms slope down 10 mm to the ears; each stud sits on its
   lobe where the photo has it (75 mm above the chin, 140 mm behind the nose's tip), 1.6 times the source's size.

Also from the photos: the skin's tone brought to the front photo's cheek, 203, 137, 120, taken down 6 % to 190, 128,
111 (the game's lights are brighter than the photo's and washed the first version pink; one gain a channel over all
skin, `--skin`); the lips a little richer than its lips' ratio to the cheek; the stubble (`--stubble 0.26`) lighter
on the chin's middle and darkest as a moustache from the mouth to the nose's base, which on the photos is also what
keeps that stretch from reading as a long blank lip; the wayfarers a trapezoid with a straight top edge, tilted 10°, brass rivets, at 0.93 of their
size (the model's lens centres were 82 mm apart); locks hang over the tops of the ears and the temples' arms.

Two things the fit needed from the texture step: where two sheets of the surface land on the same texels of the face
chart (lips folding into the mouth, a nostril's rim) the outer one is kept, not a patchwork of both; and the paint is
placed by the chart's own height and angle, which are exact in the gaps between the chart's pieces, where the
triangles' interpolated positions made a line painted by height (the mouth's) zigzag.

**How HD and Low wear the face texture in one draw.** Their body is one welded mesh. The face's vertices carry the
chart's UVs and white as their colour; every other vertex carries its colour and a UV in the texture's white corner
block. One material (base colour texture times vertex colour) then draws both. The two sets meet along a UV seam, which
the simplifier (gltfpack `-si`, vertices welded by position) keeps closed. `likeness/glb_p5_face_texture.jpg` is the
texture; `likeness/glb_p5_tiers.jpg` the tiers, with HD as a phone loads it. **Low keeps HD's face whole** and thins
only the rest of HD's body with its border vertices locked (`-slb`), so their seam stays stitched: thinned whole to
7,000 triangles the face creased from nose to jaw.

- The curl locks, the sunglasses and the ear studs are rigid meshes on the head bone (`attachments: acc_curls,
  acc_sunglasses, acc_studs`). The sunglasses sit over what is left of the baked pair.
- Three things were changed for the game's renderer, not left as P5 had them: (1) the hair the player can SEE was
  near black in P5's texture (sRGB mean 15, 9, 9; its colour pass had averaged over the hidden walls), so it is lifted
  to the photos' dark brown; (2) the 80 % of the atlas that no visible triangle uses is filled from its nearest used
  texel, which removes the pale specks that bled onto the suit at chart edges; (3) hair roughness 0.85 (at 0.5 it was
  black vinyl) and the studs as a bright bead (a perfect mirror read as a black dot). The look-dev extensions (sheen,
  clearcoat) are dropped: the game draws standard materials.
- **Why HD and Low have no atlas.** Simplifying on the source atlas smears the face at 31k and shreds everything at
  8k, because the atlas is thousands of tiny charts (`rig/previews/tiers_textured_rejected.jpg`); the baked-LOD route
  stopped at UV packing for the same reason (`lods/README.md`). A colour per vertex, taken from the texture and welded
  across the seams, survives any simplification, at the cost of soft lapel and button edges
  (`likeness/glb_p5_tiers.jpg`). The face is the exception: it has its own texture (the head pass below).
- HD and Low are only quantised, not meshopt-compressed: they are the files folded into the single-file page, and
  without meshopt they need no WebAssembly decoder (which a phone browser's or the artifact host's content policy may
  refuse). Ultra keeps meshopt. **Since the face texture, HD and Low do carry one embedded WebP image**, which three's
  loader reads through a blob address; if a host refuses that, the load fails and the code-built Chad stays (untested
  on the artifact host, as before for Ultra).
- Loading, on this machine through the dev server: Ultra 24 ms to fetch and 226 ms to parse; HD 13 + 59 ms; Low 11 + 32 ms;
  a phone's HD 14 + 57 ms and 19 ms to shrink the texture.
- Page weight: the default single-file page is 6.02 MB with or without this work. The GLB build (`dist-glb/`) with
  HD and Low folded in is 7.75 MB (7.17 before the face texture).
- Renders from the game's runtime: `likeness/glb_p5_in_game.jpg` (head and whole figure beside the references) and
  `likeness/glb_p5_tiers.jpg` (the three tiers).

### Tiers, levels of detail and the phone's memory (the design; the numbers above are today's files)

| Page quality | Desktop | Phone | GPU cost of the textures (RGBA8 with mips) |
| --- | --- | --- | --- |
| Low | Low file: L2, 5–10k triangles, textures ≤ 1024 | the same | 5.6 MB a texture |
| High / HD | HD file: L1, 20–35k, textures ≤ 2048 | HD file, **textures capped to 1024 at load** | 22.4 MB a texture at 2048 |
| Ultra | Ultra file: L0, 60–100k, base colour ≤ 4096 | HD file, textures capped to 1024 | 89.5 MB at 4096 |

- The phone cap is the game's own (`PHONE_CAP.texture` 1024 in `src/game/render/budget.ts`). **A phone never gets
  the Ultra file**: a 4096 base colour alone is 89.5 MB against a 350 MB page budget that Ultra's world already
  fills to about 300.
- Budget for one GLB character on a phone: **20 MB of GPU memory** (three 1024 textures would be 16.8 MB, plus
  geometry). The suite checks it. Today's vertex-coloured HD file takes 0.5 MB; the cap itself was measured on an
  earlier textured HD file (2048² shrunk to 1024² at load: 21.3 MB down to 10.7).
- Distance LOD: one character GLB is on screen at a time (the player; pack characters never join the crowd), so each
  tier file carries one mesh. `setLod(0|1|2)` keeps the interface: levels 1 and 2 are groups holding a mesh named
  `lod1` / `lod2`, because both venues find the avatar's hidden shadow caster by that name. A file with `_L1` / `_L2`
  meshes would be picked up without code changes.
- Caching: one parse per (file, texture cap); people share geometry and textures; the last `dispose()` frees the GPU
  side. A venue that disposes textures itself is safe: three re-uploads from the kept image.
- Not yet counted against anything: the decoded images stay in memory after upload so a lost WebGL context can
  restore (12–17 MB on a phone). Whether to free them belongs to the phone memory-budget prompt already queued.

### Sunglasses on the head bone

`chad_rig.py skin --attach head=<file.glb>` parents a static mesh to a joint; the runtime keeps anything parented to a
bone and reports it (`attachments: ['acc_sunglasses']`). Proven with a 60-triangle box proxy that follows the head
through the look pose. **The proxy is not in the shipped tier files**: it is uglier than the baked glasses. The
other chat modelled chunky acetate frames as their own object (P4, `scripts/chad_glasses.py`). **The shipped pair is
neither: it is the wayfarers `chad_p5.py` builds (the head pass above), placed from the baked pair's own position.** The fit box measured on V2 is in `rig/chad_skeleton.json`
(`landmarks.eyewear`, approximate: the hair overlaps the brow line).

### Not verified here

- The published artifact host. Two things can be refused there: WebAssembly (the meshopt decoder) and loading the
  GLB's embedded images through blob addresses. Either way the page falls back to the code-built Chad (the suite
  simulates the first). It needs one look on the owner's test link.
- The sports bar with the flag on. Its avatar code calls the same factory as Lot 57's and typechecks, but only the
  picker and Lot 57 were run.
- "No hitch" is a design, not a measurement: textures are uploaded one a frame and shaders compiled before the swap,
  but software rendering here says nothing about a phone, and where the driver has no parallel shader compile the
  compile is one long frame (hidden behind the code-built Chad, who is still on screen).
- A real phone. Every number is from headless Chromium with software rendering.

## 5. Likeness (honest)

`rig/previews/likeness.jpg`, matched head views against `02_Original_References`.

**The GLB does not look like the reference face. It reads as "a man with dark curly hair, black sunglasses and a black
double-breasted suit", which is a match of outfit and silhouette, not of a person.**

- Present and roughly right: the hair's outline, the head's proportions, the suit, shirt collar, pocket square,
  buttons and shoes, the build.
- Wrong or missing on the face: no eyes or sockets (baked glasses); no brows, stubble or skin detail (the texture is
  smooth grey-beige, the reference warm with a day's growth); the lips are heavy and shapeless; the nose is blunter
  with a nostril artefact; the jaw is squarer and the chin less forward in profile; no ear studs; the hair is glossy
  black vinyl where the reference is matt dark brown with lighter curls.
- What scripting can reach: skin tone, hair colour and roughness, the trouser blotches, ear studs, a few millimetres
  of jaw and chin in profile. The other chat did exactly these on V2 (P3 to P5, with a jaw, chin and nose pass and
  268 added ringlets); the owner's verdict on the result was that the jawline and facial structure still did not
  look like the photo. That is the limit of scripting on this head, shown twice.
- What scripting cannot reach: eyes and brows, the nose and lips, skin detail, hair that reads as curls. That is a
  **manual sculpt and texture paint, or a new head generated from the no-glasses references and grafted at the
  collar**. Until then this is a fixed-eyewear stand-in and should be labelled as one.
- **After the fit to the photos' measurements (2026-11-30, night; the table in section 4;
  `likeness/glb_p5_in_game.jpg` at one scale, `likeness/glb_p5_photo_overlay.jpg`).** The head's proportions are now
  the photos' to within a few millimetres where they were measured: the height and width of the hair, the fringe down
  to the frames, the width from cheek to mouth, the jaw's edge and corner and the neck under it, the mouth's height,
  the profile of lips and chin. Laid over the
  photo, the outline, nose, mouth and chin coincide. **What a measurement fit cannot give, and so is still not a
  likeness in close-up:** the nose's own shape (short, with ragged nostrils), the cheeks' planes and the folds from
  nose to mouth, any skin detail, hair that reads as hair (the locks are coils), and eyes (there is nothing under the
  lenses). In the game's bright test light the skin reads pinker than the photo's.
- **After the head pass (2026-11-30, late).** Closer in the things a player sees
  first: the hair now reads as dark curls with a fringe over a lower hairline, the sunglasses are the photos'
  wayfarers, the jaw is narrower, there is a stubble shadow, brows show above the frames, the mouth is the photos'
  size with defined lips, and at walking distance the figure matches the full-body photo's outfit and silhouette well.
  HD and Low have a face at all for the first time. **Still not a likeness in close-up**: the SHAPES of the nose,
  mouth and cheeks are the TRELLIS head's (flat cheeks, a blunt nose with ragged nostrils, lips whose geometry is
  bigger than the mouth now painted on them), the skin is smooth with no real detail, the curl locks are tubes that
  read as modelled curls rather than hair, and there is nothing under the lenses. That remains a sculpt or a new head.
- The audit's open question stands: the references look photographic. The owner should confirm Chad is an original
  character before he ships.

## 6. Reproduce

```
cd control/chad/OC_Chad_Development/04_Output/scripts
W=<a scratch folder>                                                                       # the field cache, 60 MB
python3 chad_visible.py ../../01_Source_GLB/OC_Chad_Base_V2.glb $W/v2_visible.npy 128      # 4 minutes
python3 chad_rig.py field --src ../../01_Source_GLB/OC_Chad_Base_V2.glb --visible $W/v2_visible.npy --work $W --skeleton-out ../rig/chad_skeleton.json
python3 chad_rig.py cull --src ../../01_Source_GLB/OC_Chad_Base_V2.glb --visible $W/v2_visible.npy --out $W/chad_visible.glb
python3 chad_visible.py ../exports/OC_Chad_V2_P5.glb $W/p5_visible.npy 128 --part=Chad_Body # the cleaned-up model's body, 4 minutes
python3 chad_p5.py --src ../exports/OC_Chad_V2_P5.glb --v2 ../../01_Source_GLB/OC_Chad_Base_V2.glb --visible $W/p5_visible.npy --work $W   # the head pass, skin, pack, copy into the game
# (chad_export.sh did the same from V2's own surface and texture, before P5 was used)
cd ../../../../.. && npm run build && npm run build:glb && npm test -- --only=boot,onfoot,phone
node tests/chad-glb-shoot.mjs --tier=ultra --close=1 --poses=rest,T,A,idle,walk,walk2,sit,talk,drive,cheer,look --views=front,three,side,back,head,headThree,headSide
python3 control/chad/OC_Chad_Development/04_Output/scripts/chad_sheets.py tests/out/chad-glb control/chad/OC_Chad_Development/04_Output/rig/previews
```

## 7. Unresolved, and manual work (added to the audit's list)

- The face: manual sculpt or a new head. No likeness is claimed.
- No facial animation on a GLB person (no morphs).
- Arm raises past about 60°, the seated front skirt, a gripping hand: corrective shapes or retopology.
- The visible inner linings (hem underside, cuffs) are skin-coloured in the texture.
- What is left of the baked sunglasses' arms in front of each ear is a flattened, skin-painted patch with a slightly
  ragged edge; the new temples cover most of it. A few dark flecks remain where hair meets the ear.
- Tried and left off (`chad_p5.py --fair 8`): smoothing the face's surface. Ultra's cheeks come out cleaner, but
  HD's simplified face then creases from the mouth's corner to the jaw. The option is in the script, default 0.
- The curl locks do not move (rigid on the head bone) and are sparser on HD and Low; from behind the hair mass shows
  between them.
- HD and Low are vertex-coloured outside the face; the baked LODs are unfinished.
- The fit moved the head's top down 3.4 cm: the GLB Chad stands about 3 cm shorter than the code-built one.
- The jaw's corner is harder-edged than the photo's (the mesh there is 6 to 7 mm triangles: an edge follows them).
- The nostrils read as soft shadows under the wings, not the photo's two distinct ovals; a couple of small points
  remain on the nose's lower edge.
- A small nub on the left shoe's toe (in the source).
- The artifact host and a real phone are untested.
