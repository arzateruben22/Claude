# Pursuit on Ultra: smoother, more polished, mega ultra HD (owner, 2026-12-23)

The owner: "And ultra graphics on pursuit need to be smoother and more polished and actually feel like it's mega ultra HD".
Earlier, same day: "super fun tbh". So the game stays as it is; the picture changes. The owner plays on an iPhone, mostly upright.

Ultra is a $9.99 add-on. A first look at a freeway chase must say so without a side-by-side.

## What is known (check each before building on it)
- In the Heat 5 trailer's real frames (`claude/trailers-three-2026-12-23`, `control/trailers-three-2026-12-23/T2-heat-5.mp4`) the police cars and the traffic are plain
  boxes beside the player's car. They fill the screen in Pursuit: likely the biggest win.
- The road is a flat grey sheet by day; neon Anaheim has wet reflections and Pursuit's freeways do not.
- Ultra caps the pixel ratio at 2 (an iPhone's is 3), and the frame governor (`src/game/render/governor.ts`, `Game.govLadder`) can take it down to 0.75 of that and drop effects.
  `adaptive` is forced on for Ultra. On a real phone the owner may never have seen full Ultra. Find out what goes first and what the picture is at each rung: the lower rungs must look good too.
- Stutter while driving was shader programs compiled mid-drive (up to 99 a run). Fixed on `claude/ultra-smooth-2026-12-23`, due about midnight PT Dec 23. Build on that branch once it
  lands in `claude/pursuit-one`. Any new material must be in its warm-up list, with zero programs compiled while driving.

## What to do, by what the eye sees most
1. **Look first.** The same 8 moments before and after, 390 x 844, seat and chase camera: Heat 1 by day, Heat 2 boxed in, Heat 3 spikes, Heat 4 at night with the helicopter, Heat 5 jets, rain,
   the rear view, a near miss beside a truck. Rank what looks cheap. Then spend on the top of the list.
2. **Police cars and the nearest traffic:** real bodies on Ultra (panel lines, glass with a cabin behind it, wheels, lamps with depth, a light bar that lights the road and the cars near it),
   our own Coast Patrol design. Detail by distance; the far ones stay cheap. No real maker's shape or badge.
3. **The road:** asphalt with grain, seams, tyre marks and worn paint that hold up close; sun glint by day, light bars, lamps and tail lights reflected at night; wet in rain.
4. **Light and air:** richer sky and haze, sun and contact shadows that sit the cars on the road, tasteful bloom, motion blur at the edges with speed, spray, sparks, dust and heat haze.
   No crushed blacks, no smear over the road ahead, no effect that hides a hazard. Reduced motion turns the moving ones off.
5. **Clean edges:** no shimmer on lane lines, rails and far cars; no pop-in in view.

## Limits
- Looks only: no change to physics, traffic, heat, hit boxes, score or timing (the same seed gives the same run to the last number; `Game.ts` has the state string). Retro Low is unchanged.
- Smooth beats pretty: report draw calls, triangles, texture and target memory and frame cost before and after, and keep within a stated budget per rung. This machine has no graphics chip,
  so never claim a frame rate for an iPhone.
- The V&V, Diamond Boulevard and neon street budgets are nearly spent (HANDOFF): shared materials must not grow them. The page has a 16.7 MB one-file limit and goes out as three files; say what you add in KB.
- Pictures showing Ultra say it is sold separately. The three sponsors' boards stay out of them.

## Proof
Before and after sheet of the 8 moments and a short clip in `control/gfx/pursuit-ultra-hd-2026-12-23/`; one reviewer and one repair at most; pursuit, phone and render regression groups, `pursuit-loop`,
`transitions`, `venue-memory`, the stutter test's zero limit. Log in PROGRESS and HANDOFF.
