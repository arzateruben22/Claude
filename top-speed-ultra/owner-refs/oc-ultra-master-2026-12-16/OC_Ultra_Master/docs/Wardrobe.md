# OC Ultra wardrobe | Art and implementation

The eight original avatar turnarounds in `characters/cast-references` define the build. The seven wardrobe illustrations show suggested outfits. When a concept render diverges from a base character, preserve the actual character's face decal, silhouette, accessories, hair, skin tone, proportions, rig and animation. The more realistic cars, lighting and architectural settings remain intentional.

## One unlock across the cast

| Look | Preview cast | Access | Pieces |
|---|---|---|---|
| Coastline | Kate | Common case tier or 50 Style Credits | Ivory wave tee |
| Nightwave | Danny | Rare case tier or 100 Style Credits | Navy bomber with a cobalt stripe |
| Prism Street | Marcus | Epic case tier or 225 Style Credits | Violet chevron jacket, cargo pants and high-tops |
| Black Crown | Mateo and Jas | Ultra case tier or 500 Style Credits | Classic and Muse fits with all six mixable pieces |
| Nightfall | Chad and Chadaline | 600 gems or six project milestones | Dark plum tailoring, trousers and dress shoes |
| Silverline | Leila | 900 gems or nine project milestones | Satin-silver jacket, trousers, sneakers and gloves |

Credit selections and direct purchases are exact choices. The case awards one random cosmetic unlock. Every set grants its listed parts together, permanently, for every supported cast member. Allow mixing parts. A jacket owned on Jas stays unlocked on Mateo. Never roll a second copy for a different fit. Other clothing and props in the screenshots belong to their original owners. Display those as context and clearly list what a reward includes.

## Fit the original rigs

1. Inspect the existing cast implementation. The original reference names `src/onfoot/cast.ts`. Confirm its current location and character IDs. Map all eight original names from `config/wardrobe.json` to actual IDs without renaming save keys. Use upper and lower block limbs with small bevels, chunky hair, simplified hands and flat printed expressions. No human anatomy replacements, simulated wrinkled cloth or imported third-party character models.
2. Attach garment shells to each existing torso, arm, thigh, shin and foot block using the current skeleton or transforms. Reuse geometry and material instances across fits where possible. Leave clean joint gaps and preserve the character's original pivots. Hide only covered wardrobe pieces. For a one-piece base dress, substitute a compatible neutral top or bottom when applying partial pieces. Restore the original on removal. Preserve recognizable caps, glasses, hoops, hair and chains, with intentional clearance around collars.
3. Create a per-rig mapping for the symbolic mesh keys in `config/wardrobe.json`. Supply actual fitted pieces and the trusted merged inventory to `system/wardrobe/equip.mjs`. A private preview can display a locked look. Always resolve ownership and slot compatibility again on the authoritative equip action. Persist equipped item IDs, slots and resolved fits only after validation. Restore the last valid look on cancellation, stale data, offline failure or incompatible combinations.
4. Keep Black Crown and the Aurora wrap independently wearable. Both are entirely earnable. Let players see the crown in the wardrobe or at a free social arrival. Do not require the paid Crew Arrival theme.
5. Test each of the six looks across all eight rigs. Check arm swing, elbows, driving hand grips, seats, entering and exiting vehicles, dance poses, crouch if available, photo mode, low detail and first-person clipping. The shipped tests check symbolic slots and effect timing. Mesh fit requires the playable project.

## Black Crown | One Ultra unlock, two fits

Mateo keeps his original floating crown, OC cap and bomber. Jas wears the ruby Muse look with a fixed gold crown pin on her silk bow. Both fits are available on all eight characters. The shared wardrobe key stays `aurora_shift_set`. Preserve previous ownership, odds and saved looks. The Aurora finish stays on the car.

| Slot | Classic | Muse |
|---|---|---|
| Top | Black quilted leather bomber, ivory shearling, platinum chain, pendant, watch and floating crown | Cropped ivory jacket, ruby satin wrap bodice, pearl drops, ruby pendant, silk bow with fixed crown pin and optional structured bag |
| Bottom | Wide black trousers | Matching wrap skirt, gold belt and dark tights |
| Shoes | Black and ivory sneakers | Ruby knee boots |

The Muse top and bottom meet at the waist to form a wrap dress. Close the waist seam in mixed outfits. Fit the boot shaft to the shin and test trouser overlap. Anchor the bow to a fitted hair or cap socket. Restore base jewelry and accessories on removal. Keep hands clear for driving, animations and held objects.

### Selection

Use `slots` for item IDs and `fits` for per-slot selections. The catalog root holds `classic` panels. Read `alternateFits.muse` for the other pieces. On first selection Jas defaults to Muse and the other cast members default to Classic. Preserve existing saved Classic outfits, including on Jas, by recording explicit `classic` selections when migrating older saves. Validate every piece on the server. Use a trusted list of fitted meshes for the selected rig.

```js
const id = 'aurora_shift_set';
const look = equip({
  avatar: 'jas', owned, fitted,
  slots: { top: id, bottom: id, shoes: id },
  fits: { top: 'muse', bottom: 'classic', shoes: 'muse' }
});
```

### Signature effects

Only the equipped top drives effects. Clear both effects on a top change. Keep previews private. No animation, accessory or fit requires another roll.

- **Classic.** Use `system/wardrobe/crown-view.mjs` with the original GLB and controller in `system/crown`. The four plates assemble in 840 ms and glint for 360 ms. Allow a static crown for reduced motion and hide it in competitive play, first person or obstructed views. The studio clip `previews/Black_Crown_Reveal.mp4` shows the existing accessory.
- **Muse.** Create `createMuseReveal(look)` from `system/wardrobe/muse-view.mjs` once per distinct personal event and sample the returned function with elapsed milliseconds. Keep the knot and gold pin fixed. Apply `lift` from 0 to 1 to the free ribbon ends for a small local rise and return over 1.2 seconds. Use `glint` from 0 to 1 to mix a soft highlight into the pin from 420 to 780 ms. Both settle without looping. Muse always suppresses the floating crown.
- In a private wardrobe preview use the `reveal` cue. In a third-person social view use `arrival` only on the consenting wearer's device. During a cue supply the same event on each frame. Skip cancels motion. Use `showBag` only with a free hand. Set `propsClear` false if seated, obstructed or in any pose where the accessory can clip. Disable the bag, glint and lift with reduced motion, disabled effects, unsafe or competitive views. Fall back to the stationary, fitted bow and pin where safe. Preserve normal gameplay visibility and collision rules.

Run `node --test system/wardrobe/*.test.mjs` from the package root. Tests cover all eight fit combinations on each cast member, entitlement checks, private previews, crown exclusivity, timing, skip and suppression. Verify mesh clearances, motion and performance in the playable project.
