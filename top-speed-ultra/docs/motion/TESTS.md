# What has been measured

These are development checkpoints on this branch. A pass applies only to the listed sample and the version at that checkpoint. The [original branch table](BASELINE.md) records the original game tests, interruptions and known failures. The [dated log](LOG.md) records changes made after each take and any intermediate failures.

## Original tests repeated on the changed branch

| Original check | Before | Later checkpoint |
| --- | --- | --- |
| onfoot-walkers | Pass, High 42 m backwards movement up to 22.09 cm | [12/12 passed](review/walkers-31.txt) after intermediate leg updates, peak backward ankle movement 0.00 cm at printed precision |
| onfoot-motion | 42/42 dances, 14/14 turns | [42/42 dances, 14/14 turns](review/legacy-studio-31.txt), peak vertical hip speed 0.66 m/s |
| onfoot-stride-strip | Interrupted | No complete run on this revision |
| onfoot-talkwalk | Not run | Not run |
| sportsbar-crowd | Pass | [Pass](review/bar-crowd-31.txt) on the updated crowd |
| probe-motion | Pass | [Pass](review/probe-31.txt), a traffic reflection check |
| walk-light, cast-perf | Not run | Not run |
| luna-figure | 30/30 | [30/30](review/luna-figure-31.txt) |
| luna-cases | Failed at module resolution in all three states | [Stock command failed](review/luna-failures-31.txt). [Separate diagnostic](review/luna-diagnostic-31.txt) had zero failing assertions in all three states |
| luna-markup | Height and lock text assertion failed | [Same assertion failed](review/luna-failures-31.txt) |
| luna-seated-skirt | Interrupted after four rows | Not run |
| luna-build, luna-menu, luna-game-shoot, luna-memory | Not run | Not run |

The Luna switch helper was used for the on and off diagnostics. It has no independent assertions. The heavier original checks listed above require their own game or venue runs. Their absence leaves the full cast memory, crowd rendering, lighting, dialogue and clothing checks open. I did not run a back-to-back 120-second performance test during simultaneous software rendering on this host.

## Local animation tests

All names below refer to `tests/motion-<name>.mjs`. The [runner](../../tools/motion/checks.mjs) reports standard runs separately from `--break` fault injections. An injected fault is useful only when the unchanged test detects it.

| Check | Observed result | Scope |
| --- | --- | --- |
| feet | Pass, [fault detected](review/negative-walk.log) | Planted sole markers, steps, kerbs, slopes, skipped pose frames |
| joints | [Pass](review/joints.txt), [fault detected](review/negative-walk.log) | Seven locomotion drills, local rotation and rate limits |
| blend | Pass, [fault detected](review/negative-walk.log) | 49 base pairs and 500 seeded switches. Overlay combinations remain incomplete |
| variety | Pass, fault detected | 20 standing traces and 20 equal-speed walks, each 60 seconds. The neighbor check uses groups of five |
| rate | Pass, fault detected | 30, 60 and 120 Hz common output times on seven rigs |
| stride | [Pass](review/stride-27.txt), [fault detected](review/palm-27.txt) | Seven characters at four paces. Compares forward separation of the wrists with the opposite ankles, shoulder sweep, hip rise and abrupt sprint release |
| clap | [Pass and fault detected](review/palm-27.txt) | Block palm contact planes for seven body shapes at three rates. Wrist displacement by 4 cm removes all measured contacts |
| contact | Pass, [fault detected](review/wave-negative.txt) | Rig markers. Separately see the [skinned handshake](review/contact-mesh-d.log). Actual door contact is unverified |
| talk | [Pass](review/speech-timing-3.txt), fault detected | Synthetic dialogue and cue timing, no recorded voice test |
| input and run | [Pass](review/stick.txt) | Simulation stick through the Player, with no device or screen latency |
| drive | [Pass](review/drive.txt), fault detected | Three running paces and recovery. This check measures the runner's arm drive |
| wave and hand | [Pass](review/props-c.log), [wave](review/wave-negative.txt) and [palm](review/hand-negative.txt) faults detected | Raised and lowered arms, delayed greeting and interrupted gestures |
| seat | [Pass](review/seat-3.txt), [fault detected](review/seat-negative.log) | Bench approach and rise, ankles, seat anchor and high tread in a controlled scene |
| props | [Pass](review/props-c.log), [fault detected](review/props-neg-c.log) | Three reaches and three leans, measured relative to the chest |
| react | [First pass](review/react-a.log), [fault detected](review/react-neg.log), [second run failed](review/cast-b.log) | The higher hand exceeded the arm rate threshold. The revised hand motion passed at 358–462°/s on seven people |
| dance | [Pass after adjustment](review/cast-b.log), [fault detected](review/cast-neg-b.log) | The [first check](review/dance-a.log) found identical head and torso signatures. All eight are now different at 96 and 118 BPM |
| style | [Pass](review/cast-b.log), [fault detected](review/cast-neg-b.log) | 225 regulars in different outfits and venues, ten fixed profiles |
| cost | First corrected run failed at +1.062 ms per frame | The first preflight omitted the additional leg work. The revised test measures the rigs, without renderer, phone or full crowd draws |

