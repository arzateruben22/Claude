# OC Chad: skeleton, skinning and the game's GLB path (2026-11-30)

Fable prompt K. Branch `claude/chad-3d`. The inputs in `01_Source_GLB/` are unchanged (SHA-256 before and after:
V1 `cb0a51e5…e533`, V2 `d62db806…26e4`). Free tools only; nothing was uploaded anywhere (no Mixamo).

What exists now, and how each was checked:

| Piece | State | Checked by |
| --- | --- | --- |
| A 26-bone skeleton fitted to V2, same bones and rest rule as the people builder | built | `rig/chad_skeleton.json`; the runtime refuses a file that breaks the rule |
| Skin weights for the fused mesh (a geodesic voxel binding with six clothing rules) | built | test-pose renders in the game's own runtime (`rig/previews/`) |
| Skinned, meshopt-packed tier files (Ultra / HD / Low) | built (see "Tier files") | `export/export.json`, the suite's `onfoot` group |
| One GLB loader shared with Fable prompt H, a GLB person behind a flag, code-built Chad as default and fallback | built | `npm test -- --only=boot,onfoot,phone` (results in `PROJECT_OC_PROGRESS.md`) |
| Sunglasses as a separate mesh on the head bone | the attachment path works; only a box proxy exists | `rig/previews/sunglasses_proxy.jpg` |
| Facial likeness | **not achieved** (see "Likeness") | `rig/previews/likeness.jpg` |

## 1. A finding the audit missed: V2 is a stack of nested shells

Measured, not assumed (`scripts/chad_visible.py`, exact ray casts against the mesh):

- Only **65,996 of V2's 293,386 triangles (22.5 %)** can be seen from outside with backface culling on. The visible
  surface is 2.95 m² of the file's 9.7 m².
- On a ray through the left sleeve the layers are: the black outer wall, a black wall facing inward 2–3 mm under it,
  then a skin-coloured shell (facing out, then in) 4–10 mm deeper. About half the faces of any patch face inward.
- About 40 % of the 4K atlas is skin-coloured fill that belongs to those hidden walls.

Consequences:

- The triangle budgets apply to the visible surface. **Ultra needs no decimation at all**: the visible surface is
  already inside 60–100k.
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
| 1 | hips | root | 0, 0.982, −0.031 | 2 cm above the hip joints |
| 2 | spine | hips | 0, 1.134, −0.045 | 26.5 % of hips→neck (the builder's own proportion) |
| 3 | chest | spine | 0, 1.317, −0.051 | 58.2 % of hips→neck |
| 4 | neck | chest | 0, 1.558, −0.056 | 3 cm above the shoulder's top surface, at the neck column's centre |
| 5 | head | neck | 0, 1.666, −0.042 | 6.2 cm above the measured chin (1.604), as the builder sets it |
| 6 / 12 | clavL / clavR | chest | ±0.024, 1.493, −0.021 | beside the sternum, 1.5 cm above the shoulder joint |
| 7 / 13 | armL / armR | clav | ±0.221, 1.478, −0.071 | 6.5 cm inside the jacket's outer shoulder point, 5 cm under its top |
| 8 / 14 | foreL / foreR | arm | ±0.276, 1.188, −0.076 | 54 % of shoulder→wrist, on the sleeve's centre line (the bend in z is there) |
| 9 / 15 | handL / handR | fore | ±0.318, 0.942, −0.009 | 2 cm below where the skin goes into the cuff |
| 10 / 16 | fingL / fingR | hand | ±0.330, 0.852, 0.013 | half way to the fingertips, the four knuckles' middle |
| 11 / 17 | thumbL / thumbR | hand | ±0.314, 0.907, 0.025 | 3.5 cm down and 3.4 cm forward of the wrist |
| 18 / 22 | thighL / thighR | hips | ±0.092, 0.962, −0.026 | level with the wrist of the hanging arm + 2 cm; 4.9 % of the height off centre |
| 19 / 23 | shinL / shinR | thigh | ±0.136, 0.531, −0.043 | half way hip→ankle, on the trouser leg's centre line (the knee is hidden) |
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
3. **The rest pose is the mesh's own pose.** V2 stands with the arms **10.7° out** from hanging and the legs **5.8°**
   apart; the builder's own rest is 42°. The pose is not baked to 42° because that would bend a fused suit 31° at the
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
   - R1 everything above the jaw plane is the head, rigid (face, eyewear, ears, hair): 46,000 of the 70,805 visible
     vertices. The plane is 3 cm higher at the nape than at the chin.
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
   kept and normalised (1.44 influences a vertex on average).
5. **Every tier is skinned from the same field**, so the levels of detail deform alike and a new LOD mesh needs no
   rig work: `chad_rig.py skin --mesh <lod.glb>`.

### Deformation review

Read from `rig/previews/joints.jpg` and `poses_vs_reference.jpg`, rendered by the game's runtime (three.js linear
blend skinning, the same code path the player sees), not Blender.

