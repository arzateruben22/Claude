# OC Chad: the in-game (code-built) Chad toward the photos (2026-11-30)

**Owner's verdict on this pass: rejected ("this is dog shit").** He then pointed at the 3D-file Chad's renders as the
better Chad, and that model now runs in the game behind the flag (`05_Rig_Skinning_Runtime.md`, "Tier files";
`likeness/glb_p5_in_game.jpg`). This document is kept as the record of what the builder can and cannot reach; the
catalog change stays because the code-built Chad is the fallback.

The owner, after the GLB Chad was parked: "Chad still needs to keep looking closer." This pass is on the Chad the game
actually uses: the people builder's `chad` in `src/onfoot/cast.ts`. Nothing here touches the GLB files.

**Result: `likeness/codebuilt_before_after.jpg`** (photo / before / now: front, three-quarter, profile, full body;
same camera and light for before and now, rendered by the game's own cast test page).

Closer than before, not a match. He now reads as the same kind of man as the photos (dark loose curls, tanned, a
day's stubble, a defined jaw, heavy brows). He does not read as the same face.

## What changed (`src/onfoot/cast.ts`, Chad's `face` and `look`)

| | Before | Now | Why |
| --- | --- | --- | --- |
| Hair | `sweptWavy`, a swept-back pompadour | `curlsMedium`, the builder's loose medium curls | The photos show curls over the forehead and ears. This is the largest single gain. |
| Hair colour | `0x1d130d`, tips `0x4e3521` | `0x140d09`, tips `0x3d2a1b` | Near-black brown with brown highlights, as the photos. |
| Skin | `0xd6a886` (pale peach under the game's lights) | `0xb5846a` | Tanned, and less orange than the first try (`0xc08f6c`). The cockpit arms follow it. |
| Stubble | dots only, which read as pepper | the same dots over a soft shadow (`stubbleShade: 0.45`) | New optional `Look.stubbleShade`; 0 for everyone else, so no other face changes. |
| Jaw | width 1.07, jaw 1.2, jawSquare 0.8: the lower face wider than the cheekbones | width 1.04, jaw 1.13, jawSquare 0.4, jawRise 0.75, jawSoft 1 | A defined jaw inside the cheekbones. Under jawSquare 0.3 it ran in a V with a crease beside the chin; `jawSoft` fills that. |
| Eyes and brows | eyeSize 1.0, hooded 0.35, browThick 1.7 | eyeSize 0.9, hooded 0.75, brow 1.5, browThick 2.0 | Narrower, heavier-lidded eyes under thicker brows. |
| Nose, mouth | noseLen 0.97, noseW 1.04, noseProj 0.8; lips 1.08 / 1.14 | noseLen 1.02, noseW 1.12, noseTip 1.08, noseProj 1.0; lips 1.2 / 1.3, mouthW 1.05 | A stronger nose in profile, fuller lips. |

Four variants were rendered beside the photos before this one was kept (A too narrow and V-shaped with chin creases, B
long-faced, C jowly at the jaw's corners, D kept). The test page takes the numbers on its address now
(`&face=jaw:1.13,...&look=skin:0xb5846a,...&hair=curlsMedium`, and `tests/cast-shoot.mjs --face= --look= --hair=`), so
the next pass can compare without editing the catalog.

Budgets on a phone, measured: close-up 84,601 triangles (limit 90,000), patio 13,588, far 2,246.

## Still different from the photos (what the next passes are for)

1. **Hair.** The curls are tight springs with a thin, see-through edge. The photos have bigger, softer curls, more
   height on top, and the ears showing. This is the biggest gap left. Builder geometry (`people/hair.ts`): Fable-class.
2. **The eye region.** The brows sit higher above the eyes than in the photos and the eyes still read wide and
   doll-like (large irises, no lid shadow). The builder has no "brow height" number: Fable-class.
3. **The body.** In the full-body view the jacket's shoulders are wide and boxy and the head looks small on them; the
   photo's suit is fitted. Catalog numbers first (`body.shoulders` is 2.4): Opus-class.
4. **Lips** are thin and pale against the photos' fuller, darker mouth; the nose tip and nostrils are simple shapes.
5. **Skin** is smooth: no pores or texture, and the stubble is shade and dots, not hair.
6. The far level of detail is a blob with a dark cap, as for every character.

The audit's open question stands: the references look photographic, and the project's rule is no real person's
likeness. The owner should confirm Chad is an original character before he ships.
