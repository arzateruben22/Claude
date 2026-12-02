# Graphics pass 3: Chad close up, then the crowd's Chads (2026-12-02, branch `claude/gfx-people-3`)

Cut from `claude/pursuit-one` at ce93a85. Nothing published. Notes kept as the pass goes (the container can restart).

**The brief.** The owner, on the default character on foot: "Bro that npc is ugly switch it immediately to our default
chad for right now and also all the npcs should be our character selection and make sure to keep rendering them to get
them looking as close to our reference images", then "keep rendering everything". Pass 2 moved Chad's suit tone, skin
and lower face toward his sheet and filled the coarse levels' hands. Still rough up close: thin, pointed hands; the open
shirt collar breaking into white shards at the neck; the face plain next to his sheet. Order: Chad close up (LOD 0),
then his LOD 1 and LOD 2 (the crowd's Chads, and your own LOD 1 on Low), then Chadaline and the six.

## Status (kept current)

- [x] before builds frozen (bar page and game of ce93a85, in the scratchpad) and the before tests run (below)
- [x] the audit frames (before): Low and HD by day, third person and the close cameras
- [x] change 1 (the avatar's clean cuts) committed

## What a phone showed, worst first (the audit, on ce93a85)

The default phone look is Retro Low, where your own Chad is LOD 1 (16 mm hands, clean lines); HD and the close
cameras at HD show LOD 0.

1. **Low, your own Chad: the open collar and the cuffs drawn as staircases of white and grey shards**
   (`1-cuts-before-low-day-face.png`, `...-hand.png`). Measured with `scripts/mixed.ts`: your LOD 1 had 228 uncut look
   boundaries (triangles whose corners carry two colours) at the neck and 183 at the wrists, against 18 and 8 on a crowd
   Chad of the same level. The cause: the clean cuts' budget (`splitLooks`, capped at 13,600 triangles at 'phone') counted
   your avatar's own 16 mm hand meshes (about 1,000 triangles), so it had no room left; the Low look's toon steps drew
   each uncut blend as bands.
2. **Low, your own Chad's hands: claws.** Thin pointed fingers, a dark ink line through the palm, the thumb a spike.
3. **HD (LOD 0): the open collar's leaves stand as white points beside the neck**, angular with grey wedges between
   them and the lapels (`b0-hd-day-face`).
4. **HD (LOD 0): the hands are long and thin**, the fingers splayed, the thumb a long finger; the sheet's hands are
   fuller, the fingers together and curled.
5. **The face at LOD 0**: a bulge under the cheeks toward the jaw, a small mouth, the brows thin against the sheet's
   heavy straight ones; the hair cards' ends ragged above the forehead (the owner's wavy choice stays).
6. **The suit at LOD 0**: the chest reads as a bust under the jacket, the waist as a barrel; the shoes lumpy.

## Method

- Bar frames: `scripts/pairs.mjs` (pass 1's, with close cameras on your own character added: `face`, `neck`, `hand`,
  `hand-front`), the bar's own page, 390 x 844 at DPR 2, week 43 seed 1, 20 minutes on, frozen; day Sunday 12:30, night
  Saturday 21:00. On Low your own Chad is LOD 1 with 16 mm hands and clean lines (`sportsbar/main.ts` buildAvatar); at
  HD third person and the close cameras show LOD 0.
- Reference sheets: `scripts/castshoot.mjs` on the cast test page, `scripts/refpair.py` beside the owner's sheets.
- Per-body costs: `scripts/castcost.ts` (the builder in Node).

## Changes

### 1. Your avatar's clean cuts get their own room (`src/onfoot/people/person.ts`, `buildPerson` → `buildCoarse`)

- **What:** a counter `handTris` (the triangles of LOD 1's own hand meshes, built only when `o.handStep` is set: your
  avatar at Low) is left out of the clean cuts' budget passed to `splitLooks` (`- (idx.length / 3 - handTris)` where it
  was `- idx.length / 3`). Nothing else changes; a body without `handStep` (every crowd member, every staff member, HD's
  LOD 1) builds exactly as before.
- **Why:** audit item 1. With the room, the cuts reach the collar, the shirt's V and the cuffs as they do on a crowd Chad.
- **Measured** (`scripts/mixed.ts`, Chad as your avatar, LOD 1 'phone'): uncut boundaries at the neck 228 to 18, at the
  wrists 183 to 12, in all 1,453 to 947. The crowd Chad is unchanged (942; 18 and 8).
- **Cost:** your LOD 1 at Low 13,597 to 14,617 triangles (+1,020), 0 calls; any cast member as your avatar gains about as
  much. Frames (Low, the same people drawn): day third 233,123 to 233,718; night third 237,027 to 238,047. Only when
  your avatar is drawn (third person, overhead). LOD 0 and HD untouched.
- **Pairs:** `1-cuts-before-low-day-face.png` / `1-cuts-after-low-day-face.png`; `1-cuts-*-low-night-face.png`;
  `1-cuts-*-low-day-third.png`; `1-cuts-*-low-night-third.png`; `1-cuts-*-low-day-hand.png` (the cuff).

## Builder functions changed

- `person.ts` `buildPerson` → `buildCoarse` (change 1: the clean cuts' budget; `handTris`).

## Tried and dropped

## Left
