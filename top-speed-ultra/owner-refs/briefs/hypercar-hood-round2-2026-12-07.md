# Brief: the OC Hypercar's hood from the seat, round 2 (owner, 2026-12-07 ~6:05 AM PT: "Keep rendering the hood")

The owner saw the car pass's hood before/after (`control/gfx/cars-pass-2026-12-07/1-hood-seat-before-after.jpg`) and
asked for more. The owner's words and rules from the first brief still hold (`hypercar-hood-seat-2026-12-03.md`, read it):
the hypercar's hood only, the cockpit camera unchanged, silhouette from the seat first, then the vents, then the paint;
real geometry, not a seat-only fake; the hood from outside stays the garage's hood (the owner: it "looks wonderful"),
unchanged or only better.

**The target** is `owner-refs/images/hypercar-hood-2026-12-03/02-seat-freeway-sightline.webp` (852 x 1846, the same
shape as the game's 390 x 844 phone frame). From the seat it shows, beyond the black windscreen base:
- a **shallow silver band** (roughly y 0.36-0.44 of the frame height): the road stays clear above it;
- a **raised centre spine**: a rounded ridge between the vents that rises toward the windscreen and catches a bright
  highlight;
- **two slim, dark, recessed vents**, one each side of the spine: black inside, a meshed floor, a lit lip;
- the **fenders swelling up** at the far left and right as rounded silver humps;
- **chrome-like silver** whose curvature shows in sky reflections: bright highlights, darker grazing angles.

**Where it stands after the car pass (ac6a6620):** the vents have a hex mesh, a spine was added, and the silver's
median brightness matches the guide (170 against 169). But from the seat:
- the hood still reads as flat pale panels with large black-and-white blocks;
- the vents read bigger and nearer than the guide's slim slots;
- the spine is faint;
- the highlights are weaker (90th percentile 197 against the guide's 209);
- a large plain white shape fills the left side.

The garage hood from outside is `owner-refs/images/garage-wide-2026-12-03/01-oc-hypercar-wide.webp`.

**Method**
- Trace the guide's hood outline (band edges, spine, vents, fender humps) and lay it over the game's seat frame at
  390 x 844. Close the shape gap first.
- Then compare the vents' size, position and darkness, then the paint (luminance percentiles and highlight contrast).
- Work in rounds. Each round pushes a sheet with:
  - before | after | the guide;
  - Retro Low and Ultra, wheel straight and left, by day;
  - each frame's draw calls and triangles.
- Up to three rounds. Stop early when it matches.
- Also check outside pairs (the garage stage, the chase camera), and sunset and night from the seat.
- Leave the other cars' geometry byte-identical (hashes).

**Checks:** `--only=boot,render,scarlatta`, and `phone "--check=hood from the seat|sleeves|forearms|steering wheel
centre"`, on the start and final builds. Notes go in `control/gfx/hood-round2-2026-12-07/`.
