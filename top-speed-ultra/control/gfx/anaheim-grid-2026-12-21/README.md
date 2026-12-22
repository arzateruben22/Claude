# Anaheim street drives · December 2026

Ultra graphics sold separately. Included with the Founder Edition. These are internal test captures.

The CPU sweep drove 28 sections in both directions combined. It crossed 904 of 904 named links at 120 Hz, with traffic disabled to isolate curb impacts. The car travelled 241,329.3 m including overlaps in 2,672,585 ticks. Minimum speed was 4.8 m/s. A second physics sweep took all 634 lanes across 270 width changes at 20 m/s. No measured impact exceeded 6 m/s. The maximum was 5.88 m/s.

The renderer checked 56 lane approaches in each of four conditions in Free Drive. Each frame has moving traffic in the windshield. These are short approaches at separate camera positions. The full end-to-end runs are the physics checks above.

Open a street to compare the same 390 × 844 phone view in daylight on the left and at night on the right. Retro Low is on top and Ultra below. Each street shows lane two. Each row gives the lowest vehicle count and number moving in view across those four frames.

| Street | Direction | Cross street | Link | Lanes in direction | Traffic | Moving in view |
|---|---|---|---:|---:|---:|---:|
| [West La Palma Avenue](la-palma-avenue.jpg) | E | North Anaheim Boulevard | 1369 | 3 | 30 | 1 |
| [West Lincoln Avenue](lincoln-avenue.jpg) | E | South Western Avenue | 1011 | 3 | 32 | 1 |
| [West Ball Road](ball-road.jpg) | E | South Magnolia Avenue | 1054 | 3 | 32 | 2 |
| [East Katella Avenue](katella-avenue.jpg) | E | Anaheim Way | 739 | 3 | 32 | 1 |
| [West Orangewood Avenue](orangewood-avenue.jpg) | E | South Waverly Drive | 1311 | 2 | 30 | 1 |
| [South Euclid Street](euclid-street.jpg) | N | West Ball Road | 1248 | 3 | 32 | 1 |
| [North Brookhurst Street](brookhurst-street.jpg) | N | Brookhurst Road | 1137 | 3 | 30 | 1 |
| [Harbor Boulevard](harbor-boulevard.jpg) | N | West Lincoln Avenue | 315 | 3 | 32 | 1 |
| [South Anaheim Boulevard](anaheim-boulevard.jpg) | N | West South Street | 379 | 2 | 32 | 2 |
| [South State College Boulevard](state-college-boulevard.jpg) | N | East Cerritos Avenue | 682 | 3 | 27 | 3 |

The Overture extracts do not provide lane counts. All 971 existing links keep their original counts. New major streets use three lanes each way, 3.6 m each. No fourth lane was inferred. The extracts still leave gaps of about 397 m on Ball and 275 m on Orangewood. The CPU routes use mapped cross streets there. Connector distances do not count toward named coverage.

Run `npm run build`, copy `dist/top-speed-ultra.html` aside, then run `node tests/anaheim-grid-drive.mjs <copy> --matrix --all-lanes` and `npm test -- --only=anaheim-cpu`. Headless Chromium with SwiftShader estimates rendering on a software GPU. Actual phone performance remains unmeasured.