No absolute frame-rate or physical touch claim follows from a CPU fixture. The original application limits remain unchanged.

### Combined run at d7cc07319

[All 18 results](review/suite-d7.txt). Seventeen passed. The [cost case](review/cost-d7.txt) failed the CPU limit. In an independent process, the fault injection [caught a simulated 8 MB overrun](review/cost-injected.txt), and the same CPU preflight returned +0.136 ms, which illustrates the noise of timings on a shared machine. The [other injected faults](review/negative-d7.txt) in rain, style and dancing were detected. There were no code changes between those two builds.

### Source check

The [31-file check](review/checked-types.txt) reported zero diagnostics. It checks 29 changed on-foot sources plus the studio viewer and contact helper under the project's TypeScript configuration. This is additional to the production build because the game-specific type project excludes the on-foot subtree. Run `node tools/motion/typecheck.mjs` from the project at the committed revision.

### Repeated timings

`node tools/motion/cost-series.mjs` runs three fresh processes, with the original threshold in every one. Any failed child leaves the series red. This retains a complete independent log and every reported median. The fixture measures the rig update, including the extra leg updates. It does not measure renderer calls or establish iPhone performance.

### Solver at 97964951f

[Five retests](review/solver-979.txt). Cost, planted feet, joint angles and rates, dance and time-step checks passed. The 48-body preflight reported 1.582 ms per frame on the original and 1.041 ms on the revision. The measured retained difference was −2,096,916 bytes. The gzip change on the two test bundles was +16,631 bytes. Process order and shared load varied, so this does not prove the game became faster or smaller. The maximum planted drift at tested pose times was 0.171 cm. The 30 and 120 Hz probes matched 60 Hz to three decimal places in degrees and mm.

### Production build

[`npm run build` output](review/production-979.txt). The level generator, `tsc --noEmit -p tsconfig.game.json`, Vite and the single-file step completed. Vite warned that a minified chunk exceeds 4,000 kB. No size limit was changed. The comparison below uses the same unmarked HTML file from each production build.

| Revision | Bytes | SHA-256 |
| --- | ---: | --- |
| Original | 28,157,986 | `ff7665c77980ea4b9710e11e791528b227d8a4298344efca8afb6b82999ddbf1` |
| Solver 97964951f | 28,192,583 | `0b205ca49cf7275d29e7a1a495d5a3acabeec48ff406fa63d203fc51c3eada47` |

The raw page grew 34,597 bytes. This measures HTML, not the installed app. The last game source change for this build was 97964951f. The later documentation and measurement tools are excluded.

### Arcade gait and hand contact

