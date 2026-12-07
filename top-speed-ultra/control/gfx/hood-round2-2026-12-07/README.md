# The OC Hypercar's hood from the seat, round 2 (2026-12-07 PT)

Status: in progress. Brief: `owner-refs/briefs/hypercar-hood-round2-2026-12-07.md` (the owner, ~6:05 AM PT: "Keep
rendering the hood"). Branch `claude/hood-round2`, cut from `claude/pursuit-one` at `5f04cb0e`.

## Round 1: the silhouette (the spine)

Sheet: `round1-silhouette-seat.jpg` (before = the start build `5f04cb0e`, after = round 1, the guide with its horizon
level with the game's).

- The spine (`car-shape.ts` `hyperHood.deck.crown`, `car-body.ts` `deckLift`): 5.5 cm high by the windscreen falling
  to 3 cm at z -1.62 and on with the deck (was 3 cm all along), its foot 14 cm each side of the centre line, at the
  vents' inner edges (was 12 cm). From the seat its near face, the deck's ramp, now stands as a bright ridge between
  the vents.
- Calls and triangles equal before and after in every seat frame.

## Round 2: the vents

Sheet: `round2-vents-seat.jpg` (before = the start build, after = rounds 1 and 2).

- Slim (`car-shape.ts` `bonnetVents.z` -1.34 -> -1.385): from the seat the vents' rear 8 cm lay on the deck's ramp,
  which faces the driver, and made about 60 % of their height on screen. Ending at the ramp's top they are slim slots
  with silver under them: 36 px tall on the 390 x 844 frame, now 25 (the guide's 18). From outside they are 0.495 m
  long, was 0.54.
- Dark (`car.ts` 'slat'): the mesh's walls darker (0x3a3f46 / 0x343940 -> 0x1e2125 / 0x16181b), its sky's light
  halved, and a recess term on the well's light (0.8 on Ultra; 0.45 on the Retro twin, whose style lifts any
  near-black base colour to a floor of its own, `render/style.ts`, so a darker colour alone left it a mid grey). Vent
  middles, luminance (median): Ultra 48-52 -> 30-35, Retro Low 85-88 -> 65; the guide's 25.

## Round 3: the paint

Sheet: `round3-paint-seat.jpg` (before = the start build, after = the final build, rounds 1 to 3).

- A hood term in the paint (`car-mats.ts` paint `o.hood` [z1, kBase, kSpec, coat]; without it the shader is as
  before). It acts only on the bonnet's upward faces ahead of the windscreen (from z -1.3 forward, faded over 25 cm,
  and only where the face looks up): the colour coat's base times kBase, its sky reflections times kSpec, and the
  clear coat's sky at a grazing angle at `coat` of full in place of the flop's. The result is a cooler silver whose
  shape reads from the light (the ridge and the humps bright, the flats between them darker), the guide's look, in
  place of a flat pale panel.
- `car-shape.ts` HYPER `paintFinish.hood` [-1.3, 0.7, 1.4, 0.7], set in `car.ts` on the factory Glacier Silver only.
  The store's paints get none of it (the render check proves it on Blu Notte).
- Retro Low (the toon twin): half of kBase's darkening and a one-step 1.22x sheen on the faces that look straight
  up, so the flat top keeps a toon highlight.
- Chosen by tuning live at the seat, nine variants on Ultra (h0-h8; h6 kept).
