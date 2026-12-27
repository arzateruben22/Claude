# Ultra graphics, the second leap: a Fable 5.2 session (owner, December 27, 2026, ~2:17 PM PT)

"Also make a fable 5.2 session or give me a prompt to utilize fable 5.2 to focus soley on ultra graphics". **Only the Ultra graphics mode.** Nothing else in the game.

What the owner has said about it: "Graphics like this are insane too ... get me this quality ASAP ... GET IT DONE!!" (the three pictures in `owner-refs/images/graphics-target-2026-12-22/`: the quality of light and material is the target, never the subject);
"ultra graphics on pursuit need to be smoother and more polished and actually feel like it's mega ultra HD"; "every part of someone driving should feel like wtf is this that im witnessing live in 4k and be amazed by the driving and personal experience of cruising through anaheim".
Ultra is a one-time $9.99 add-on: a first look must say why. The owner plays on an iPhone (393 x 852 points, 3x), upright, **mostly from the driver's seat**.

## Where it stands (live: v116)
Done already, don't redo it: the sky, clouds, hills, road detail, Anaheim by day and water (`ultra-leap-2026-12-22.md`), HD police and near cars, night and wet streaks on the freeway, a slight speed blur (`pursuit-ultra-hd-2026-12-23.md`), no shader compiled while driving (`src/game/render/Programs.ts`), neon Anaheim at night (its look is approved: don't restyle it).
Pictures: `control/gfx/ultra-leap-2026-12-22/`, `control/gfx/pursuit-ultra-hd-2026-12-23/`. How it works: `PROJECT_OC_TECHNICAL_NOTES.md`, "Rendering". Code: `src/game/render/` (`ultraPost.ts`, `style.ts`, `governor.ts`, `budget.ts`, `vehicleShadows.ts`), `src/game/env/`, `src/game/road/`, `src/game/world/`, `src/preview/car*.ts`, `src/game/traffic/hero*.ts`, `Game.ts` (three.js 0.160.1, WebGL2: both stay).

What still separates it from the targets, as the main chat reads today's pictures (check it with your own eyes first, from the seat above all):
1. **Light has no life.** Shade is one even fill; nothing bounces from road, walls or sky; cars and buildings sit on the picture, not in it. One tone from morning to night.
2. **The picture isn't really HD on the phone.** Ultra draws at no more than 2x on a 3x screen, with 4x MSAA that doesn't calm what shaders and thin things do: lane lines, wires, palms, far cars crawl. The governor may take it lower still, and the owner may never have seen it whole.
3. **Paint, glass and wet road don't mirror the world.** The paint shows a general sky, not the horizon, the wall or the lights going by; wet reflections are soft streaks.
4. **Big flat surfaces.** The freeway's concrete is one sheet to the horizon, sound walls and barriers are bare, facades are flat with windows on them, the far skyline is pale paper by day.
5. **The cabin**, which fills more than half of the owner's screen, is lit like a model: little shadow moving across it, no dash in the windscreen, plain black where leather, stitching and carbon should be.
6. **Air:** little depth between near and far, no shafts under an overpass, no glow round lamps in the haze at night.

## The job
You are here for the hard part: choose the rendering structure that closes most of that gap **inside today's budget**, then build it in steps, each a picture the owner can see. Ideas, not orders:
- temporal reconstruction (jitter, motion vectors for traffic and everything instanced, depth-aware history) up to the phone's own 3x in place of MSAA: sharper, calmer and cheaper; no ghosts behind a car at 250 mph, no smear on lane lines or the instruments;
- light from the real sky with occlusion and one bounce, made in code per tile or block (a small probe grid or per vertex, built in slices, never a stall), ambient occlusion that is stable, contact shadows, cascades in place of one 4096 map, exposure that adapts (overpass, tunnel, neon), a film curve and a grade by hour;
- one reflection system for paint, glass, wet road and neon (screen space where it is cheap, near probes behind it);
- air with depth: haze lit by the sun, shafts, glow at night;
- close detail and depth where the eye rests: the road just ahead, barriers, walls, palms, deep windows, a skyline with form;
- the cabin: materials, moving light and shadow, the dash's reflection.
Rank them by how much of the owner's screen they change for what they cost, from the seat and upright, write the plan (at most a page, in this folder as `ultra-graphics-fable-plan-2026-12-27.md`), then go. Three great steps finished beat six begun.

