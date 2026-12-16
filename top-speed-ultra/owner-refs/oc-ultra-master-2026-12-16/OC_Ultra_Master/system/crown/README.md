# Black Crown | Optional Ultra reveal

The matte black jacket, ivory shearling collar, platinum trim and small pendant carry the look when floating effects are off. Preserve the wearer's face, cap, hair, proportions and movement. Use the shared neutral character visibility rules for competitive scenes.

## Preview the timing

```js
import { crownPose } from './black-crown.mjs';

const pose = crownPose({
  scene: 'wardrobe', camera: 'preview', cue: 'reveal', elapsedMs: 420,
  equipped: true, enabled: true, competitive: false, reducedMotion: false,
  labelsClear: true, heightAvailable: 0.4, radiusAvailable: 0.65
});
```

The function returns presentation data only. The included `black-crown.glb` is a self-contained accessory with eight onyx points and cut stones. It opens in the seated pose. Supply the host renderer, outfit, ownership checks and event handling.

Run `node --test black-crown.test.mjs` to check the timing and suppression rules. Run `node build-crown.mjs` to regenerate the 2,248-triangle model from source. The builder checks the bounds and alignment of all four seams.

## Port to the cast

1. Use an upright socket centered on the fitted head, aligned with head yaw, at the highest point of the hairstyle or cap. Divide available space by the fitted head width. Test the full reveal envelope, a cylinder of radius 0.57 and height 0.31 above this socket, against the environment and all visible nameplates. Recompute clearance for each viewer.
2. Parent the GLB to the socket and scale the parent uniformly by fitted head width. Nodes `Plate_0` through `Plate_3` share a quarter mesh with a common pivot. Its arc spans ±45° about +Z in glTF coordinates. For each `plates[index]`, replace the corresponding node's local rotation with `yaw` radians about +Y and its translation with `offset`. These are absolute local transforms. Convert axes if the engine uses a different basis. The seated crown rests 0.09 head widths above the cap or hair.
3. Call with the same event and monotonic time since its start every frame. Trigger once per deliberate wardrobe reveal or consented social arrival. Social views use `scene: 'social'`, `camera: 'third-person'` and `cue: 'arrival'`. Deduplicate repeated events in the host. On skip or an interrupted reveal, clear the event and keep it cleared until the next deliberate trigger. Never loop.
4. All four sections join over 840 ms. Over the remaining 360 ms mix the `Platinum` material toward pearl white using the returned glint factor and its original color. Keep one material instance per wearer so the glint stays local. Apply no bloom, light sources or trails. After 1.2 seconds the crown stays seated without bobbing or spinning. Reduced motion shows the stationary version immediately.
5. If visible is false, remove the floating geometry and clear any residual glint. This includes first-person views, competitive modes, blocked headroom or labels, disabled effects and unrecognized scenes. Keep the ordinary worn look when the floating effect is disabled. Use normal depth testing, no physics and no hitbox changes. Check the head fit, visibility and clipping in the actual game.
