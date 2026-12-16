# Muse | Crown bow

`muse-bow.glb` contains the two folded ruby satin loops, knot, gold pin and separate tails. All geometry and materials are embedded. The base materials work without the optional glTF sheen extension. Keep the cloth double-sided.

## Mounting

1. On the Muse top, attach the accessory root to the front of the ponytail tie. Place the knot origin on the hair surface. Use +Y up and +Z toward the face in glTF coordinates. Start with one model unit equal to the fitted head width, excluding hair. The loops span 1.264 head widths. Preserve the head and hair meshes.
2. Keep `Bow` and `Crown_Pin` together. The crown is fastened to the knot. The two ribbon nodes retain their own local pivots. At rest the full bounds in head widths are approximately X −2.00 to +0.64, Y −1.33 to +0.27 and Z −0.72 to +0.23. Check clearance for the full motion. Fit each hairstyle individually.
3. Use the presentation values from `../wardrobe/muse-view.mjs`. An optional lift rotates `Tail_Long` by −4° × lift and `Tail_Short` by −3° × lift around their local +Z axes from the rest pose. Convert axes for the engine. Let glint lift only this wearer's crystal highlights. Always restore the resting materials and transforms after a reveal.
4. Hide tails if they clip the body, seat, camera or labels. Keep a fixed bow in reduced motion. Use the game's normal competitive silhouette, occlusion and effects rules. No collision, physics or gameplay effects. Verify on the actual game rigs.

## Rebuild

Run in this directory using Blender 4.3.2. The builder exports and reimports the GLB, checking the four node names, tail pivots and geometry. The imported asset has 4,304 triangles. The source regenerates only the accessory.

```sh
blender -b --factory-startup --python-exit-code 1 -P build-muse.py
```
