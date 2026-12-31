# The 30 movement problems to check first

Phase 0, original game `55addddc679ca500d1060b7f3c93c81a285117d2`. Ranked by likely distraction at ordinary viewing distance, then by how often a player might see it. Ranking is a judgement. Each row gives a reproducible observation and the next check. A large acceleration or a shared rhythm alone cannot establish a visible fault.

## What the evidence covers

* All 32 studio actions ran on six people at 60 Hz, LOD 1. The 192 measured takes have 53,832 samples, including the initial poses. [The complete table](METRICS-BEFORE.md) explains the measurements. These are the original block characters, including the original Chad.
* [The clean reel](before/OC-Ultra-motion-clean.mp4) covers nine examples in 28.267 s at 15 fps, front and side together. I inspected its nine-scene review sheet and the separate front and side samples for Chad turning the corner and jogging, and Danny stepping sideways. The first reel has a software texture-filtering artifact. The clean pass changes studio filtering only.
* Full filming was still underway at 23:04 PT on 30 December. I counted 52 completed MP4 and metadata pairs under `tests/out/motion/audit/clips/`. All six people had idle, walk, jog, stop, turn, corner, back and side takes. Four also had pace. This is a capture count. The full set still needs individual slow-motion review, in-place camera review and the three repair cycles.
* The times below use the start of each studio action, in seconds. For exact replay, select the person and action at 60 Hz and advance to tick n at n/60 s. The local trace is `tests/out/motion/before/samples/<id>--<action>.json.gz`, indexed by `rows[n]`. The six IDs in order are Jordy `mateo-reyes`, Luna `luna`, Danny `danny-tran`, Chad `chad`, Kate `kate-morgan`, Tyrone `marcus-bell`. The saved videos sample every fourth tick and can miss a one-tick event.
* Flat contact requires heel and ball markers within 5 mm of the floor together for at least 100 ms. It can include a landing, a pivot or a deliberate step. Foot low is the minimum skinned height measured by the studio. Wrist separation measures hand-bone origins. A palm surface or an object can be closer. Correlations compare the 26-bone angular speed waveform on the same clock. Shared cues can raise them.

## Ranked review list

