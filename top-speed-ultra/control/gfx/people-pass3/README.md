# Graphics pass 3: Chad close up, then the crowd's Chads (2026-12-02, branch `claude/gfx-people-3`)

Cut from `claude/pursuit-one` at ce93a85. Nothing published. Notes kept as the pass goes (the container can restart).

**The brief.** The owner, on the default character on foot: "Bro that npc is ugly switch it immediately to our default
chad for right now and also all the npcs should be our character selection and make sure to keep rendering them to get
them looking as close to our reference images", then "keep rendering everything". Pass 2 moved Chad's suit tone, skin
and lower face toward his sheet and filled the coarse levels' hands. Still rough up close: thin, pointed hands; the open
shirt collar breaking into white shards at the neck; the face plain next to his sheet. Order: Chad close up (LOD 0),
then his LOD 1 and LOD 2 (the crowd's Chads, and your own LOD 1 on Low), then Chadaline and the six.

## Status (kept current)

- [ ] before builds frozen (bar page, game) and the before tests run
- [ ] the audit frames (before)

## Method

- Bar frames: `scripts/pairs.mjs` (pass 1's, with close cameras on your own character added: `face`, `neck`, `hand`,
  `hand-front`), the bar's own page, 390 x 844 at DPR 2, week 43 seed 1, 20 minutes on, frozen; day Sunday 12:30, night
  Saturday 21:00. On Low your own Chad is LOD 1 with 16 mm hands and clean lines (`sportsbar/main.ts` buildAvatar); at
  HD third person and the close cameras show LOD 0.
- Reference sheets: `scripts/castshoot.mjs` on the cast test page, `scripts/refpair.py` beside the owner's sheets.
- Per-body costs: `scripts/castcost.ts` (the builder in Node).

## Changes

(none yet)

## Builder functions changed

(none yet)

## Tried and dropped

## Left