At `6ab56dc9c`, [all 31 checked sources](review/types-6ab.txt) had zero TypeScript diagnostics. The [earlier gait checkpoint](review/stride-27.txt) includes a 30 Hz frame in which the second step crosses the idle threshold. Keeping the intermediate step's state corrected a measurable timing difference. All seven actors matched the 60 Hz reference to 0.001 mm and 0.001° on the straight and turning controller runs. The standing comparison used 273,000 bone samples. Its largest differences were 0.088 mm and 0.312°.

For the shoulder test, the wrist and ankle scores are the normalized dot products of the two forward separation traces. The opposite hand leads when the score approaches +1. The current walk, jog and run scores range from 0.96 to 0.98. At 4.30 m/s, the wider sprint scores 0.91 to 0.96. The walk sweeps through 45° to 62° across the seven rigs. The faster outdoor run sweeps through 86° to 94°.

### Paused draws and stopping

The [release and pause trace](review/stop-pause-28.txt) records the failures, fixes and reruns from the updated animator in db219b0c7. On the walk release, Danny's wrist formerly rose above his shoulder. Compare the [early fidget](review/stop-early-fidget.jpg) with [the corrected release](review/stop-settled.jpg). The first sample uses 15 fps. The second shows twelve consecutive 30 fps images through the same part of the stop. The updated probe also checks the actual finger rigs' palm planes alongside the simpler crowd hand geometry.

Both the turn and the resumed run now include twelve extra draws with zero elapsed time in the 30 and 120 Hz cases. The 60 Hz control continues without interruption. Each straight and turning trace matched the reference at common sample times. All three [deliberate failures](review/faults-28.txt) were caught. These are a displaced wrist, an abrupt elbow movement and a doubled animation clock. The detailed hand check uses the configured contact planes and cannot rule out all finger or ring intersections.

### Repeated draws during pickup

`node tests/motion-redraw.mjs` uses the same `holdArm` call as the venue when the player is 47% of the way into holding an object. After a normal draw, the test repeats that tick once at 120 Hz and twice with zero elapsed time. It measures the wrist joint in world space and the elbow rotation. This is the hand bone's origin, not the ends of its fingers.

The [seven-actor record](review/pickup-redraw.txt) shows why the pause test alone missed it. A second blend over a 47% hold gives 71.91% even if the controller has not moved. The largest wrist displacement over those repeats was 331 mm. The player now restores the pre-overlay output of the last simulation tick. The change was zero at the recorded precision on the same walk and on a repeated initial frame. An extra deliberate arm blend failed for all seven rigs. The reusable player buffer is 107 64-bit numbers, or 856 data bytes. No crowd member receives one.

### Game build with the revised player

The [game build](review/production-28.txt) passed the level generator, game TypeScript project, 993 Vite modules and single-file step. The game TypeScript project excludes the on-foot directory, so a separate source check is still needed. Vite retains its large chunk warning. I checked the newest player buffer, the initial pose save and the duplicate pose restore in the two compiled chunks `broadcast-Cc0d0Ohb.js` and `index-CHN90JeK.js`.

| Game HTML | Bytes | SHA-256 |
| --- | ---: | --- |
| Original 55addddc6 | 28,157,986 | `ff7665c77980ea4b9710e11e791528b227d8a4298344efca8afb6b82999ddbf1` |
| With c0b4fd574 edits | 28,194,917 | `ce82d2663de7b3a449ccca64e188469bfb6b088dd628b06f7bbfb527d8b51fe1` |

