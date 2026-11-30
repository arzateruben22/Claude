# Phase 5: game tiers as GLB (2026-11-30 PT). The pipeline and a probe asset; the bake is still to do

The design, the budget and the numbers are in `PROJECT_OC_HYPERCAR.md` section 13. This folder holds the export side.

| File | What it is |
| --- | --- |
| `scripts/lod_probe.py` | Measures how far the TRELLIS body shell decimates: hidden-layer count, then deviation at seven targets. Output: `lod_probe.json`. |
| `scripts/export_glb.py` | The Phase 4 `.blend` (opened in memory, never saved) to one glTF per tier: curves to meshes, the seen shell, decimation, joins, the 180° turn, extras. Body textures: `--textures probe` only (a stand-in, see below). |
| `scripts/pack.mjs` | gltfpack (`-cc -kn -km -ke`) per tier, then `manifest.json` with sizes and hashes. Fails on a file over its tier's line. |
| `probe/` | The three probe tiers and their manifest, as built by the two scripts on 2026-11-30. Test fixtures for the game's loader, not a finished asset. |

## Run it

```
pip install bpy==5.3.0            # Blender as a Python module (free); Python 3.13 here
npm install                       # gltfpack is a dev dependency
python3 control/hypercar/phase5/scripts/export_glb.py control/hypercar/phase4/OC_Hypercar_P4.blend /tmp/oc-export
node control/hypercar/phase5/scripts/pack.mjs /tmp/oc-export control/hypercar/phase5/probe
```

About one minute per tier on four cores (the ray casts that find the seen shell are most of it).

## Put a set of tiers in the game

```
mkdir -p public/car3d && cp control/hypercar/phase5/probe/*.glb control/hypercar/phase5/probe/manifest.json public/car3d/
npm run build                     # inlines tiers 1 and 2 into dist/top-speed-ultra.html and dist/artifact.html
node tests/gpu-mem-car.mjs --glb --shots
```

Open the page with `?car3d=1` (owner mode, the OC Hypercar chosen). `window.__game.car3d` says what happened.
**`public/car3d/` is not committed:** while it is absent the default build carries no asset and the flag does nothing.
Commit it only when the owner decides the page should carry the car.

## The probe, honestly

- **Real:** the geometry (the seen shell, decimated per tier; every modeled part; the rig's names and extras), the
  file sizes, the triangle and draw-call counts, the memory figures, and everything the game does with them.
- **A stand-in:** the body's textures. `probe_body_textures` paints silver where the TRELLIS texture is light and
  black where it is dark, on the *old* TRELLIS UVs, which decimation has distorted, and writes the paint mask into the
  alpha (1 keeps the baked colour, 0 is paint). Carbon and hex mesh on the modeled parts have no UVs yet and draw as
  flat colour. It proves the path and the budget. It is not the look, and no render of it should be shown to the owner
  as the car.

| Tier | Triangles (body) | Draw calls | File |
| --- | --- | --- | --- |
| 0 | 109,866 (59,998) | 62 | 2,185 KB |
| 1 | 62,613 (32,000) | 62 | 1,149 KB |
| 2 | 41,561 (22,000) | 62 | 645 KB |

## Still to do (the Opus queue in `PROJECT_OC_HANDOFF.md` has the order)

1. The bake (section 13.5, steps 3 and 4): new UVs on the decimated shell, base colour with the mask in alpha, ORM and
   normals for tiers 0 and 1, box-projected UVs and the two tiling images for carbon and hex on the modeled parts.
2. The pinhole guard: a matte black inner shell (the Phase 3 collision hull scaled 0.97) joined into the static mesh.
3. Fewer draw calls: merge the cabin's flat materials (62 today; aim for 45 or fewer on tiers 1 and 2).
4. Renders of each tier beside Phase 4 and the owner's references, back faces shown, looking for holes.

## Needs manual modeling (unchanged by this phase)

- A body under about 20,000 triangles (the shell's 21,500 open edges stop the collapse near 10,000).
- The surface lumps baked into the TRELLIS mesh: they survive decimation and a normal bake.
- The canopy frame's inner side, visible from the seat. A trim panel over the pillars and header would cover it.
- Inner door skins and shuts.

## Proof kept here (`proof/`)

- `gpu-mem-code-built-phone.json`, `gpu-mem-glb-phone.json`: `tests/gpu-mem-car.mjs` on a phone-sized page (393 × 852
  at DPR 3), the code-built car and the GLB car with the probe tiers. `…run1-before-switch-hold.json` is the GLB run
  before the preset switch stopped drawing the code-built car in between (peak 315.3 MB; after, 263.2 MB).
- `glb-probe-phone-*.jpg`: the game's own frames with the probe (half size): chase and seat, Retro Low (tier 2) and
  Ultra (tier 1). They show the path working, with stand-in textures. The seat frames show the canopy frame's
  crumpled inner side.
