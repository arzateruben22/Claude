# CAST GLB: the named cast as real 3D assets (owner, 2026-11-22 ~10 PM PT: the pasted "Fable prompt")

Worktree /home/user/Claude/tsu-glb/top-speed-ultra, branch claude/cast-glb, from a0a12ee (claude/cast: the cast shipped
as-is + Chad's swept-back wavy hair). The owner on the code-built Chad beside his sheet: "that's definitely gonna need
to keep rendering to match it. Graphics are giving 2000's sims vibes." The code-built people have hit their ceiling for
the named cast; this lane builds the pipeline that lets authored assets replace them.

Read the game's CLAUDE.md, PROJECT_OC_CAST.md, PROJECT_OC_TECHNICAL_NOTES.md (the single-file build), src/onfoot/cast.ts,
src/onfoot/people/person.ts and lod.ts, src/ui/castStage.ts, src/onfoot/venues/sportsbar/crowd.ts, lot57/crowdview.ts,
and how the animations drive a Person today (grep the rig / pose code).

## Build
1. A LOADER for skinned, textured glTF/GLB characters (three's GLTFLoader, SkeletonUtils.clone for instances; meshopt
   decoding if the asset uses it) behind the EXISTING Person interface, so the picker (castStage), both venues, the
   avatar and the crowd take either a GLB cast member or the code-built one with no call-site forks. A cast entry gains
   an optional `asset` ({ url per LOD, height, licence note }); unset = exactly as today.
2. SKELETON: a Mixamo-compatible humanoid (mixamorig:Hips ... names; tolerate the prefix-less and "mixamorig" variants)
   with a RETARGET layer from the game's current rig/poses (walk, idle, talk, laugh, sit, the turntable) onto it:
   rest-pose correction per bone, hips height scaled to the asset, feet on the ground, no foot sliding worse than today.
3. MATERIALS: glTF PBR as authored (albedo, normal, roughness/metal, alpha-tested or alpha-to-coverage hair cards, eyes),
   tone-matched to the venues' lighting (the same lights and exposure the code people use); shadows as today.
4. LOD: LOD 0 and LOD 1 from the asset (LOD 1 = an authored lower mesh if the asset carries one, else a simplified copy
   made at load: meshopt simplifier or three's SimplifyModifier, skin weights kept); LOD 2 and the distant crowd from
   the code builder (dressed in the entry's colours as today). Phone budgets: LOD 0 < 90,000 triangles, LOD 1 < 14,000.
5. ON DEMAND: asset files are NOT inlined in the first page load. In the single-file artifact build they must still
   work: read PROJECT_OC_TECHNICAL_NOTES.md for how lazy chunks are carried today (chunks loaded on demand) and carry a
   GLB the same way (e.g. a lazy chunk holding the bytes); while it loads (or if it fails) the code-built person shows,
   then swaps without a pop of position.
6. PILOT: Chad only. No owner GLB has arrived yet and this container reaches only the npm registry (threejs.org,
   jsdelivr, unpkg are blocked; checked). So:
   a. spend at most 15 minutes looking for a rigged humanoid GLB inside an npm package with a licence that allows
      shipping (CC0, MIT, Apache; record package, version, file, licence); use it as "placeholder (not Chad)";
   b. if none: make the placeholder yourself: export the code-built Chad to a GLB with a Mixamo-named skeleton and
      skin weights (three's GLTFExporter in a small node/Playwright tool under tools/cast-glb/), commit that file, and
      run it through the whole pipeline. It proves loader, retarget, LOD, budgets and on-demand loading; it will look
      like today's Chad: say so plainly in the docs and the frames' captions;
   c. write tools/cast-glb/README.md: exactly what the owner (or an artist) must deliver for a real character (GLB,
      Mixamo skeleton or auto-rigged in Mixamo, T/A pose, metres, Y up, triangle and texture budgets, hair as cards,
      separate eyes, naming, where to drop the file, the one cast.ts line to switch it on, the licence line to fill).
   Log every asset's source and licence in PROJECT_OC_CAST.md ("Assets and licences").

## Rules
Don't edit src/preview/hands*, src/preview/car-*, src/game/vehicle/Physics.ts or the cockpit camera. Additive in
src/onfoot/people/* (a cast member without `asset` builds byte-for-byte as before). Our own brands only; no real
people's likenesses, no film/comic character names; store stays in test mode; honest labels. No new dependency unless
it is already in node_modules or is tiny and permissively licensed (say which and why).

## Prove
npx tsc --noEmit (both configs); npm run build (exactly one data-build="owner-test"; report the first-load size before
and after: it must not grow by the asset); npm test -- --only=cast, then cast-pack, cast-venues, cast-pack-venues, boot
(ONE Playwright process at a time; df -h first, free tests/out frames if under 1 GB; the machine is loaded: allow long
timeouts). New checks: a GLB cast member loads on demand, reports LOD 0/1 triangle counts under budget, plays walk and
idle with the feet within 2 cm of the ground, falls back to the code-built person when the asset is missing; a perf
pair (code-built vs GLB Chad) in one venue at phone quality. Frames (look at each): the pilot beside Chad's sheet
front/side/back and head front/3-4/profile; in both venues by day at 2 m in third person; the picker at 390x844 DPR 3.
Log in PROJECT_OC_PROGRESS.md and PROJECT_OC_CAST.md, and mark the Fable queue item in PROJECT_OC_HANDOFF.md as built
(with what remains: a real authored asset).
