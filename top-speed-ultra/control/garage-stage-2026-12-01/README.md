# The garage stage on a phone (2026-12-01, owner: "Keep rendering the cars on the display menu")

The owner's iPhone screenshots of the live link (v41): `owner-refs/images/garage-live-v41-2026-12-01/`.

What was wrong, and the fix (`claude/pursuit-one`):
- **Blocky car.** The stage is rendered with the game's own renderer into a corner of the game's drawing buffer and
  copied into the card's canvas. On a phone the canvas has no anti-aliasing, and its pixel ratio is Low's 1 or
  Retro's 2, lowered further by the frame-time governor when the phone is busy; the stage took at most the buffer's
  size, so a 706 x 397 card was drawn from as few as about 196 pixels across and stretched (the owner's screenshot:
  stair-steps about 2.7 CSS px wide on the turntable's rim). Now a still (the showroom's car at rest, a neighbour's
  still, the reveal's last frame) is rendered at twice the card's own resolution, in tiles that each fit the buffer
  (the camera's view offset; tiles of an even size so the scaled-down tiles meet without a seam), and scaled down
  into the card with high-quality smoothing: `Game.drawStage(..., fine)`, `STAGE_SS = 2`, a 4.2 M pixel budget (over
  it, a desktop's large stage, the card's own resolution in tiles). The Founder Edition's playing reveal frames stay
  one render. Cost: on an iPhone with the buffer at 393 px across, a still is 4 renders of the stage instead of 1,
  once per car and paint (`revealState.tiles`; the calls and triangles reported are one render's, the largest tile's).
- **Hard lit edges.** The stage's fade (an oval) left the canvas's sides at a fifth and its bottom at about half, so the
  lit floor ended in hard lines; now two linear fades intersected, to nothing at all four edges
  (`src/ui/styles.css`, the night garage's stage rule).
- **The lit panel behind the turntable.** The wet floor's clear coat at a grazing angle reflected brightly right up to
  the floor's edge (a 20 m circle) and stopped in a straight line against the black; the stage now has a fog from 15
  to 27 m in the room's own colour (the car is about 9 m from the camera), the strips keep their light (`fog: false`;
  `src/preview/reveal.ts`).

Frames (`scratchpad/stage/shoot.mjs`: 393 x 852, DPR 3, Retro Low, the governor's share held at 0.5 as on a busy phone):
`gt-phone-before-after.jpg` (v41 live against the new build), `gt-stage-zoom.jpg` (close up, 2x nearest),
`before-retro-rossini-gt-stage.jpg`, `after2-retro-rossini-gt-stage.jpg`.
- The Rovente: `rovente-phone-before-after.jpg`, `before-retro-rossini-scarlatta-stage.jpg`,
  `after2-retro-rossini-scarlatta-stage.jpg`. Its card showed the session's still (rendered while it was a neighbour,
  `stills: 6`, the live stage not built), so this pair is the stills' path, which takes the same fine render.
