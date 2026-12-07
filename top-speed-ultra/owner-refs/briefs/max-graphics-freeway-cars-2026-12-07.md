# Brief: maximize the graphics of the whole freeway network and the cars (owner, 2026-12-07 ~10:00 AM PT)

The owner switched the session to the top model and said: "Run fable to maximize graphics for the whole freeway and
cars". This is the hard-reasoning pass over the same ground the routine passes cover: where they fix one item at a time,
this one looks at the whole picture and goes after the biggest gains, including the rendering's structure.

Start from `claude/pursuit-one` at 83872e35 or later (live v45, preview version 26). Branch `claude/max-graphics`.
Method and the owner's style rules: `PROJECT_OC_STYLE_GUIDE.md`, `owner-refs/briefs/graphics-passes-2026-12-01.md`.
Earlier passes' notes: `control/gfx/freeway-pass2..4/`, `control/gfx/cars-pass-2026-12-07/`,
`control/gfx/hood-round2-2026-12-07/`.

## Phase 1: the audit (no code)
- **The whole network, not one stretch:** every freeway in the game (I-5, I-405, SR-22, SR-55, SR-57, SR-73, SR-91,
  SR-241 and the rest in `src/data/oc-network.json`), each at several places: straights, interchanges, bridges, sound
  walls, hills, the coast side. Retro Low (the default) first, then Ultra; phone 390 x 844 and 844 x 390 at DPR 2; day,
  sunset, night; clear and one wet or misty look.
- **All six cars** (Folata, Rossini GT, Vela E, Tempesta, Rovente, OC Hypercar) from the chase camera, the hood camera
  and the seat, in the same looks and hours.
- Rank what holds the picture back, worst first, with the frame that shows it and what it would cost to fix. Save the
  ranking in `control/gfx/max-graphics-2026-12-07/AUDIT.md` and push it before any code.

## Phase 2: the fixes, from the top of the ranking
Candidates the earlier passes left because they are structural (take them only where the audit ranks them high):
- Retro's lights: the beams reach ~4.5 m (the style's banding of a light's distance term, `style.ts` `LIGHTS_BEGIN`);
  the owner's call is to make them light the road and the traffic ahead.
- Ultra's lighting as a whole: shadow reach and resolution, the sun and sky balance through the day, reflections on
  the road when wet, the far range and the horizon, the night sky.
- The cars' paint and glass model across all six (clear coat, flake, reflections of the real surroundings rather than
  one small environment scene), lamps by night, wheels and tyres, contact shadows under the car.
- Level of detail and streaming: what pops in, what is drawn too far or not far enough, within phones' budgets.

## Limits
- Two routine passes are running until about noon and will merge before this one: freeway pass 5
  (`claude/freeway-pass5`: Retro's headlight pool, the night sky and range, Ultra's range by day, lamp glints, oleander,
  cloud bases) and the cars at night (`claude/cars-night`: the cabins and dark paints at night, `paintFinish.cowl`).
  Don't redo their items; until told they have merged, stay out of the lines they are changing, and merge
  `origin/claude/pursuit-one` into this branch when told.
- Phones first: the frame's draw calls and triangles stay level or drop on Retro Low; on Ultra a rise must be small,
  measured and worth it. `--only=perf` passes. The single-file build stays.
- The owner's decisions stand: the seat camera as is; the hypercar's hood balance (`paintFinish.hood`) as merged; the
  outside hood as the garage shows it; the blocky hands as they are.
- Our own brands only; no car drives differently; the store's cars and paints as sold; the menu, the garage's layout,
  the people and Vega & Vinnie's untouched.
- Never invent results. A change that doesn't read better in the frames is dropped.

## Proof
Before/after pairs from the same camera with each frame's draw calls and triangles; tests on the start and final
builds from frozen copies: `--only=boot,render,perf,pursuit,scarlatta` and
`--only=phone "--check=hood from the seat|sleeves|forearms|steering wheel centre"`; a check added for anything new;
notes in `control/gfx/max-graphics-2026-12-07/`; a progress log entry.

## Added ~11:35 AM PT: realism first (the owner: "Keep rendering to make the game look as realistic as possible")
Rank the audit and choose the fixes by what makes the realistic looks (Ultra first, then the standard looks) read most
like real footage of a Southern California freeway and real cars: light and shadow that agree with the sun, materials
(asphalt, concrete, paint, glass, rubber, foliage) that respond to light as the real ones do, reflections of the actual
surroundings, believable distance haze and horizon, night lighting from the lamps and the cars' own lights. Retro Low
keeps its stylized look: fix what is broken there, don't make it realistic. Phones' budgets still hold. The passes
repeat while the owner says "keep rendering": end your report with the next pass's list, ranked.
