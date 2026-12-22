# The crowd: no more clones, and nobody jumps into a chair (2026-12-21)

## Where this comes from

- The owner, 2026-12-21: "make sure npcs aren't gladding when walking and actually have a walking animation with their feet"; about
  Chad's fans: "has girls like 4-7". In the finished Fan Club pictures (`control/onfoot/chad-fans-2026-12-21/emote/`) three fans in
  one frame are the same blonde in the same jacket: every guest at both venues is one of the eight cast characters.
- Left over from the walking fix (v95): at Vega & Vinnie's 6 of 17 walking checks fail.

## 1. Everybody is somebody

- The crowd stays blocky and keeps its budgets, but guests stop being copies of the eight: a seeded wardrobe of hair (style and
  colour), skin tones, tops, jackets, trousers, skirts, shoes, hats, glasses, jewellery and small body differences, mixed so a venue
  of 60 people reads as 60 people. Orange County's real mix of ages (all adults), faces and styles.
- The eight characters are for the player. A guest never wears a cast member's whole look, and never Chad's suit and sunglasses.
- Faces: enough different eyes, brows, mouths, freckles, beards and make-up from the face atlas (or a second small one) that
  neighbours don't share a face; every face must have the blink, talk and heart rows. The atlas may not grow past 2048 x 2048.
- Names match the person (a woman isn't called Marco), and one person keeps one look and one name all night, near and far: the far
  card, the crowd body and the close body are the same outfit and colours.
- Regulars the player has met stay recognisable from visit to visit.

## 2. Nobody jumps, nobody slides (Vega & Vinnie's)

- A guest who settles onto a seat or a game spot walks the last metre and sits: no card that moves 0.9 to 1.7 m in one step (Luis,
  Henry, Camila, Tran), nobody who moves with still legs (Will, Elisa).
- Feet keep to the ground on short walks (Luis 0.341, Joe 0.31, Vanessa 0.302 against 0.3).
- `node tests/onfoot-talkwalk.mjs` passes whole: 69 of 69. Its checks are not touched.

## Limits and proof

- Draw calls, triangles and memory at every setting no higher than today at both venues (say the numbers); building the crowd takes no
  longer; nothing allocated a frame.
- A new `tests/crowd-variety.mjs`: in 60 guests at each venue no two within 12 m share hair, top and face; no guest is a cast member;
  names match; looks hold between near, far and the next visit; every face has its rows.
- `tests/chad-fans.mjs`, `onfoot-social`, `onfoot-walkers`, `sportsbar-s4 --only=budgets`, `venue-guests`, `cast` groups still pass.
- Pictures at both venues, day and night, near and far, and the Fan Club ring again, in `control/onfoot/people-variety-2026-12-21/`.
