# Brief: the max-graphics pass 2, realism first (2026-12-07 ~4:30 PM PT)

The owner's standing words: "Run fable to maximize graphics for the whole freeway and cars" and "Keep rendering to make
the game look as realistic as possible". Pass 1 (`max-graphics-freeway-cars-2026-12-07.md`, notes and the audit in
`control/gfx/max-graphics-2026-12-07/`) is merged (42980df9, preview version 29). This pass takes its ranked "left" list
from the top. Read that brief first: its method, limits and proof all hold here. Branch `claude/max-graphics-2`, from
`claude/pursuit-one` at c29e02b5 or later; notes in `control/gfx/max-graphics-2-2026-12-07/`.

In order (stop where the time runs out; each one kept only if the pairs show it):
1. **Reflections of the real surroundings on the cars** (Ultra first, then the standard looks): a local reflection probe
   near the player's car, updated sparingly (a face or two a frame, low resolution, skipped on Retro and on Low), so the
   paint and glass show the actual walls, bridges, sky and lamps instead of one generic sky scene. This is a new render
   pass: budget it (state the per-frame cost in calls, triangles and milliseconds on the perf group's frames) and gate
   it by quality tier. If it can't hold a phone's budget on Ultra, say so with numbers and keep it for High/desktop only.
2. **Night lit by its lamps:** the street lamps actually lighting the road, walls and cars under them on the realistic
   looks (a lamp light pass or a cheaper equivalent such as baked pools plus a few nearest real lights), and the brake
   lamps' bloom retested with a braking car held in frame.
3. **Ultra's pavement repeat:** a second texture scale blended by world position.
4. **Rain under a clear blue sky:** an overcast sky and a lower sun level in rain.
5. **Far shadows:** a second coarse shadow box for 70-300 m, if the budget allows.
6-9 as pass 1 ranked them (roadside detail, haze and horizon, day tone on pairs for the owner's eye, Retro's broken
   things only).

Coordination: `claude/cockpit-interiors` owns the cabins; `claude/pursuit-intro` owns Pursuit's start, camera cut and
music. Stay out of both. The probe in item 1 may be shared with the cabins later; note how.
Tests as pass 1, plus `--only=perf` reported before and after for every tier the probe runs on. The machine is shared:
if a check fails on timing alone, rerun its whole group (single checks run alone can be invalid) and report both.
