# CHAD HERO: the most realistic Chad this game's real-time builder can make, and his new hair (the owner, 2026-11-16 ~11:15 AM PT)

The owner asked "Can you provide an example of how realistic Chad can look like with what we can build here?", was
told the honest ceiling (a polished stylised life-sim look, not a photo) and offered a separate "best possible Chad"
test, and answered: "Yes and make sure the hairstyle is more accurate, I don't want it to look like strict curly hair
and have more of a wavy texture with that Bruce Wayne hairstyle".

Worktree /home/user/Claude/tsu-hero/top-speed-ultra, branch claude/chad-hero, from 8a8c138 (a snapshot of the cast
lane's work in progress: Chad, Chadaline and the six in src/onfoot/people/*, src/onfoot/cast.ts, the picker
src/ui/castStage.ts). Read PROJECT_OC_CAST.md (the fifth-pass log and KNOWN GAPS) and the cast brief
top-speed-ultra/owner-refs/briefs/brief-castpk5.md for the rules. Chad's
sheets: top-speed-ultra/owner-refs/images/pack/chad/{face-sheet,body-sheet}.png
(open them with the Read tool). The last state of his look: tests/out/cast/pack-chad-head-fx5.png and the venue frame
/tmp/claude-0/-home-user-Claude/104ede24-b5bc-5131-bb4c-1bc7e86a4fd2/scratchpad/jdg-castpk5/v-stoppage-chad-a.png.

This lane OWNS Chad's look and MAY edit src/onfoot/people/* ADDITIVELY (new optional parameters and code paths; every
other preset renders as before: prove the six, Chadaline and the non-cast presets pixel-identical or explain). Do NOT
edit src/preview/hands* (another session), Physics.ts, car-wheel.ts or the cockpit camera.

## 1. THE NEW HAIR (the owner's call; it overrides the sheet's tight curls)

- Not tight curls: a WAVY texture. The classic swept-back executive cut: a side part, about 6 to 8 cm on top combed
  back and slightly to the side with soft natural waves and real volume at the front, a loose wave or two that can fall
  toward the forehead, tapered shorter sides and back (not shaved), tidy over the ears and at the nape. Dark brown,
  near black, with a subtle sheen and lighter ends where the light catches. Describe it in the code and docs as
  "swept-back wavy side part"; no character or film names in code, docs or UI.
- Built as layered hair: a sculpted base volume plus feathered, alpha-to-coverage strand cards following the waves
  (soft edges, no notch, no black rim, no see-through holes), anisotropic highlight along the strands.

## 2. THE CEILING (best real-time quality, Ultra/HD; phone keeps its budgets)

Push Chad's LOD 0 as far as this builder can go while it still runs in the game:
- Skin: a soft subsurface-like wrap/scatter term, a warm terminator, light pore/roughness variation, the sheet's light
  stubble as a soft shaded layer, subtle cheek/nose/ear colour.
- Eyes: a proper eyeball with iris depth, a wet cornea highlight, darker limbal ring, lids with lashes, a soft eye
  shadow under the brow.
- Face shape: closer to the sheet (strong straight brows, deep-set eyes, a straight nose, defined cheekbones, a square
  jaw and chin, full lower lip), an ear with the small stud the sheet shows.
- Proportions: his head looks small for his body at game distance (the venue frame): correct the head-to-body ratio to
  the sheet's (188 cm, about 7.5 heads).
- Clothes: the sheet's black double-breasted jacket over a white open collar, crisp lapels, visible stitching at Ultra,
  the pocket square.
- Phone tier: LOD budgets stay (2,500 / 14,000 / 90,000 phone triangles); the new shading must not cost the phone more
  than 0.5 ms a frame in the seat view and on foot (measure with the perf overlay or the suite's timing).

## PROVE

npx tsc --noEmit (both configs); npm run build (one owner-test mark); npm test -- --only=cast,cast-pack,
cast-pack-seat-phone,cast-pack-venues,boot (one Playwright at a time). Frames, beside the sheet (look at every one you
cite): head close-ups front, 3/4, profile and back at Ultra (1450x767 picker or a test stage); the hair from above and
behind; Chad on foot in Stoppage Time by day at 2 m in third person at Ultra and at High; the picker on the phone
(390x844, DPR 3). Write a short honest note in PROJECT_OC_CAST.md ("Chad hero test"): what moved toward the sheet, what
cannot (and why), the frame cost, and which techniques could carry over to Chadaline and the six.

## OWNER UPDATE (2026-11-22): SUNGLASSES
The owner: "Make Chad have sunglasses now too", with a new full-body reference:
top-speed-ultra/owner-refs/images/pack/chad/body-sunglasses-2026-11-22.jpg
(open it with the Read tool): black double-breasted peak-lapel suit, white open-collar shirt, white pocket square, black
lace-up shoes, small stud earrings, and SUNGLASSES: a black, slightly rounded-square (wayfarer-like but our own shape,
no brand marks) acetate frame with dark smoke lenses and a subtle reflection. Add them to Chad as a new optional
accessory in the people builder (src/onfoot/people/* additively): sitting on the nose bridge and ears without clipping
the hair, the brows just above the frame, LOD 0 with real lens reflection (env-mapped dark glass), a simpler LOD 1 and
a tiny LOD 2 band; on by default for Chad in the picker, on foot and in the crowd; nothing for other presets. The hair
stays the owner's swept-back wavy direction from section 1 (this reference still shows the old curls; the hair change
stands). Prove with front, 3/4 and profile head close-ups beside the reference, and Chad on foot by day.
