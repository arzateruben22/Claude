# Where to check movement

| In the game | What still needs a separate check |
| --- | --- |
| Standing, foot placement, starts, turns, walk, run, braking to a stop and recovering share the Animator. A lower-body step fills the gaps between full crowd poses. | The [two-body control review](TOUCH.md) drives both rigs from one controller. Part 4 still uses its own solver and fitted shoes. Check Luna's heels and hem in her own rendered poses. |
| Lot 57 uses delayed, directed waves, passing offsets, the rain response and timed dialogue. The guest and cast faces take speech and listening cues. | A spoken clip would need to supply a normalized loudness value to `Utterance.step`. The current dialogue tests use written lines. No recorded speech was available to test. |
| A player or a guest can use `Person.gesture?.('wave')`. It yields to movement and keeps both hands out of the way of the controls. The existing button layout is unchanged. | The player has no new gesture button. Close two-person holds are viewer demonstrations. The skin contact helper lives in the viewer. They have not been inserted into free navigation. |
| The hand and seat tests cover held objects and bench or stool motion. The ordering action can trigger a payment gesture. | The reach overlay for doors and the leaning motions still need actual surface anchors. Check transfer on a lounge chair and curb, taking a glass and exchanging it across the counter. |
| The existing beat drives eight guest dance styles. Staff can serve, pour and greet. The original audio remains intact. | No active DJ position was found. The DJ is available in the studio. Vega and Vinnie have distinct pace settings but no corresponding cast slots in the active lists. |
| In the Lot 57 test interface, `motionEvent(kind,x,y,z)` takes a local position for `pass`, `near`, `siren` or `helicopter`. The on-foot world already pauses the road clock. | These events require a live source when the driving world supplies one. No road event is fabricated. The existing driver hand and entry paths remain in place. Steering does not convey brake pressure or impacts to this animator. There is no new entry or exit tracking in the vehicle code. |

## Joining the two animation branches

The [seven-driver touch demo](TOUCH.md) loads both animators into the same test scene. It found a repeated-draw problem in the fitted driver. Its repair was checked at c87186d02. The two production branches remain separate. The regular [motion studio](README.md) in the review archive is the 6d143e11e viewer, so it shows the original Chad.

When integrating the two branches, recheck both characters after applying the shared solver. Keep Part 4's choice of `realChad` and the guarded `driverStride` code in the combined Animator. It selects the stride's timing, reach, foot clearance, toe pitch, recovery and the special hard stop. In particular, a hard stop has its own timed final step, reduced landing distance and eased upward release. Keep his fitted sole lengths separate from the general ankle offsets in `blocky/figure.ts`. Do not change the other cast members to the driver's curve.

Recheck the original cast, ordinary Chad and the two Part 4 looks at 30, 60 and 120 Hz. Include a full-speed stop, a sharp corner, planted foot markers on a kerb, walking beside another person and a talk gesture after running. Repeat the profile in the combined build. A result on one branch does not validate the other. The Part 3 [test ledger](TESTS.md), [provisional scores](REVIEW.md) and [dated log](LOG.md) record what has actually been seen.
