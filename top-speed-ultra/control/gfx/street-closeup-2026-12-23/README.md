# Streets close up (2026-12-23)

`before-after.jpg`: Chapman by day and at night, and people on the pavement (day above, night below). Ultra, which is sold
separately. Software renderer, not a phone. Shading only: no triangles, textures, draws or instance data added.

- Traffic drew black at the back by day because it borrows the reflection map taken at your own car, whose lower half is your
  own shadow. Light from below now follows the sky overhead in that same map (`src/game/traffic/shade.ts`).
- Also: glass that reflects like glass, a crowned nose and tail, a boot line, spoked wheels, ribbed lamps, soft night glows
  (as bright as before from 100 m on).
- People (`src/game/anaheim/Crowd.ts`): rounder light, creases on cloth only, dark cloth that reads in shade.
- Retro is meant to be untouched: its lamps and people keep their own path.
