# Freeway graphics, pass 5 (2026-12-07)

Owner, 2026-12-07: "keep rendering freeway graphics and car graphics both outside and inside", "Keep rendering
graphics". Brief: `owner-refs/briefs/freeway-pass5-2026-12-07.md`; method: `owner-refs/briefs/graphics-passes-2026-12-01.md`.
Branch `claude/freeway-pass5`, cut from `claude/pursuit-one` at `0e915fcc`. Car bodies, paint, cockpits, the garage,
the menu and the people are not touched, nor the reach of Retro's beams (`LIGHTS_BEGIN`). No new render pass.

The brief's order, worst first, one repair round at most per item: (1) pass 4's unshot item-4 patch, (2) Ultra's range
by day, (3) pass 4's "looks worse" list, (4) pass 3's leftovers.

Frames are a phone's: 390x844 upright and 844x390 sideways, device pixel ratio 2, headless Chromium with SwiftShader,
the car placed with the `window.__game` hooks at passes 1-4's cameras (`scripts/`: pass 4's `lib.mjs`, `shoot.mjs`,
`pairs.py` and `diff.py`, with a horizon camera by day, a connector with no street lamps at night, a road picked by its
id, and a brightened crop for the night sky; `lampscan.mjs` maps where the lamps are; `logstats.py` reads the counts
from the shoots' logs). Each build was frozen once (a copy of `dist`) and every frame and test run from the copy. Calls
and triangles on every sheet are the game's own per-frame count (every pass of the main view, `Game.draw`).

| Build | Is |
|-------|----|
| b0 | the start (`claude/pursuit-one` at `0e915fcc`) |
| b1 | + pass 4's patch: its Environment half as written, its Retro pool half rebased onto the car pass's pool (`b0ea912d`) |
| b2 | + items 2 and 3 (`b83e6ca1`): the foothills, the road's lamp glints by the nearest lamp, the oleander's flowers |
| b3 | b2 without the Retro pool half (dropped, item 1) = the branch's final source (`c6b96886`) |

b2 and b3 differ only in the Retro pool, which draws only at night on Retro, so b2's Retro day and standard frames
stand for b3's.

## What is in this folder

- `pair-<item>-<change>-<frame>.jpg`: each pair side by side, before left, each captioned with its build and that
  frame's calls and triangles; most with a crop under them (enlarged, or brightened where it says so).
- `pairs-stats.json`: every pair's two frames' counts, with the road chunks, tiles and traffic streamed in and the
  lamps lit.
- `lampscan-all.json`: where the street lamps are not (item 3).
- `scripts/`: as above; `pairs-item1.json` and `pairs-item23.json` are the pair lists.

PLACEHOLDER