## Limits
- **Ultra (and High where it is the same code) only.** Retro Low stays the same picture, pixel for pixel where it can be shown. Looks only: the same seed gives the same run to the last number.
- **Memory and cost may not rise.** Graphics memory (the model in `src/game/render/gpu-memory.mjs`): menu about 211 MB, a run 228.5, Vega & Vinnie's by day 288.7 of 296; neon streets' triangles 43.7 of 45 %. Pay for the new with the old. Zero programs compiled while driving (`tests/no-new-programs.mjs`). No allocation per frame, no read-back per frame, few full-screen
  passes (a phone's graphics chip works in tiles: every extra target costs). At most 400 KB more in the page.
- Every rung of the governor must still look good; a lost graphics context must come back whole (`tests/ultra-loss.mjs`); reduced motion turns the moving effects off; nothing may hide the road or a hazard.
- All made in code, or free with its licence kept. No Google data, no real brands. The three sponsors' boards stay out of pictures; every picture that shows Ultra says "Ultra graphics, sold separately".
- **Other people's files until v117 is merged** (the main chat says when): `src/onfoot/**`, `src/game/CabinStep.ts`, `src/game/pursuit/**`, `src/game/audio/**`, `src/ui/**`, the hands and arms. The walking places in Ultra come after that.
- Branch: `claude/ultra-graphics-fable-2026-12-27`, from `claude/pursuit-one`. Push there only. Never `main`, never the two live links, no pull request. The main chat merges and releases.

## Proof, for each step
- Eight fixed views before and after at 393 x 852, 3x, in one sheet, looked at by you at full size: from the seat on the I-405 at noon, at golden hour, at night and in rain; Harbor by day and at night from the seat; the chase camera beside a truck; under an overpass. A short clip where motion is the point (crawling edges, ghosts). Put them in `control/gfx/ultra-graphics-fable-2026-12-27/`.
- Numbers before and after: graphics memory, draw calls, triangles, passes and their sizes, the frame's cost here (this machine draws in software: only comparable with itself; **never claim a frame rate for an iPhone**).
- Tests: `ultra-sky`, `pursuit-ultra`, `ultra-post`, `ultra-loss`, `no-new-programs`, `venue-memory`, `regression --only=render,boot,phone,pursuit`, and a new check for each new system (for instance how much a still picture crawls, and how long a ghost lasts). Known misses are in `PROJECT_OC_HANDOFF.md`.
- **A real iPhone is the only judge of speed.** When a step is ready, put it on a private test page of your own (`tools/three-file-page/split.mjs`, three files, private to the owner) and ask the owner, in one plain sentence, to try it for two minutes and send the numbers that Settings > Performance shows. Never the live links.

## How to work
- Usage matters to the owner ("Waste no usage"). Do the architecture, the shaders, the hard bugs and the judging of pictures yourself; give suite runs, sheets and other routine to agents on Opus, two at most at a time. One reviewer and one repair round for each step. No timers and no recurring check-ins.
- The machine has 4 cores: two browser jobs at once at most; give background jobs a time limit.
- After each step: commit, push, add an entry at the top of `PROJECT_OC_PROGRESS.md` (what changed, the numbers, what failed, what wasn't run) and tell the owner in two or three plain sentences with the picture. They don't code and read on a phone.
- Commit messages end with `Co-Authored-By: Claude Code <noreply@anthropic.com>` and your own session's link; no model names in the repo's commits.