The difference is 36,931 raw bytes. The separate [Vega & Vinnie's build](review/patio-build-27.txt) for filming was made at f4954e774 and is sealed in the take manifest. It predates the later pickup, applause and stop adjustments.

### Direction changes and missed frames

The [Lot 57 build](review/lot-28.txt) passed at c0b4fd574. It predates the following correction. The [new reversal test](../../tests/motion-reversal.mjs) checks 70 runs on seven body shapes at 8f72d2394, including a walk, acceleration, stick reversal, cross-heading turn, stop and restart. It compares the main trace at 60 Hz to one with seven draws delayed for three or four simulation ticks. Nine extra runs per character move the reversal to different points in the stride.

In [the diagnostic before this fix](review/reversal-peaks-before.txt), Danny dropped 190.65 mm in one 60 Hz step and his left shin flipped 180°. At the [new checkpoint](review/reversal-feet-29.txt), the largest one-tick root change across the 70 runs was 18.90 mm. The largest local non-root turn was 17.24°. Each of the seven delayed runs matched its 60 Hz reference to 0.001° and 0.001 mm at every common sample. The separate shoe test recorded at most 0.171 cm of drift. These results measure pose continuity, not clock time on a device.

### Interrupting a reach

The [full 8f72d2394 run](review/normal-29.txt) passed 21 of 22 checks. The [wave check](review/wave-before-29.txt) included interrupting a hand against the face. Its arm moved 1,120°/s at 30 Hz, over the unchanged 1,100°/s cap. Four trial release times showed a tradeoff. The [trial at 304 ms](review/wave-times-29.txt) stayed below both caps at 30, 60 and 120 Hz. The next longer release at 310 ms took 325 ms to finish at 120 Hz once the first movement was included, exceeding the 320 ms limit. Only the hand-to-face action has the new release. Travel responds immediately.

The [control record](review/control-29.txt) shows the first simulated stick response after 33.3 ms at 30 Hz and 16.7 ms at 60 and 120 Hz. Vertical eye travel was 29.79 mm normally and zero in reduced motion. The 48-rig CPU fixture at this checkpoint measured 1.318 ms before and 1.155 ms after. The full rig and scene costs still need independent review.

### Gesture release retest

The [unmodified checks on 6d143e11e](review/release-30.txt) now pass. Peak right arm speed while interrupting a gesture was 1,051°/s at 30 Hz, 1,075°/s at 60 Hz and 1,069°/s at 120 Hz. The longest measured release was 317 ms. Hand placement and reactions passed again. Deliberately removing the response delay failed on the small wave. All [22 deliberate faults](review/injections-29.txt) had also been caught on the preceding revision. The 21 other passes and the later targeted retests came from separate runs.

### Existing route and figure checks

* [Lot 57 walkers](review/walkers-31.txt) passed 12 of 12 at 30 and 60 Hz after an [initial replay failure](review/no-observer-31.txt). The new player-directed glance assumed an observer was present. The standalone route builds a crowd without a player. Those walkers now use their normal route without looking for someone who is absent. No test setup, threshold or assertion was changed. Backward ankle movement printed as 0.00 cm at 24 m and 42 m.
* [Luna figure](review/luna-figure-31.txt) passed all 30 assertions. Walking and jogging shoe lows were −2.8 mm and −2.7 mm. The timing note for the heavily loaded host is not a phone benchmark.
* [Traffic probe](review/probe-31.txt) and [sports bar crowd](review/bar-crowd-31.txt) passed. The former tests reflection positions. It does not assess pedestrian motion.
* The [stock Luna checks](review/luna-failures-31.txt) failed at the same two places as on the original tree. Node cannot resolve the extensionless platform import in the graphics bridge. The menu check expects a metric height followed immediately by the lock message, while the actual text uses feet and inches. The source and test expectations are unchanged.
* The [source check](review/types-31.txt) at 2f3dc076f found zero diagnostics across 31 changed TypeScript files. This supplements the earlier full build.

### Repeated CPU measurements

[Three fresh runs](review/costs-31.txt) at 2f3dc076f passed. The 48-rig CPU deltas ranged from −1.522 to +0.373 ms per frame, with a median of −0.700 ms. Each pair of compressed measurement bundles differed by +18,920 bytes. This shared Linux host produced both faster and slower measurements. These data cannot establish sustained frame rate, input latency or memory headroom on an iPhone.

### Fixed camera in Vega & Vinnie's

The [60-second recording](review/patio-60.mp4) and [camera proof](review/patio-60.json) passed at f4954e774. The recorder measured zero camera displacement across 600 distinct JPEG frames. The encoded H.264 file contains 600 frames at 10 fps and runs for exactly 60 seconds. The final sampled Low frame reported 82 draw calls, 120,770 triangles and 127 programs. A single render sample gives no frame-rate, memory or shader regression verdict. All movement comes from the game running on its fixed simulation clock.

### Regular motion studio on two phone layouts

The [pinned studio](review/standalone-30.json) at 6d143e11e passed the [touch and layout checks](review/phone-30.txt) in desktop Chromium. I inspected the full-page [375 × 667 portrait](review/latest-portrait.png) and [667 × 375 landscape](review/latest-landscape.png) pictures. All 233 people and 77 movements were available in each selector. A single tap advanced the paused jog by exactly 1/30 second. Skeleton and shoe contacts were on in the second view. The landscape notes extend below the initial viewport. All controls fit horizontally, and the checks saw no page error or external request. Physical device testing remains open.

### Luna module resolution diagnostic

The [unchanged cases and markup commands](review/luna-failures-31.txt) still fail. A separate [Node diagnostic](review/luna-diagnostic-31.txt) supplies the missing `.ts` extension only for the `../platform` import in `src/ultra/bridge.ts`. The shipped and forced-on runs each passed 11 checks and skipped one. The forced-off run passed 4 and skipped 8. No assertions failed under this resolver. It is a test-only hook. The game, server, switch and assertions are unchanged. The separate markup failure remains.


### Mixed draw intervals and repeat input

The [touch review](TOUCH.md) has a separate build and uses the two production animators side by side. The [mixed interval test](review/cadence.txt) at 87920ba81 covered seven regular bodies and both fitted driver detail levels. At 3,546 displayed instants, the movement stayed within 1 mm and 1° of the corresponding 60 Hz reference. The injected 35 mm displacement failed all nine runs. The comparison includes skipped draws, duplicate draws, stops, reversals and restarts. It does not measure actual display timing.

### Original dance and turn studio

The [original studio check](review/legacy-studio-31.txt) ran against a fresh 109-module build of fad364941. The first browser launch stopped because this host has Chromium 1254 and the installed test dependency requested 1194. A temporary path inside the ignored test output directed Playwright to 1254, matching the original run. The unchanged test passed all 42 dance and 14 turn checks. The worst reported supporting foot travel remained 0.00 cm. Peak vertical hip speed through two right-angle turns fell from 1.83 m/s to 0.66 m/s. The original 2 m/s limit stayed in place.

### Remaining review limits

The footage covers eight paired actions, the shorter real-speed samples and one stationary venue camera. The [scores and weakest five](REVIEW.md) apply to those samples. Three full review rounds for every movement on every body and a real-venue replay of each movement are incomplete. The desk checks cannot establish a hardware frame-rate score, input-to-display latency, thermal behavior or full-scene memory. See [integration gaps](INTEGRATION.md) for the event, vehicle and interaction work that still requires game hooks.

### Player crossings at a 15 cm kerb

The [paired measurements](review/kerb-pairs-32.txt) cover Danny walking and jogging on flat ground, stepping up, stepping down and crossing obliquely. The test uses the actual player, an empty collider set and a walk grid with a raised section at z = 1.60 m. Shoes use the geometry of the drawn level-one mesh. The original sole test tracked a contact point. It could pass while the ankle crossed the full riser in a single frame.

At 60 Hz the uphill jog's largest vertical ankle step fell from 153.54 mm to 30.83 mm. The largest shin rotation fell from 180° to 16.58°. The downhill jog's largest hip drop fell from 116.26 mm to 28.69 mm. The 24 route and rate combinations used the same controller input. Forward position and player height matched across 5,040 displayed samples, and all six flat-run traces were byte-identical.

Run `node tools/motion/checks.mjs kerb` and then `node tools/motion/checks.mjs kerb --break`. In the [test record](review/kerb-control-32.txt) the first fixture failed during asset loading. After bundling the required asset URLs, the unchanged pose and shoe limits passed at 30, 60 and 120 Hz. Disconnecting the avatar's terrain sampler failed all 18 step crossings while the six flat controls passed. This covers a controlled pedestrian crossing. It does not establish that every slope, bystander, shoe shape or step height is clear.

### Updated shoulder motion and printed speech, 0e24b2607

[Movement results](review/stride/combined.txt) record all 25 passing cases in the run without cost. The nine rig variants, including both fitted driver settings, also matched the displayed frames of their own uninterrupted 60 Hz runs at 3,546 sample times. [Rerunning the earlier arm path](review/stride/spread.txt) failed the added width check on all seven block bodies. That metric measures relative width from directly behind at running speed. The fitted model has its own arm rig and separate tests. [Speech shapes and blinks](review/speech/BLINK.md) were sampled on the printed cast.

[Two three-process preflights](review/stride/performance.txt) retained the same +0.5 ms CPU, 4 MiB memory and 1.5 MiB transfer limits throughout. The 91d98ea6a run failed. Its changes in milliseconds per frame were −1.171, +0.637 and −0.072. On the subsequent 0e24b2607 build, binding all three measurements to one CPU gave −0.189, −0.711 and −0.783 ms per frame. Each trial measured both old and new. The compressed rig fixture grew by 20,639 bytes. Code and scheduling differed across these two sets, so the difference cannot be attributed to the last shoulder adjustment. These timings neither establish a speedup on the phone nor settle the full crowd budget.

On a fresh attempt with the original frozen venue pages, onfoot-stride-strip reached the screenshot for the first venue. Playwright timed out after 30 seconds at the screenshot call, after fonts loaded. No complete strip was saved. This remains a failure to capture.

### Spoken lines at Vega & Vinnie's

Run `node tests/motion-conversation.mjs` and repeat with `--break`. The normal run passed at 30, 60 and 120 Hz. Skipping the speech cue on purpose failed with “Speaker never received line”. The test uses the venue helper, Greeter and Utterance with stand-in bodies. It samples six non-rest mouth poses, the closed ending, nod and lean from the listener, the current turn's time limit, and the second guest's delayed greeting. It also checks that missing bodies do not acquire a mouth, and that walking, holding food or a drink, sitting, getting up, an existing action and Reduce Motion prevent a wave.

All 22 original `onfoot-social` cases passed. `motion-talk` passed at all three rates and `motion-wave` passed eight gestures on each of seven regulars, including the separate interruption checks. Results apply to the Part 3 rigs. Part 4 has its own Chad.

The [run record](review/speech/venue-checks.txt) includes `motion-rate`, `motion-blend` and `motion-clap`. All three passed. Among 549 transitions the largest first-frame angle was 7.44 degrees at the right forearm. Standing at matched sample times showed at most 0.0877 mm of position difference and 0.3119 degrees of rotation difference.

The [34-file motion type check](review/speech/venue-types.txt) at ba8eb9e6d returned zero diagnostics. The isolated game build and browser capture are separate.

## 2 January, venue and posture checks

The [first live pair](review/lot49/pair.txt) used the original Lot 57 page and an isolated build after the speech changes. The latter predates the last stool change. Each recorded 90 samples in the same scene at the same position. Median animation time increased 1.3 ms. This exceeds the 0.5 ms allowance. [Raw data](review/lot49/measurement.json) includes very large stalls under shared CPU and graphics load. JS heap increased 2,808,661 bytes after collection. These numbers cannot establish device memory. The game after the stool change built at 28,201,025 bytes, up 43,039 bytes over the original.

[CPU and pose checks](review/lot49/checks.txt) retain the first failed attempt, a profile, and three fresh processes on each side of the posture change. The first series had two failures. All three passed with the cache. The isolated 48-actor check is separate from the live comparison. Timing is variable, including unusually slow baseline samples. An earlier launch failed in Git with EPERM before measuring and was repeated with access to read the revision.

At the club, the first capture saved before the bubble reached the screen. The revised capture waits for the displayed line and checks its bounds. [Patio shot](review/speech/patio/bubble.png) and [second line](review/speech/patio/caption.png) with [actual speech poses](review/speech/patio/observed.json). The first close-up attempt relied on non-collinear scenery points which the patio lacked. Switching to the venue origin fixed the transform. At 0.95 m the first line did not show. I reframed at 1.52 m with space above the crown. [Close shot](review/speech/close/bubble.png) and [second line](review/speech/close/caption.png) with [pose samples](review/speech/close/observed.json). Both lines ended at rest. The regular camera and second close camera passed. These tests exercise text placement and the speaker's actual pose cursor. They are not synchronized speech recordings.

## Final pose cache build and paired scene

[Production build](review/lot51/production.txt) at 4af49ad3c passed with the existing large chunk warning. The controlled [Lot 57 repeat](review/lot51/repeat.txt) compared the frozen game against this version including the posture cache. I verified both page hashes, matching camera, time and seed, the 90 steps in each run and the two screenshots. [Raw data](review/lot51/measurement.json) · [Before](review/lot51/before.png) · [After](review/lot51/after.png).

On the same software renderer while the Harbor cameras were working, median animation time increased 0.45 ms, mean increased 3.686 ms, and the 95th percentile increased from 10.3 to 30 ms. The median meets the 0.5 ms allowance. The mean clearly does not. Draw counts were unchanged. Heap after forced collection grew 348,145 bytes, excluding graphics allocations. The final game grew 43,548 bytes before compression, 16,789 after gzip. No browser or worker errors.

### Repeat without concurrent street rendering

[Statistics and hashes](review/lot51/quiet/quiet.txt) · [90 steps per build](review/lot51/quiet/measurement.json) · [Before](review/lot51/quiet/before.png) · [After](review/lot51/quiet/after.png)

The same files, entry point, camera and seed were checked again. I reviewed the two frames. The position and lighting match. This view is too wide for detailed motion scoring. Both runs have five or six active bodies and 102 or 103 draws. The sixth body appears one step later in the revised sample. Median animation increased from 0.50 to 0.80 ms. The 95th percentile went from 5.1 to 6.1 ms. Mean cost rose by 2.826 ms, above the 0.5 ms allowance. All samples count. At step 68, animation took 205.9 of 240.2 ms inside the crowd update for six bodies. The other two slowest revised animation samples were 22.4 and 11.0 ms. No worker errors or draw count increase at step 68. The earlier paired run peaked at step 70. These measurements do not identify the cause.

The second post-collection heap difference was −23,670,330 bytes. The swing between runs makes the heap delta inconclusive. Native and graphics memory require separate measurement. The fixed file increase matched both times. This is software Chromium, with no iPhone performance result.

### Lot 57 timing trace

`MOTION_TRACE=1 MOTION_CHROME=/workspace/glchrome node tools/motion/venue-cost.mjs trace52 tests/out/motion/frozen tests/out/motion/production50`

The diagnostic adds start and end marks to each simulation step and records main-thread events of at least 0.5 ms that fall entirely within a step. Both pages returned all 180 marks. I checked the hashes, camera and seed again, and reviewed the two images. [Paired samples](review/lot52/measurement.json) · [Summary](review/lot52/trace.txt) · [Original events](review/lot52/before-events.json) · [Revised events](review/lot52/after-events.json).

The original showed minor garbage collections in steps 19 and 63. The revised run recorded V8 deoptimizations in steps 18 and 59. The revised animation time at step 68 was 1.7 ms this time. Its two slowest steps between 60 and 76 took 12.6 and 11.2 ms, with no matching recorded events. Across all 90 steps the maximum was 16 ms for the revision and 13.1 ms for the original. These results do not reproduce or explain the earlier 205.9 ms sample. The events can overlap, miss scheduling delays or omit longer work spanning step boundaries. Tracing and concurrent tasks change the timings. Retain both normal runs for comparison.
