# Anaheim neon pass 4 (2026-12-21)

Brief: `owner-refs/briefs/anaheim-neon-pass4-2026-12-21.md`. **Only step 1 is done here: the people and the shade
trees.** Steps 2 (wet road), 3 (wall to wall) and 4 (day and sunset) are not started. All frames and timings are
headless Chromium with software rendering, on a shared machine; no phone was used.

## Look first

1. `compare/step1-zoom.jpg`: the person and the tree at 100 %, pass 3 beside now, night rain and day, Ultra and Retro
2. `compare/step1-streets.jpg`: the plaza and Lincoln at night, pass 3 beside now
3. `final/final-person6-night-rain-ultra.jpg`
4. `final/final-tree6-day-ultra.jpg`
5. `final/final-plaza-night-rain-ultra.jpg`
6. `compare/step1-phone.jpg`: the same streets at 393x852 x3

## What changed

**People** (`src/game/anaheim/Crowd.ts`)

- Clothes, skin and hair keep their own colours. A person's record holds where the nearest sign and lamp stand, not one
  tint for the whole body, so the sign edges only the side that faces it and fades to nothing by 14 m.
- The lamp lights hair and shoulders. Rain darkens clothes.
- Eyes, brows, glasses, mouth, beard, garment, hands and shoes are drawn in the shader from the blocky cast's style and
  colours. No texture. Shoes are always darker than the sleeves.
- Eight heads (hair, cap, beanie, hood) and a wardrobe by hash: in the busiest 3x3 tiles, 200 people, one pair is dressed alike.
- The walkers at the crossings use the same figure. On Ultra by day, people within 40 m throw a real shadow.

**Shade trees** (`src/game/anaheim/Trees.ts`, new)

- A trunk that splits into limbs, and a crown of leaf cards with sky between them, dark inside and lit at the tips.
- One leaf texture made in code, shared by every tree, 256x256, cut by its alpha.
- Two instanced meshes, preallocated: a close one (382 triangles, Ultra, to 44 m) and a far one (86 triangles).
- A sign tints only the leaves that face it. Retro reads the same texture in square cells with flat steps of tone.
- Trees stand where they stood, less the 150 of 5,259 whose trunk was inside a building.

Palms are not part of this step and are unchanged.

## Cost (pass 2 final -> pass 3 final -> now; percentages are over pass 2, as the budget is written)

| Frame | Calls | Triangles | GPU MB (model) |
| --- | --- | --- | --- |
| Desktop plaza night rain, Ultra | 311 -> 320 -> 321 | 709,141 -> 755,868 -> 757,458 (+6.8 %) | 461 -> 471.6 -> 471.7 |
| Desktop Lincoln night, Ultra | 319 -> 330 -> 331 | 717,654 -> 812,728 -> 812,062 (+13.2 %) | 461.9 -> 472.7 -> 472.6 |
| Desktop plaza night rain, Retro | 166 -> 171 -> 172 | 272,834 -> 284,918 -> 286,910 (+5.2 %) | 111.4 -> 112.3 -> 112.4 |
| Desktop Lincoln night, Retro | 173 -> 179 -> 180 | 270,264 -> 293,449 -> 294,929 (+9.1 %) | 111.5 -> 112.5 -> 112.5 |
| Phone plaza night rain, Ultra | 321 -> 312 -> 313 | 741,982 -> 742,985 -> 743,563 (+0.2 %) | 284.9 -> 285.8 -> 285.9 |
| Phone Lincoln night, Ultra | 310 -> 319 -> 320 | 706,222 -> 773,326 -> 772,960 (+9.5 %) | 285.8 -> 286.9 -> 286.8 |
| Phone plaza night rain, Retro | 161 -> 166 -> 167 | 267,234 -> 277,411 -> 278,391 (+4.2 %) | 96 -> 96.9 -> 97 |
| Phone Lincoln night, Retro | 169 -> 174 -> 175 | 263,712 -> 281,312 -> 282,748 (+7.2 %) | 96.2 -> 97.1 -> 97.1 |

The close spots by day on Ultra cost up to 4 calls more than pass 3 (73 to 77, 82 to 86): the shadows.

## Measured light and build time

- A mint sign adds 4.16 times a body's own light to pass 3's figure, at every distance and on both sides. Now it adds
  0.137 on the average at 1 m (0.329 at the most), 0.027 at 6 m and nothing at 15.5 m (`logs/people.log`,
  `logs/people-pass3.log`).
- Building a whole 5x5 tile window (Node, loaded machine, interleaved): **1.004x pass 3, but 1.346x pass 2**, over the
  brief's 1.25. The overrun came with pass 3's street kit; this step adds nothing to it. `stream()` in the browser was
  not re-measured.
- The busiest window's tile geometry fell from 3.78 to 3.52 MB in that bench: shade trees left the tile batch.

## Still short, seen in these frames

- A tree a metre from a big sign (`tree6`, night rain, Ultra) is more teal than green on most of the side in view. The
  sign's own bloom and haze over it does part of that; the far edge stays green.
- A person in white under a cool sign looks pale (plaza, right edge). It is a white outfit, with a face and shading.
- By night the close-up person has only a faint contact shadow.
- Palms are still six flat blades, and now stand out beside the trees.

## Scripts

- `scripts/shoot.mjs`: pass 3's picture script plus the spots `person6` and `tree6`, with the light clock held at 68 so
  walkers stand in the same places in each build of the same code. Pass 3's own finals were shot on a running clock.
- `scripts/sheets.py` makes `compare/`; `scripts/cost.py` prints the cost table.
- `pass3/` holds pass 3's build shot at the two close spots.

Test results, the failures included: `PROJECT_OC_PROGRESS.md`, 2026-12-22 ~2:50 AM PT; the logs are in `logs/`.