| Region | What the renders show | Fix | Class |
| --- | --- | --- | --- |
| Shoulders | Clean at rest, idle, walk, talk, drive and at the 42° A-pose. At T (79° above rest) the armpit is a sharp wedge and the sleeve head kinks; at the cheer's 150° the sleeve thins by the shoulder. R6 removed the bat-wing web the first pass had. | Short term: keep GLB Chad to clips whose upper arms stay under about 60° (idle, walk, talk, sit, drive, drink, clap are fine; cheer, arm-pump and groan degrade). Proper: two corrective shapes per shoulder (arm at 90° and 150°) driven by the arm's elevation, **or** an A-pose base. A clean armhole needs **manual retopology**. | corrective shapes (Opus can script the driver; the shapes are a sculpt) / manual |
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

### Tiers, levels of detail and the phone's memory

| Page quality | Desktop | Phone | GPU cost of the textures (RGBA8 with mips) |
| --- | --- | --- | --- |
| Low | Low file: L2, 5–10k triangles, textures ≤ 1024 | the same | 5.6 MB a texture |
| High / HD | HD file: L1, 20–35k, textures ≤ 2048 | HD file, **textures capped to 1024 at load** | 22.4 MB a texture at 2048 |
| Ultra | Ultra file: L0, 60–100k, base colour ≤ 4096 | HD file, textures capped to 1024 | 89.5 MB at 4096 |

- The phone cap is the game's own (`PHONE_CAP.texture` 1024 in `src/game/render/budget.ts`). **A phone never gets
  the Ultra file**: a 4096 base colour alone is 89.5 MB against a 350 MB page budget that Ultra's world already
  fills to about 300.
- Budget for one GLB character on a phone: **20 MB of GPU memory** (three 1024 textures are 16.8 MB, plus geometry).
  The suite checks it.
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
modelled acetate frames are on the Opus queue; the fit box measured on V2 is in `rig/chad_skeleton.json`
(`landmarks.eyewear`, approximate: the hair overlaps the brow line).

### Not verified here

- The published artifact host. Two things can be refused there: WebAssembly (the meshopt decoder) and loading the
  GLB's embedded images through blob addresses. Either way the page falls back to the code-built Chad (the suite
  simulates the first). It needs one look on the owner's test link.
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
  of jaw and chin in profile.
- What scripting cannot reach: eyes and brows, the nose and lips, skin detail, hair that reads as curls. That is a
  **manual sculpt and texture paint, or a new head generated from the no-glasses references and grafted at the
  collar**. Until then this is a fixed-eyewear stand-in and should be labelled as one.
- The audit's open question stands: the references look photographic. The owner should confirm Chad is an original
  character before he ships.

## 6. Reproduce

```
cd control/chad/OC_Chad_Development/04_Output/scripts
python3 chad_visible.py ../../01_Source_GLB/OC_Chad_Base_V2.glb $W/v2_visible.npy          # 60 s
python3 chad_rig.py field --src ../../01_Source_GLB/OC_Chad_Base_V2.glb --visible $W/v2_visible.npy --work $W --skeleton-out ../rig/chad_skeleton.json
python3 chad_lods.py -- --src ../../01_Source_GLB/OC_Chad_Base_V2.glb --out ../lods        # the baked LODs (Blender)
bash chad_export.sh $W ../lods/chad_L0.glb ../lods/chad_L1.glb ../lods/chad_L2.glb         # skin, pack, copy into the game
cd ../../../../.. && npm run build && npm run build:glb && npm test -- --only=boot,onfoot,phone
node tests/chad-glb-shoot.mjs --tier=ultra --close=1 --views=front,three,side,back,head,headThree,headSide
python3 control/chad/OC_Chad_Development/04_Output/scripts/chad_sheets.py tests/out/chad-glb control/chad/OC_Chad_Development/04_Output/rig/previews
```

## 7. Unresolved, and manual work (added to the audit's list)

- The face: manual sculpt or a new head. No likeness is claimed.
- No facial animation on a GLB person (no morphs).
- Arm raises past about 60°, the seated front skirt, a gripping hand: corrective shapes or retopology.
- The visible inner linings (hem underside, cuffs) are skin-coloured in the texture.
- The trouser blotches, hair gloss and skin tone are untouched (texture fixes are queued).
- A small nub on the left shoe's toe (in the source).
- The artifact host and a real phone are untested.
