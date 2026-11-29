# OC Hypercar master: Phase 1 audit (2026-11-29, ~2:10 PM PT)

The audit ran on a copy of `source/OC_Hypercar_Master.blend`. The master itself was not modified. Tools: bpy 5.3.0
(the pip wheel) and Mesa software GL, running headless in a cloud container with 4 cores, no GPU and 960x540 renders.
The scripts are in `scripts/` and the raw data is in `audit.json`.

## What the file holds

| Item | Finding |
| --- | --- |
| Saved with | Blender 5.3 (file version 5.3.31, not the 4.x the brief expected); zstd-compressed, 16 MB |
| Objects | One mesh (`geometry_0`, parented to an empty `world`), plus the default Camera and Light |
| Packed | Two textures only: `Image_0` (2048², sRGB base colour, 1.3 MB) and `Image_1` (2048², non-colour metallic/roughness, 0.5 MB). The GLB file and the reference sheet are not packed, and there are no fonts, sounds, texts, armatures or animations. |
| Materials | One used, `Material_0`: Principled BSDF with base colour and metal/rough from the two images. No emission, no clearcoat and no separate glass. An unused default `Material` is also present. |
| Triangles | 296,955 tris and 278,311 verts, all in the single mesh |
| Units / size | Normalized, not real-world: 0.486 × 1.001 × 0.250 (X width × Y length × Z height). The front points to −Y and Z is up. At the game's 4.72 m length (cars.ts halfL 2.36) it scales to 2.29 m wide including mirrors (2.19 m body) × 1.18 m tall. The game's physics width is 2.02 m (halfW 1.02), so the mesh is about 8–13 % too wide for its length. |
| Topology | Vertices are split at every UV seam: 219,755 open edges and 21,274 "parts" as imported. Welded in memory (1e-6), it becomes 142k verts, 3,728 non-manifold edges and 119 parts. One 140k-vert shell holds the whole body, all four wheels, the glass and a crude interior. The other 118 parts are tiny (mirrors and debris; 114 of them have under 50 verts). |
| Wheels | Fused into the body shell, with no separate objects and no pivots. They can't be cut out cleanly, so the plan below rebuilds them. |
| Symmetry | Left/right (X) mirror match is 96 % of vertices within 0.5 % of the diagonal and 99.4 % within 2 %, so the mesh is broadly symmetric. Small local asymmetries: the body's +X side stops at 0.232 and the −X side at 0.243. |
| UVs | One `UVMap`: a TRELLIS-style atlas of thousands of small islands (see `renders/packed_Image_0_512.jpg`). It is painted near-binary white/black, with no blue and no emissive areas. It can't be repainted by hand in any useful way. |
| Interior | A blobby steering wheel, mirror and dash exist (`renders/eevee_pov.jpg`). They don't come close to the cockpit reference. |

## Against the references (`compare_exterior.jpg`, `compare_rear_cockpit.jpg`)

Each row shows the reference, then EEVEE with the packed textures, then Workbench clay. All renders are 960×540 and
were inspected.

- **Front:** the mesh has wide outboard fender pods, a low splitter on stilts and a pinched, beak-like nose. The
  reference has a rounder, taller nose, a five-blade carbon intake over hex mesh, V-shaped blue LED edges and one lit
  splitter edge. The mesh has no five-blade intake and no headlamp blades as geometry (only texture smudges).
  **Needs manual modeling:** the intake, blades, splitter and lamp housings.
- **Front 3/4 and side:** the overall wedge, the canopy position and the roof scoop are close to the reference. The
  reference's single large triangular side intake is a two-part scoop on the mesh. The sill and skirt light lines
  are missing. The paint is matte white rather than pearl silver.
- **Rear:** this is the weakest area. The reference's hex-mesh fascia came out as noisy relief geometry, and the
  tail blades, the three exhausts and the clean diffuser fins are blurred together. The wing is low and wide, where
  the reference has a tall wing on swan necks. **Needs manual modeling:** the rear fascia, exhausts, diffuser fins,
  wing and swan necks.
- **Wheels:** the 10-spoke rims look right in silhouette. There are no blue calipers and no tyre/rim separation.
- **Cockpit:** not usable. It needs a full rebuild (Phase 4); the existing code-built cockpit in `src/preview/cockpit.ts`
  is already closer to the reference than this mesh.

## The game today (affects Phases 3–6)

- three.js 0.160.1. The hypercar is **code-built**: `src/preview/car-body.ts`, `car-shape.ts`, `cockpit.ts` and
  `wheel-sport.ts`, with physics in `src/game/cars.ts`. **Nothing in `src/` loads a GLB today.**
- Bringing in a GLB car means adding a loader path: `GLTFLoader` from three/examples, plus Draco or meshopt
  decoding inlined into the single-file build. It also has to fit the phone memory budget (`tests/gpu-mem.mjs`,
  350 MB peak). Per CLAUDE.md triage, that loader and budget design is Fable-class.

## Verdict

The mesh is a usable **blocking and proportion base** for the body. It is not usable as a finished asset. In
priority order, its problems are:

1. ~300k tris in one shell, with wheels, glass and interior fused in.
2. A texture atlas that can't be edited by hand.
3. The front intake and the rear end don't match the reference.
4. It is about 8–13 % too wide for the game's car.

The realistic route is a **guided rebuild**:

