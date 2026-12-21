# A result you can drive through

The sprint result sits above the driving controls. Keep driving dismisses it. Try again is an explicit restart. Delivering Sal’s package gives one toast and payment on the ramp. The activity time stops at the finish while the car, traffic, city and audio continue.

After a normal game build, run `node tests/drive-journeys.mjs`, then repeat with `--high --wide` and `--ultra --wide`. The test places the fixture just before the event, then watches for a loss of control, a cover, a camera jump, paused audio or a stopped simulation. The delivery images show the drive continuing. The test records the toast event since it can expire before a screenshot on a software renderer.

| View | Sprint frames / steps / moving cars | Delivery frames / steps / moving cars |
| --- | --- | --- |
| Retro Low 375 × 812 | 10 / 159 / 30 | 13 / 195 / 68 |
| High 1440 × 810 | 6 / 111 / 30 | 6 / 120 / 136 |
| Ultra 1440 × 810 | 5 / 99 / 30 | 6 / 120 / 182 |

All six runs passed with traffic. The sprint awarded at least 45 credits. Delivery advanced the story once and paid at least 1,400 credits. The 375 test was repeated after the narrow-screen layout change. The earlier run also passed, at 8 / 135 / 30 and 13 / 172 / 68. The High and Ultra runs used the third frozen One Drive build. The phone rerun used the fourth. The JPEGs are quality 80.

The six activity and 22 story fixtures passed. The standalone card test passed 18 results each at 375 × 812, 812 × 375 and 1440 × 810 with both actions inside the safe area. These are Playwright Chromium runs with SwiftShader, not phone timings.
