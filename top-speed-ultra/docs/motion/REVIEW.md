# Human motion review

Watch the [16-second reel at normal speed](review/stride-28.mp4) and the [paired two-minute reel at quarter speed](review/OC-Ultra-motion-comparison.mp4). The reference is 55addddc6. The locomotion footage is db219b0c7. The four other chapters are 6ab56dc9c. These show the shared characters. The separate Real Chad branch changes Chad's body and movement.

These provisional ratings combine what I saw with the measured checks. The [patio minute](review/patio-60.mp4) uses the earlier f4954e774 build on Low at Saturday 21:00. I reviewed selected full frames and the [five-second intervals](review/patio-60.jpg). At 10 seconds a guest in red moves down the aisle. Between 25 and 30 seconds the two guests on the left turn to face each other. Their hands and most shoes are hard to see behind the furniture. This camera is too far away to judge speech, finger placement or foot contact. The [pickup correction](review/pickup-redraw.txt) is a later controller check and does not appear in the studio reel.

| Measure | Original | New sample | What I saw and what still needs work |
| --- | ---: | ---: | --- |
| Weight | 5 | 7.5 | Jordy's weight now goes over his feet before he leaves the bench. On the high stool a heel still appears unsupported during the transfer. |
| Feet | 4 | 8 | The intermediate shoe updates brought the old 22 cm backward step to 0.00 cm at the measured distances. Check more slopes and Luna's actual heels. |
| Hips and spine | 4 | 7.5 | There is visible counter-rotation in a walk. The seated upper body still tends to arrive in one piece. |
| Arms and hands | 5 | 7.5 | The elbow trails the shoulder. Tyrone’s clap closes and reopens. The regular runner still shows an open palm in profile. Close pair contact is studio-only. |
| Head and eyes | 5 | 7.5 | Both figures look at each other at handshake distance. Fine expression changes disappear in profile. |
| Talking | 3 | 6.5 | The timing track shows six shapes. The smaller changes can be hard to see. Synchronization with an actual voice recording is unverified. |
| Timing | 4 | 8 | The four 30 fps takes show an unbroken arm stroke, a turn led by the head and a clean stop. An interrupted gesture still approaches the arm speed limit. |
| Variety | 5 | 7.5 | Standing and walking traces differ over a minute. I haven't watched every neighboring group long enough to judge its loops. |
| Control | Unrated | Unrated | The 30, 60 and 120 Hz probes agree at common samples. The separate [touch check](review/thumbpad.txt) reached 44.65 m and the repeated pickup draw stopped moving the wrist. Device input-to-display latency is unmeasured. |
| Cost | Unrated | Unrated | Game HTML grew by 36,931 bytes in the c0b4fd574 build. A timed full scene and phone memory still need independent measurements. |

## Five weakest sampled actions

1. Luna mounting the high stool. The final seated pose is better than the way her weight gets there.
2. Jordy speaking. The emphasis is timed, but the smaller lip shapes need a close camera.
3. Kate recoiling. Her hands separate at different times, but her planted feet limit the impression of stepping back.
4. Jordy rising. His knees now clear the bench yet his weight settles abruptly at the end.
5. Regular Chad running. The hand looks flat in profile even though the elbow now has a clear follow-through. Judge the separate Part 4 hands in their own footage.

[Original audit](WORST-30.md) · [Measured checkpoints](TESTS.md) · [Source and license notes](SOURCES.md) · [Changes in order](LOG.md)

These results do not establish a game-wide minimum of 8. The short in-venue walk leaves the lower legs off-screen and has visible dithering. It is a camera diagnostic.

## Jan 1, 2027 · Revised movement samples

I compared consecutive front and side images on the original cast bodies in the viewer built from db219b0c7. These are my assessments of these clips at 30 captured frames per second. A phone performance score still needs a device.

* [Jordy walking](review/walk-28.jpg). The front shoe arrives with the opposite arm, and the heel comes up behind him. His torso stays quiet in profile.
* [Regular Chad running and releasing](review/jog-28.jpg). The arms take a final stroke into the stop. His open palm still stands out from the side. The separate Part 4 body is outside this comparison.
* [Danny stopping](review/stop-settled.jpg). The knee relaxes and both arms settle. The unrelated hand lift seen in [the first take](review/stop-early-fidget.jpg) is gone.
* [Kate turning](review/turn-28.jpg). Her head starts the turn. The trailing shoe stays under its own hip, though the legs briefly share a silhouette in one camera.
* [Tyrone clapping](review/clap-28.jpg). His palms meet at chest height in the middle row and separate in the last. The earlier empty space is gone.

Tyrone’s clap moved off the five weakest list after this review. Keeping his hands close through the contact frame fixed the visible gap in the earlier take. This does not verify the other characters’ finger geometry.

## Hard turn and frame pacing

The [8f72d2394 trace](review/reversal-feet-29.txt) exercises a sudden reversal I did not catch in the earlier controlled turns. A planted rear shoe had forced Danny’s hip down as his other leg swung. In the earlier run his shin changed by 180° in one tick. Over the revised 70 runs the largest limb change was 17.24° and pelvis displacement stayed under 19 mm per tick. The same reference poses survived an occasional missed 30 Hz draw. The result strengthens the gait evidence. I also reviewed [12 consecutive frames](review/reversal-31.jpg) starting at 2.05 seconds in the [new controller film](review/OC-Ultra-Run.mp4). Through the old failure point Danny stays upright. His rear shoe comes away from the floor and his knee changes direction without flipping. A hardware frame-rate score remains open.

## Updated studio and actual shoe contacts

[Download the studio and three films](review/Motion-Studio.zip). Extract and open Motion-Studio.html in a WebGL 2 browser. The studio uses the Part 3 cast with the cached neutral posture. The three films show earlier checkpoints. The Part 4 driver has a separate viewer. On Chromium with touch, 233 entries and 77 movements loaded locally. At 375 by 667 and 667 by 375 the controls stayed on screen. I tested movement selection, stepping and overlays. This does not certify every combination.

The later [stool transfer](review/tread/transfer.txt) resolves the previously measured sliding ankle for the seven standard rigs. [Luna's shoes](review/tread/heels.txt) use a separate check on the default skinned mesh at all three detail levels. Each sample covers the final second at 60 Hz. Settled shoes sat 0.4 mm above the tread or floor. The largest penetration was 2.89 mm in a jog. On a flat walk at least one shoe stayed within 0.89 mm of the floor or slightly below. This check does not cover the transfer itself, uneven ground or other outfits.

## Speaking on the patio

[The first cue](review/speech/close/bubble.png) and [the second cue](review/speech/close/caption.png) show the same guest turning toward his partner. The mouth changes along with the text and returns to rest. The evidence is two measured lines from a fixed camera, without recorded audio. The [test record](TESTS.md) includes both misses in the close-up setup and the wider camera.

The [new posture measurements](review/lot49/checks.txt) do not change the artistic scores. The [first live pair](review/lot49/pair.txt) missed the CPU allowance. After caching, all three isolated CPU runs passed. Device performance and every guest combination remain unverified.

## Measured cost in Lot 57

[See both pairs and limitations](TESTS.md#final-pose-cache-build-and-paired-scene). The revised median overhead was 0.45 ms with other renders running and 0.30 ms without them. Both means exceed 0.5 ms. A six-person frame took 205.9 ms in the second sample. Keep the performance check open.