1. Clean the body shell from the mesh: decimate, mirror one half and correct the proportions.
2. Model the reference's distinctive parts on top of it: the intake, splitter, lamps, rear fascia, wing and wheels.
3. Assign new procedural PBR materials (silver pearl, carbon, emissive ice blue), which removes the need for the
   atlas.

## Proposed plan, Phases 2–6 (waiting for the owner's go)

Each phase works on a new copy (`work/OC_Hypercar_P<n>.blend`) and is committed to `claude/hypercar-3d`. Every phase
ends with before/after renders at 960×540, set beside the references and inspected, plus one review and at most one
repair. All tools are free: Blender/bpy, Mesa, gltfpack/meshoptimizer and three.js.

Times are wall-clock in this container. Usage is relative to Phase 1 (about 1 h; 1×).

| Phase | Work | Class | Time | Usage |
| --- | --- | --- | --- | --- |
| 2a Body | Weld, decimate the shell to about 80k tris and mirror the left half for exact symmetry. Scale to 4.72 m and narrow the body to the game's 2.02 m. Smooth the rear relief noise. Split out the glass. Apply the new procedural materials: pearl silver (metallic, clearcoat), gloss black, carbon twill and ice-blue emissive. | Opus | 1.5–2 h | 1.5× |
| 2b Parts | Model the five-blade intake on hex mesh, the lit splitter edge, the V LED edges and headlamp blades, the single triangular side intake, the sill/skirt light lines, the rear fascia with tail blades and three exhausts, the diffuser fins and the tall wing on swan necks. Build four separate wheels: forged black 10-spoke rim, tyre and blue caliper, each with its pivot at the hub. **Manual modeling flagged:** the intake, wing, rear fascia and calipers are scripted-modeled from primitives. That is AAA-plausible but not hand-sculpted. | Opus | 2.5–3.5 h | 2.5× |
| 3 Functional | Separate objects with pivots: wheels (from 2b), steering column, doors (hinge axes) and headlight/brake-light meshes as their own emissive materials, ready for game control. Add a low-poly convex collision hull (≤300 tris) sized to the physics box (halfL 2.36, halfW 1.02). | Opus (+ Fable on the physics coupling) | 1.5 h | 1× |
| 4 Cockpit | Rebuild the interior to `owner-ref-2026-11-15/interior.png` and `wheel.png`: Alcantara dash with blue stitching, carbon trim, black/white buckets, metal pedals and toggles, ice-blue ambient strips, and the sport wheel with the three-point blade emblem. Displays are blank emissive screen meshes with UV slots, so the speed, RPM and gear readouts are drawn live by the game and never baked. The wheel is a separate object for steering animation. Set the first-person camera empty at the seat-view position. **Manual modeling flagged:** seats and wheel. | Opus | 3.5–5 h | 3× |
| 5 Optimize | Scripted LODs: LOD0 about 60k tris (desktop Ultra), LOD1 about 25k (HD/mobile), LOD2 about 8k (Low/far), with matching textures at 2K/1K/512. GLB export with meshopt compression (gltfpack) and the collision hull. Report file sizes and an estimated GPU memory figure. | Opus scripts; **Fable** sets the phone memory budget | 1–1.5 h | 1× |
| 6 Integration | Add a GLB car path behind a flag, so the code-built car stays the default and the production vehicle is untouched. GLTFLoader plus a meshopt decoder are inlined into the single-file build. The live gauges are canvas textures on the screen slots, the wheels and steering are driven from PlayerCar, and the seat camera uses the Phase 4 empty. Then Playwright phone and desktop screenshots, `tests/gpu-mem.mjs` (350 MB peak), `npm run build && npm test -- --only=boot,render,phone`, and a log entry in PROJECT_OC_PROGRESS.md. | **Fable** designs the loader and single-file budget; Opus builds and verifies | 3–4 h (+10 min per suite run) | 3× |

The total is roughly 13–17 h over several sessions. Under the lean rules that means one phase per chat, starting
fresh from this file.

### Fable prompt (Phases 5–6 core; appended to PROJECT_OC_HANDOFF.md "Fable queue" when the owner approves)

> Project OC, top-speed-ultra/, branch claude/hypercar-3d. Read CLAUDE.md, control/hypercar/source/BRIEF.md and
> control/hypercar/audit-phase1/AUDIT.md. Design (1) the LOD and texture budget for a GLB OC Hypercar on phones, to
> fit tests/gpu-mem.mjs (350 MB peak) alongside the world; and (2) how a meshopt-compressed GLB plus GLTFLoader gets
> inlined into the single-file build (dist/top-speed-ultra.html, dist/artifact.html) behind a flag, keeping the
> code-built car (src/preview/car-body.ts, cockpit.ts) as the default and the fallback. Also cover (3) how wheel and
> steering pivots, the collision hull and the live display slots couple to PlayerCar/cars.ts (halfL 2.36, halfW 1.02)
> without changing the physics. Proof: a written design in PROJECT_OC_HYPERCAR.md with numbers, plus the gpu-mem run
> on the Phase 5 GLB. Log the result in PROJECT_OC_PROGRESS.md.

### Questions for the owner

1. The TRELLIS GLB and the multi-angle reference sheet aren't packed in the .blend. The GLB's content (mesh and both
   textures) is fully in the .blend, so the GLB itself isn't needed. Is the multi-angle sheet different from the
   owner-ref-2026-11-23 images? If it is, please upload it.
2. Should the body be narrowed to the game's 2.02 m physics width (recommended), or should the physics be widened to
   match the mesh?
