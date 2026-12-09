# CAST FX5: fix the looks of Chad, Chadaline and the six (the owner, 2026-11-16 ~7 AM PT: "Yes fix chad and the characters")

The owner chose to keep fixing before shipping. The work so far is UNCOMMITTED in /home/user/Claude/tsu-cast/top-speed-ultra
on claude/cast (HEAD 440e96e on 5cf7212; also saved on origin/claude/wip-cast): the third pass's looks, the fourth pass's
verification and KNOWN GAPS section in PROJECT_OC_CAST.md, and repair 1's changes (the venue avatar at LOD 0 in third person
at HD in Stoppage Time, crowd LOD 1 first within 3.2 m, Chad's catalog jaw/brow/stubble values, Marcus leaner). Read
`git diff HEAD --stat`, PROJECT_OC_CAST.md (third pass log, fourth pass log, KNOWN GAPS), and the original brief
top-speed-ultra/owner-refs/briefs/brief-castpack.md (it governs the scope,
the sheets, budgets and rules).

## PERMISSION (read this twice)

This lane OWNS the characters' look. You MAY and SHOULD edit src/onfoot/people/* (face.ts, skin.ts, masks.ts, head.ts, hair,
body.ts, garments, accessories, lod.ts, person.ts, params) ADDITIVELY: new optional parameters and code paths; anything
unset renders as before for every existing preset (prove the existing non-cast presets pixel-identical or explain). The
earlier repair refused these edits because of a generic "another session owns people/*" line; that line does NOT apply to
this lane. Do NOT edit src/preview/hands* (the other session is fixing the sleeves there; hands-acc.ts options are yours as
before), Physics.ts, car-wheel.ts, the cockpit camera.

## THE FIX LIST (the art judge's, verbatim, in its file)

/tmp/claude-0/-home-user-Claude/104ede24-b5bc-5131-bb4c-1bc7e86a4fd2/scratchpad/wf/castpk4-judge-art.json (`reason` = the
defects with the image names; `fixes` = what to do). Repair 1's notes: castpk4-repair1.json in the same folder. ORDER:
1. CHAD (the sheets: scratchpad/owner/pack/chad/): a soft-edged hairline (feathered fringe cards or alpha-to-coverage; no
   notch, no black rim); curls as visible ringlet clumps with lighter tips (not a sponge/rock mass); a wider, squarer jaw,
   heavier brows, the sheet's light stubble at LOD 0 (soft, no box); his collar at LOD 1/2 clean (no ragged white V).
2. CHADALINE (scratchpad/owner/pack/chadaline/): a soft centre parting (no jagged cut, no skin notch); feathered strand
   cards in profile (no hard black stringy edges); the shrug's back one continuous cream fur roll (no dark gaps); her
   driving sleeve slimmer/shorter and cream so it no longer covers a third of the phone seat view at full lock.
3. THE SIX: Jas (a high voluminous ponytail, lifted crown, loose temple strands) and Kate (a messy low ponytail with
   face-framing wisps): no helmets; Danny: no hard two-tone split, his overshirt edge clean at LOD 0; Marcus: a muscular
   chest in profile (pectorals, not a bust), a flat belly, clean sandals, no colour smear on the legs at LOD 2; Leila: fix
   the picker turntable's see-through hair holes/teeth at front-on (transparency sort or depthWrite) and her ragged parting;
   01: a cap with a brim and our OC mark at LOD 1/2 (not a black bowl), no skin on his shoulder tops at LOD 2.
4. UP CLOSE: third-person avatar and crowds within ~3 m read as the person (LOD 0 or a clean LOD 1: open outer layers
   closed so inner tops don't shred through jackets).
Keep the LOD budgets (phone 2,500 / 14,000 / 90,000 tris; Chadaline under 90k with margin) and the pack rules (locked,
$22.22, 18+, TEST unlock in the test-mode build, not in the crowd).

## PROVE

npx tsc --noEmit (both configs); npm run build (one owner-test mark); npm test -- --only=cast,cast-pack,cast-seat,
cast-seat-phone,cast-pack-seat,cast-pack-seat-phone,cast-venues,cast-pack-venues,boot,venues,phone (one Playwright at a time;
the machine is less loaded now); -fx5 renders of Chad and Chadaline beside their sheets (front, 3/4, profile, back; head
close-ups) and the six beside theirs; the picker turntable front-on at 390x844 DPR 3; the avatar and crowd within 3 m in both
venues by DAY; the phone seat view at full lock for Chadaline. Look at every image you cite. Update PROJECT_OC_CAST.md (a
fifth-pass log; move fixed items out of KNOWN GAPS) and PROJECT_OC_PROGRESS.md.

## OWNER UPDATE (2026-11-16 ~11:15 AM PT): CHAD'S HAIR CHANGES

The owner: "make sure the hairstyle is more accurate, I don't want it to look like strict curly hair and have more of a
wavy texture" (a swept-back wavy side part). A separate lane (claude/chad-hero) builds Chad's new hair and his
highest-quality head; it will replace his curls. In THIS lane: do not spend more work on Chad's curls, and judges do not
reject on Chad's curls. Everything else on the list stands (his hairline band, the six, Chadaline, the sleeve, up close).
