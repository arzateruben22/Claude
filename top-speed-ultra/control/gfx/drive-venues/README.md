# Last call and the overhead camera

At closing, the player walks through a door and across the lot to their own car. Steering cancels the walk. Closed doors relock after the player clears the threshold. At Vega & Vinnie's, queued actions release their reservations before the walk, and the camera eases between the overhead and player views.

The before run used the two standalone builds from `f7e44e84` at 375 × 812. Switching the simulated clock from Saturday at 21:00 to Tuesday at 09:00 moved the player 26.27 m from the yard, 38.11 m from the taproom, 17.15 m from the sports bar and 2.96 m from the patio in one step. Switching the camera cut 20.76 m up and 20.75 m down in one frame, with a screen cover in both directions.

## Repeat

```sh
npx vite build --config src/onfoot/vite.config.ts
npx vite build --config src/onfoot/vite.sportsbar.config.ts
node tests/venue-exit-unit.mjs
node tests/venue-last-call.mjs --both --proof
```

Chromium uses SwiftShader and Low. The strips sample the 3D canvas at 375 × 812 and 1440 × 810, with loading elements and screen covers checked separately in the DOM. The walk test traces fixed simulation steps and renders the starting pose, two intermediate poses and the end. Camera strips show the start, frames 3 and 6, and the end. These checks measure movement and visibility. They do not estimate iPhone frame time.

## Results

| Route | Before jump (375) | After jump | Traced steps (375 / 1440) | Largest step | Final distance from driver door |
| --- | ---: | ---: | ---: | ---: | ---: |
| Yard | 26.27 m | 0 | 1,457 | 2.34 cm | 25.1 cm |
| Taproom | 38.11 m | 0 | 2,895 | 2.35 cm | 26.2 cm |
| TV room | 17.15 m | 0 | 2,111 / 2,112 | 2.36 cm | 38.9 cm |
| Patio | 2.96 m | 0 | 2,199 | 2.35 cm | 38.9 cm |

At both widths, all four walks started with last call, cleared the threshold, relocked the door and ended beside the car with **Drive** available. Where the counts differ, the table gives phone first. The simulated steps exclude movement during real-time draws.

The camera took 11 rendered frames each way, without any cover. At 375 the largest movements were 3.053 m up and 3.047 m back. At 1440 they were 3.054 m up and 3.074 m back. The CPU tests also passed at 15, 30, 60 and 120 Hz, including mid-blend reversal, reduced motion and a queued TV activity at closing.

The browser test reported PASS after all 12 checks. Its external scheduling script returned a shell syntax error after the test printed the result.
