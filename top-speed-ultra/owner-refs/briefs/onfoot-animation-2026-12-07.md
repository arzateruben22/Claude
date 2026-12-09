# Brief: the characters' movement on foot: walking, speed walking, sitting (owner, 2026-12-07 ~1:35 PM PT)

The owner: "Also make sure the walking and speed walking animation is smooth and doesn't look awkward for the
characters as well as sitting down etc." The blocky cast (the player's eight characters and the crowd) on foot in Lot 57
and Vega & Vinnie's. Top-model pass (rigs and motion).

Start from `claude/pursuit-one` at 08560ac0 or later. Branch `claude/onfoot-animation`. Read `PROJECT_OC_ON_FOOT.md`,
`PROJECT_OC_CAST.md`, `owner-refs/briefs/blocky-cast-sheets-2026-12-06.md` and the blocky code (`src/onfoot/blocky/`:
`figure.ts`, `person.ts`, `geo.ts`, `arms.ts`; the sim's `engine/sim/clips.ts`, `autonomy.ts`, `objects.ts`).

## Phase 1: the audit (no code)
Record each motion as a strip of frames (side, front and three-quarter views; third-person and first-person where the
game has both), for the player and for crowd members, at 60 and 30 frames a second:
- standing idle; starting to walk; walking; the fast walk / run (the owner's "speed walking"); stopping; turning on the
  spot and while moving; walking up to something and stopping at it; strafing or backing up if the controls allow it;
- sitting down, sitting (at a stool, a booth, a high-top, a patio chair, a car seat if shown), standing up;
- the venue's other actions the crowd does (leaning on the bar, holding a drink, cheering, playing pool, dancing).
Rank what looks awkward, worst first: feet sliding against the ground, a stride that doesn't match the speed, stiff or
snapping joints, pops between clips (no blend), arms that don't counter-swing or that pass through the body, a body
with no weight (no bob, lean or settle), heads that don't lead a turn, sitting that teleports or leaves the figure
floating over or sunk into the seat, limbs through furniture. Push `control/gfx/onfoot-animation-2026-12-07/AUDIT.md`
with the strips before any code.

## Phase 2: the fixes, from the top
Smooth, natural motion in the blocky style (blocky bodies, human timing): stride length tied to ground speed so feet
don't slide; eased starts and stops; a distinct fast-walk/run cycle with more lean and arm drive; blends between every
pair of clips; turns that lead with the head and shoulders; a sit that walks to the seat, turns, lowers with a settle
and ends in contact with the seat (and the reverse to stand); small idle life (breathing, weight shifts). Frame-rate
independent (the same motion at 30 and 60 fps).

## Limits
- The characters' looks (the sheets: faces, clothes, proportions) and the driving view's blocky arms
  (`blocky/arms.ts` from the seat) stay as they are. This pass is motion only.
- Vega & Vinnie's budgets hold (`tests/sportsbar-s4.mjs --only=budgets --presets=low,hd`); no extra draw calls per
  person. The crowd's simulation rules (who goes where, when) are not this pass, except where a motion needs a small
  hook (for example walking to a seat before sitting).
- Two other passes are running: `claude/max-graphics` (freeway, exteriors) and `claude/cockpit-interiors` (cabins).
  Stay in `src/onfoot/`.
- Never invent results; a change that doesn't read better in the strips is dropped.

## Proof
Before/after strips for each motion from the same camera; a short measured table (foot slide in cm per stride before
and after, blend times); tests on the start and final builds from frozen copies: `--only=venues,cast,cast-venues`,
`tests/sportsbar.mjs` (it has 16 known failures on the start build: report the same list or better) and the budgets
run above; a check added for foot slide and for the sit's contact; notes in `control/gfx/onfoot-animation-2026-12-07/`;
a progress log entry; what is left, ranked.
