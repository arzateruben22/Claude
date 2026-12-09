# Brief: freeway clean-up, no debris and no cut-off roads (2026-12-07 ~3:50 PM PT)

The owner: "Make sure there's do freeway debris or freeways that parts cut off on the side etc either and keep
making everything look as realistically possible" (recorded in `owner-refs/DECISIONS.md`). Read as: nothing stray on
or beside the road, and no freeway whose side or end is visibly cut off. It is a hunt for geometry faults, not a
lighting or material pass.

Start from `claude/pursuit-one` at e9e6031b or later. Branch `claude/freeway-clean-edges`. Method:
`owner-refs/briefs/graphics-passes-2026-12-01.md`. Notes and pair sheets in `control/gfx/freeway-clean-edges-2026-12-07/`.

## What to hunt

1. **Debris**: anything on or near a carriageway that is not meant to be there. Floating or half-buried fragments,
   loose triangles, props standing in a lane or shoulder (signs, lamp posts, trees, barriers, gantry legs), pieces of
   one road poking through another, z-fighting patches, stray decals, terrain spikes through the pavement.
2. **Cut-off sides**: a carriageway, shoulder, barrier, sound wall, embankment or bridge deck that stops short, shows
   its open edge or underside, leaves a gap to the terrain you can see sky or void through, or ends in a straight
   chop. Ramps where they join and leave (gores, merges), overpasses and their abutments, the interchanges, where a
   freeway meets the edge of the map, and where streamed tiles meet.
3. **Ends**: where a freeway stops at the map's edge, it should end in something that reads as intended (a closure,
   a fade into terrain with barriers), never bare void.

## How

- **Survey first, across the whole network**, not one stretch. Write a script that walks every freeway and ramp in
  `src/data/oc-network.json` (the `window.__game` hooks, `fastForward`, `navigateTo`, placing the car), takes a
  chase-camera and a seat frame every few hundred metres plus one high oblique at each interchange and each map-edge
  end, and saves them with the road id and distance. Add cheap automatic flags where you can (a ray down from the
  shoulder line that finds no ground; a prop's box overlapping a lane; sky pixels below the horizon line). Look at
  the frames yourself; the flags are only to find candidates.
- Rank what you find by how often a driver sees it, worst first, in `AUDIT.md` with a frame for each.
- Fix at the cause (the road builder, the barrier and shoulder builders, the terrain's fit to the road, prop
  placement), not by hiding one spot. If a fault is in the source data, fix it in the builder's handling, not by
  hand-editing `oc-network.json`.
- Before/after pairs at phone size (390 x 844 and 844 x 390, DPR 2), Ultra and Retro Low, with each frame's draw
  calls and triangles.
- Add a regression check in the `interchanges` or `render` group for each class of fault you fix, so it can't
  come back.

## Rules

- Realism is the direction on Ultra and the standard looks; Retro Low stays stylised.
- Another agent is in `claude/max-graphics-2` (the reflection probe, lamp-lit nights, pavement repeat, rain sky, far
  shadows). Stay out of materials, lighting, the sky and `render/style.ts`; keep to geometry and placement. If you
  must touch `Roads.ts` or `Environment.ts`, keep the edits small and list them in the README for the merge.
- Don't touch cars, cockpits, people, the HUD, the menu, Pursuit's rules or its pickups (the pickups are meant to be
  on the road). No car drives differently; the road's driven line and lane positions don't move.
- No new render pass. Frame time on the phone preset must not get worse (`perf`).
- Tests on the start and final builds: `--only=boot,interchanges,survival,render,perf`. Under load some timing checks
  flake (the lost WebGL context, the Founder Edition's lights, the hypercar's turn signals): rerun the group before
  calling one a failure.
- Commit and push every step. Freeze builds in your own scratch folder. Don't merge, publish or edit
  `PROJECT_OC_HANDOFF.md`. Log results in `PROJECT_OC_PROGRESS.md`; never invent a result.
- Report: what you found (counts by class), what is fixed, what is left ranked, anything that looks worse, the
  tests, and the sheets' paths.
