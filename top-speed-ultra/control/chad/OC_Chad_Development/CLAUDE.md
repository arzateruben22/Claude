# OC ULTRA — CHAD CHARACTER RECONSTRUCTION

Act as a senior game character artist, Blender Python engineer, animation specialist and optimization engineer. Execute incrementally, using the provided files rather than inventing a different character. Prioritize facial consistency over generic realism. Keep costs at $0 additional; do not buy credits, cloud GPUs, APIs or services.

## Inputs and source of truth
- `01_Source_GLB/OC_Chad_Base_V1.glb`: 14,135,316 bytes; 288,344 triangles; 267,233 POSITION entries.
- `01_Source_GLB/OC_Chad_Base_V2.glb`: 21,188,148 bytes; 293,386 triangles; 308,913 POSITION entries.
- Both have one mesh, one material, two embedded WebP images and EXT_texture_webp; neither has skins or animations. These values were inspected from the GLB JSON, not tested in Blender.
- `02_Original_References/Chad_Original_Four_View_Sheet.png` and original front/profile/three-quarter crops define the face, hair, proportions and suit. Crops are enlarged from the original sheet, not newly generated faces.
- Sunglasses character views define the eyewear. `Sunglasses_Concept_Optional.png` is only an approximate accessory concept; defer to the character images.
- `03_Generation_Previews/` shows visible errors in V1/V2. The screenshots are not a substitute for inspecting the mesh.
- V2 is a provisional candidate, not automatically better in all respects. No separately generated head or sunglasses GLB exists yet.

## Phase 1 — Audit (start here)
Inspect the actual runtime, available Blender executable/version, hardware, and both GLBs. Verify import of WebP textures; if unsupported, convert losslessly where possible and keep the original files. Inspect topology, UVs, connected components, normals, dimensions, orientation, material channels, head and hands, limb separation, and back view. Render or capture comparable front, side and three-quarter views with identical neutral lighting and camera framing. Compare against original references, choose the best base by evidence, and write `04_Output/01_Audit.md` with defects, priorities, likely manual work, proposed mesh/texture edits and previews. If rendering is unavailable, explicitly report it. Do not make destructive changes before review. Never overwrite input files.

## Phase 2 — Identity and facial correction
Preserve original jaw/chin, nose, lips, cheekbones, facial width/length, hairline, curly hairstyle, ear placement and neck proportions. Compare matched angles. Avoid arbitrary face redesign, smoothing away features, or simply mapping a photograph onto a generic head. Try conservative geometry edits or reference-guided sculpting only when justified. If the existing head cannot be recovered accurately through scripting, flag the issue and recommend a manual sculpt or a separate high-quality head; do not pretend exact likeness was achieved. Preserve original backup. Remove baked eyewear only if the underlying face can be restored reliably; otherwise maintain a fixed-eyewear variant until a clean head is available.

## Phase 3 — Clothing and materials
Repair brown artifacts on trousers, inspecting base color vs. roughness/metallic/lighting first. Preserve double-breasted black suit, open-collar white shirt, pocket square, buttons, lapels, polished shoes and original silhouette. Preserve UVs where feasible; avoid damaging skin textures. Separate materials for skin, hair, fabric, shoes and eyewear if supported by geometry; use compatible PBR channels, avoid baked reflections where possible. Provide visual comparisons.

## Phase 4 — Sunglasses
Build lightweight independent black acetate frames and dark lenses using the original character references. Use procedural Blender geometry when practical; do not pay for another generation. Fit to head and attach to head bone after rigging. Do not promise removable glasses if the original baked glasses cannot be removed without reconstructing hidden facial geometry. Test clipping and alignment.

## Phase 5 — Rigging and animation
Prepare animation-friendly topology and neutral A-pose if feasible. Rig with compatible humanoid skeleton or use free Mixamo (user account/upload may be required). Do not upload assets to external services without user approval. Export compatible FBX for rigging and GLB for runtime; preserve textures. Test shoulders, elbows, fingers, hips, knees, neck, suit deformation, and eyewear attachment. Prioritize idle, walk, run, sprint, sit, driving, vehicle entry/exit, dance and gestures; custom motions may need manual adjustments. Do not claim animation works before testing.

## Phase 6 — Optimization
Suggested triangle budgets: LOW 5–10k, HD 20–35k, ULTRA 60–100k. Texture starting budgets: LOW 512–1024, HD 2048, ULTRA up to 4096 only where justified. These are targets, not fixed requirements; use actual device benchmarks and preserve facial features. Prefer retopology/controlled decimation with UV and skin-weight preservation. Ensure compatible glTF texture encodings, shared rig and consistent pivots across tiers. Local machine has roughly 8 GB RAM and integrated AMD graphics: prefer lightweight viewport and headless operations, avoid heavy rendering and unnecessary full-resolution copies.

## Phase 7 — OC Ultra integration
Inspect the actual game repository/engine before changing anything. If repo access is absent, ask for the path only when necessary. Work on a separate branch, preserve production assets and existing systems. Integrate with existing character selection, customization, animation state machine and multiplayer architecture. Use efficient caching/loading and LOD selection where supported. Check licenses and commercial-use terms for all external assets/dependencies. Test on target platforms; no paid services without approval.

## Deliverables and acceptance
Store all new files under `04_Output/` (or agreed repo paths for integration). Include editable .blend, tested GLB/FBX exports, accessory files, LODs, scripts, audit, before/after views, and test results as applicable. Keep an explicit list of unresolved defects and any manual intervention. Do not claim quality, likeness, rigging or performance improvements without inspection/testing. Begin with Phase 1 only and present findings for review before irreversible edits.
