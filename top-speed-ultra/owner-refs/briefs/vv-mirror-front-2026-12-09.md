# Vega & Vinnie's: mirror the storefront, patio to the left (brief, 2026-12-09)

Owner, 2026-12-08 ~9:20 PM PT: "okay just make it the other side and the patio to the left".
Ref: `owner-refs/images/vv-front-2026-12-08/mirror-it-patio-to-the-left.webp` (the built front today:
hedge wall, mural and door left of centre, patio on the right). Earlier ref for the look:
`owner-refs/images/vv-front-2026-12-08/` storefront image.

## Goal
Standing on the walk facing the main door (looking north from the freeway side), the PATIO is on the LEFT
and the storefront (lettering, door, "Take Flight" mural, "WINES · COLD BEER" hedge wall, planters) is on
the RIGHT. Frame: +u west, -v south. Left of the viewer = west = higher u.

## What moves
- Patio (same size, its gate, its door into the bar) moves to the west part of the south wall.
- Storefront facade block, main door, host stand, step-free sign, lantern, A-frame, bollards, walk, mural,
  hedge wall and planters move to the east part, between the patio and the tip, near the pylon at u≈4.
  Keep the facade's composition (it matches the owner's reference); mirror the order as needed so the
  hedge/mural sit to the right of the door or wherever reads best with the patio on the left.
- Interior follows: the main door must open onto open floor (move shuffleboard u 3.2–9.9 / host stand as
  needed). The bar stays on the west end. Keep 89 seats. The back door, guard (GUARD_AT) and lot are untouched.
- Spawn/arrival (DOOR_START, MAIN_WALK) and the walk from the car to the door must still work.

## Proof
- `node tests/sportsbar.mjs --only=data,seats,vv,seamless,closed,walks` (+ update expectations that encode
  the old door position, saying so). `npm run build && npm test -- --only=venues`.
- Shots: head-on from the walk framed like the ref (Low and HD), overhead, inside from the door.
- Log in PROJECT_OC_PROGRESS.md and PROJECT_OC_HANDOFF.md. Commit and push to claude/pursuit-one. Don't publish.