| Rank | Person, action and time | What to look for |
|---:|---|---|
| 1 | Chad · corner · 1.70–1.85 s | His left forefoot moves 21.90 cm while both sole markers remain close to the floor. The ankle travels too. Review the turn against the grid and keep the loaded foot in place until it lifts. |
| 2 | Chad · jog · 0.52 s | The right shin peaks at 3,561°/s and changes velocity at 294,570°/s² on tick 31. Check the first leg exchange frame by frame for a knee snap. |
| 3 | Danny · side · 0.25–0.47 s | The right ball moves 14.83 cm from its initial flat position by tick 28. Check whether he slides into the first sideways step before lifting. |
| 4 | Tyrone · clap · 0.82 s | Even at the closest approach, his wrist origins are 55.37 cm apart. Compare with Luna’s 4.76 cm at 0.57 s. Inspect the actual palm gap before accepting either clap. |
| 5 | Chad · walk · 0.50 s | A skinned foot vertex is 3.02 cm below the floor at tick 30. Follow the sole through the heel strike. This exceeds the 1 cm floor criterion on the studio mesh. |
| 6 | Jordy · sit · 1.67–2.93 s | Both shoes stay at least 6.48 cm above the floor at ticks 100, 150 and 176. The side sample shows the legs hanging. Check the bench depth and knee angle against the short legs. |
| 7 | Luna · stool · 1.70 s | Right wrist angular acceleration reaches 153,557°/s² at tick 102. Inspect the switch into the seated hand pose for a sudden change of wrist direction. |
| 8 | Jordy · stool · 2.33 s | The lowest point of either shoe is 41.49 cm above ground, 18.49 cm above the studio’s 23 cm foot rail. Check for a leg dangle or an actual placement on the rail. |
| 9 | Kate · corner · 0.88 s | The left shin reaches 1,334°/s and 125,084°/s² together. Check the supporting knee as the character accelerates toward the bend. |
| 10 | Tyrone · back · 1.13 s | The right shin changes velocity at 133,026°/s² on tick 68. Inspect the backward weight transfer before the ankle leaves the floor. |
| 11 | Kate · side · 3.17 s | The right shin peaks at 1,860°/s and 111,310°/s² late in the strafe. Check whether the feet cross or the lower leg changes direction too abruptly. |
| 12 | Jordy · back · 0.45 s | The skinned foot low is −1.20 cm at tick 27. Repeat the first reverse step with floor contact markers and examine which shoe edge sinks. |
| 13 | Jordy · walk · 0.83–0.85 s | The right shin reaches 1,408°/s, then 84,464°/s² on the next tick. Check the transition from the first planted step into free swing. |
| 14 | Luna · sit · 0.78–0.88 s | The left ball covers 3.90 cm during a short apparent flat contact. Check the step back toward the bench and distinguish a deliberate pivot from a sliding heel. |
| 15 | Danny · sit · 0.77–0.78 s | His left shin peaks at 1,172°/s just before an 82,870°/s² change. Check for a leg pop as he reaches the seat. |
| 16 | Luna · rise · 0.70 s | Her left foot reaches 609°/s and 53,046°/s² at tick 42. Check the order of foot placement, forward lean and upward push in heels. |
| 17 | Chad · turn · 0.88–1.22 s | The left ball moves 1.29 cm during flat contact, followed by a 1,011°/s left-shin peak on tick 73. Check that turning actually pivots on the ball. |
| 18 | Jordy · talk · 0–4 s in the speech probe | At 60 Hz, two different lines with identical durations each produced the same 12 opening events and the same 1.583 s of open mouth. The comma did nothing. Reproduce with the [speech probe](face-and-hand-audit.md). |
| 19 | Tyrone · wave · 0.25–1.50 s | His right wrist rises 91.55 cm while head yaw changes by only about 2.1°. Check the almost fixed gaze against an actual recipient. The studio wave has no partner. |
| 20 | Luna · wave · 2.45–2.47 s | Her right upper arm reaches 248°/s on tick 147 followed by 14,908°/s². Inspect the exact end of the arm override for a sudden release. |
| 21 | Jordy · idle · 0–22 s | The hips travel 4.8 cm across but never forward or back to the stored precision. Both ankles stay horizontally fixed. The clean side sample also shows both forearms projecting forward. Check whether the still pose reads as braced. |
| 22 | Kate · two-step · 0–4 s | Her hips travel 24.53 cm sideways while neither ankle changes its lateral coordinate. The feet lift up to 7.5 cm. Check whether this reads as dancing in place instead of taking side steps. |
| 23 | Chad · party · 3.43 s | The right shin peaks at 945°/s and 103,444°/s². Inspect the recovery between hops, especially whether the knee absorbs the landing. |
| 24 | Chad · arm-pump · 1.67 s | The left shin reaches 806°/s and 95,201°/s² at tick 100. Check why a gesture led by the arms delivers such a sharp change at the knee. |
| 25 | Tyrone · pool-shot · 1.18–1.33 s | His left heel travels 1.95 cm during the recovery and stays in the same near-floor interval through 4 s. Inspect whether his stance slips while the cue should remain steady. |
| 26 | Danny and Tyrone · pool-stance · 0–4 s | Their movement waveforms correlate at 0.999959. Check side by side for identical easing and simultaneous weight shifts around the table. |
| 27 | Luna and Chad · laugh · 0–4 s | Their correlation is 0.99562. Even the least similar pair exceeds 0.96. Check the onset, breath and recovery for a shared mechanical rhythm. |
| 28 | Luna and Danny · counter · 0–4 s | Their correlation is 0.99888. Compare the shoulder and arm accents between the two workers, especially when placed together. |
| 29 | Jordy and Kate · pace · 0–4 s | The shared 1.25 m/s walk gives 0.98996 correlation. Check whether equal speed also forces near-identical step timing and arm swing. |
| 30 | Jordy and Danny · wipe · 0–4 s | Their speed traces correlate at 0.99594. Compare the repeated reach, stroke and pause at the counter. Give the two workers different recovery timing if the match persists in the venue. |

The clearest stop-frame priorities are the first jog exchange, Chad’s corner and Danny’s first side step. A different issue affects the way the group reads at a distance. Several paired actions share almost the entire timing waveform. Repeat those checks with natural start offsets before changing the animation. The normal walking result is useful as a control. Across the six actors the maximum flat-contact excursion was 0.13 cm, although a single marker near the floor moved as much as 8.57 cm during roll.
