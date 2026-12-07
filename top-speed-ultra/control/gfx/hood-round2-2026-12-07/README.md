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
