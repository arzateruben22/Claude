# Human motion log

## Dec 30, 2026 PT · 22:30
The original player and crowd implementation at 55addddc679ca500d1060b7f3c93c81a285117d2 is unchanged. Read Part 3 and the original animation tools. The review studio builds from the old drive helper and real game modules. Run node tools/motion/build.mjs tests/out/motion/before-studio then node tools/motion/film.mjs tests/out/motion/before-studio before --fps=15. Local capture used Chromium with software GL. The untouched production game and original scripts are also archived for comparison in tests/out/motion.

Shared the first reel before animator edits. The accompanying JSON gives the exact source page hash and durations. ffprobe reports H.264 868 by 508, 424 frames, 28.267 seconds. Front and side are synchronized, sampled at 15 fps with 60 simulation updates per second. These nine examples cover six people, including the original Chad. Some clothes show severe dark speckling under the software renderer. Isolate that renderer issue before filming all movements. Keep this first reel with its limitations.

Next run the independent measurements on the frozen page, review the worst 30, complete the remaining film and old checks, then tackle standing. The final comparison, the patio film, the iPhone performance test and every after score remain open. See BASELINE.md for original failures. Part 4 has its own branch and does not unlock changes to any other body.

## 22:40 · Studio filtering check

Mesa llvmpipe reproduced 626 black pixels in the selected Tyrone shirt patch, then zero when the review capture set texture anisotropy to one. Restoring four produced the same 626 again. Reducing the depth range did not help. This change applies only to the studio capture path. Atlas initialization now precedes facesReady. The fresh Jordy sample has clean cloth. No shipped source has changed.

Clean build hash 127dd85c04bad05aae8e9f774bd1c73b6c23a53b0cd632f2225a71c6f9448fa9. Build with node tools/motion/build.mjs tests/out/motion/clean-studio. Film the same nine scenes using node tools/motion/film.mjs tests/out/motion/clean-studio clean --fps=15. The long pass uses tag audit and --all --fps=15. It stores a finished file and exact capture settings after each movement and person. Rerunning resumes identical completed clips. The earlier scoring run is still reading before-studio, whose game simulation is identical. Changes to texture filtering do not move joints. Await the complete reports before making any animator edits.

## 22:46 · Corrected before reel shared

The second film under before/ uses the same original animation and all nine cases. It is the clean copy to review. H.264, 424 frames, 28.267 seconds at 15 fps. Spot views of all nine scenes show the speckle gone. The full film queue started at 22:44:49 PT and has 192 independently saved takes. The second queue measures all 192 without rendering video. There are early signs of substantial flat-contact drift turning the corner, especially Chad around 1.70–1.85 s. Do not conflate heel lift with both heel and toe staying down.

## 23:04 PT · Original movement measurements and ranked review

[METRICS-BEFORE.md](METRICS-BEFORE.md) covers 192 measured takes, 53,832 samples at 60 Hz, 26 shared joints and 480 actor pairs. All samples returned a skinned foot low. The simulation used the frozen before studio. Reproduce with `node tools/motion/score.mjs tests/out/motion/before-studio before`. The completed traces in `tests/out/motion/before/samples` also passed a separate `--from-samples` report run. That report separates flat contact from heel roll.

[WORST-30.md](WORST-30.md) ranks 30 observations with actor, action and playback times. Chad’s left ball travelled 21.90 cm while both left markers stayed low in the corner. His jog had the largest acceleration change on right shin tick 31. Danny’s first side step displaced the right ball 14.83 cm. Danny and Tyrone’s pool stance correlated at 0.999959. These are candidates for visual review. The flat-contact proxy cannot identify the animator’s internal plant state.

Correction to the 22:46 entry. The long film queue has 192 planned slots. At 23:04 PT, 52 completed MP4 and metadata pairs existed, covering the first eight actions on all six actors plus four pace takes. The audit film was still in progress. The nine-example clean reel and separate sampled frames are available for review. The 192 measurements do not establish 192 completed films or a full visual review. Continue the same resumable audit capture and review the listed moments at quarter speed and in their venues before reporting fixes. No game animation changed during this audit.

## 23:18 PT · Movie audit checkpoint

82 individual MP4 files exist at this checkpoint. Count complete MP4 and metadata pairs before reporting a completed take. The full 192-take numeric audit and the ranking are separate from the film review. The current walk and jog work in the other worktree is the opt-in high-detail Chad rig, isolated from these stock control captures.

NEXT. Complete the 192 control film pairs and visual review, then repair the ranked faults on the movement branch. Check the original actor hashes against the captured sources before comparing. No general cast motion changes are claimed here.

## Dec 31, 2026 PT · 06:15

The before archive has completed. I matched all 192 history entries to their clip metadata and hash 127dd85c…8fa9 and checked individual MP4 frame counts and frame rates with ffprobe. Total 13,416 paired frames at 15 fps. A lossless timestamp change gives a 3,577.4 s quarter-speed inspection copy at tests/out/motion/audit/quarter-review.mp4. Its in-picture clock still measures the simulated second. Run node tools/motion/check-film.mjs tests/out/motion/clean-studio audit to repeat and also check dimensions. Each of the [four sheets](before/samples/) shows both views of 48 takes at frame floor(0.56 × frame count). I inspected those samples, covering every take. They are a cross-section, not a claim to have watched every frame.

Standing faults to resolve first. (1) The side view lacks forward pressure over the toes. (2) Both knees soften together. (3) Empty hands hover as if carrying a tray, including during stops. (4) Shoulders and chest reverse together on every breath. (5) The glance and the hand lift happen together. In the other sheets, all four block bodies lean back markedly while stepping sideways, the clap hands are too wide and there is daylight under the seated soles. See WORST-30 for the times. The original stride queue was no longer alive. Its interrupted log and Luna's partial skirt log are retained under tests/out/motion/base. The frozen baseline queue has resumed. No source change preceded these samples.

## Dec 31 · 06:21 PT · Standing

Pass one. Replaced the continuous sideways oscillation and empty tray pose with a settled weight shift and a delayed response through the ribs and upper arms. Breathing reaches the abdomen before the clavicles. Idle gestures look first, reach, turn the wrist and settle. No geometry, face or hand rigs changed. [Front and side](review/rest-1.jpg) from five paired takes, filmed at 60 Hz and encoded at quarter speed. Reproduce with `node tools/motion/build.mjs tests/out/motion/rest1-studio` and `node tools/motion/inspect.mjs rest1 danny-tran/idle/0 mateo-reyes/idle/1 kate-morgan/idle/14 chad/idle/7 luna/idle/4`. Use a different tag for subsequent code revisions. Danny's temple adjustment covers his right eye. Kate is looking past her cuff, and Chad holds the free arm away from his ribs.

Pass two. Re-aimed Danny's forearm and Kate's wrist. Lot 57 and the sports bar now seed empty-hand gestures by conversation or party position on the same simulation clock. Each period has different timing for each guest. No per-frame arrays or new geometry in the standing helpers. `node tests/motion-variety.mjs` measured 20 independent standing traces of 60 s, 69 scheduled acts in four groups of five, ankle drift 0.000 mm to printed precision. Repeating slot zero in the same group with --break triggered the neighbor assertion. `node tests/motion-rate.mjs` compared 273,000 joint poses at common presentation times across 30, 60 and 120 Hz, maximum root offset 0.0883 mm and maximum angle difference 0.3178°. Doubling one simulation clock with --break failed at 68.2763 mm and 107.74°. These two checks use the shared block rigs directly. They do not measure walking, the separate cloth and heel pass, or every possible neighboring group. Camera review, the third standing pass and later actions remain in progress.

## Dec 31 · 06:27 PT · Standing, third capture

[Pass two](review/rest-2.jpg) moves the hand off Danny's eye and turns Kate's forearm into her line of sight. [Pass three](review/rest-3.jpg) gives Danny's wrist a little follow-through, closes Chad's empty-arm gap and adds a glance when a guest actually raises a phone. [Third paired-camera take](review/standing.mp4), 15 source frames/s replayed at quarter speed. The saved take uses commit ebd940a38. I inspected the two sampled sheets plus individual frames. This covers standing posture, a shoulder roll and short idle acts. The phone screen, mouth during a yawn and every hand collision in the venue still need an in-game check. No full rating yet.

The frozen legacy queues are paused to avoid starving other captures. Four high-detail Luna seated rows passed before the pause. The stride strip has no final result. Neither is a completed test. The raw logs and first interrupted records are preserved. Foot pressure review on the pre-walk code (tests/motion-feet.mjs) exposed 3.07 cm of toe penetration in Chad's walk and a 31.394 cm peak displacement on the sidestep. The test uses ankle transforms and independently derives the extents of the rendered soles for seven block rigs. It also has a 15 cm kerb and a 7% slope.

## Dec 31 · 06:28 PT · Walking, first contact pass

The old turn code edited the world point under a loaded shoe. The pitch solver also used the ball of a flexible foot as a hinge on a rigid shoe. A corner pulled the shoe sideways while a roll pushed its tip into the ground. Walking repairs preserve world anchors, choose the outside foot on a side step, use both actual shoe edges, sample the venue floor at both ends and delay the elbow and wrist response to an opposing shoulder swing. No geometry, skeleton or thumb speed changed.

`node tests/motion-feet.mjs` ran 147 cases (seven rigs × 30/60/120 Hz × seven drills). Same harness and heights as before. Values in cm, rounded to three places.

| Case | Earlier peak drift | First pass | Earlier penetration | First pass |
| --- | ---: | ---: | ---: | ---: |
| Standing | 0.000 | 0.000 | 0.000 | 0.000 |
| Forward | 0.597 | 0.171 | 3.070 | 0.000 |
| Side step | 31.394 | 0.000 | 3.070 | 0.000 |
| Reverse | 3.861 | 0.035 | 3.070 | 0.000 |
| Quarter turn | 27.485 | 0.171 | 3.070 | 0.000 |
| 7% slope | 0.597 | 0.171 | 2.814 | 0.000 |
| 15 cm kerb | 0.597 | 0.171 | 15.574 | 0.000 |

The test follows the loaded heel or toe during each plant. It checks centerline shoe geometry at pose times. It cannot establish skinned-vertex clearance for all costumes, Luna or continuity between sparse crowd updates. The unmodified onfoot-walkers check passed 12/12. At 60 fps it still sees 2.08 cm of backward ankle motion between poses at 24 m and 22.24 cm at 42 m on High, where the crowd updates at only 5 Hz. The earlier figures were 2.08 and 22.09 cm. That remains visible-risk territory. Joint speed, transition and venue checks remain open.

## Dec 31 · 06:36 PT · Walk camera and stress checks

[First paired-camera film](review/walk-1.mp4) and [sample sheet](review/walk-1.jpg). Jordy forward from rest, Danny to his side, Chad around a corner at 25da41e64. The last two frozen legacy processes were terminated to free capacity for captures. Their partial logs are retained, neither is a pass.

Five things to fix from the first camera and motion traces:

1. Danny's feet meet and cross sideways. A sidestep needs a wider base as the second foot catches up.
2. The elbow follows the leg too closely during a forward reach. The hand should still be moving after the shoulder.
3. Jordy's rear heel lifts while the knee is already pulled sharply forward. Let a shoe roll first, then swing.
4. Turning pulls a straight knee abruptly into flexion on contact. Chad needs a small, early compression on the standing side.
5. An ankle can stay behind as the torso rounds a corner. One release check compared a phase reduced modulo one with exactly the phase that entered it. Rounding could leave the foot planted for the next frame and repeat the mistake.

The new transition probe uses 49 ordered pairs and 500 seeded interruptions, sampling the first frame of the next pose. The first version saw a 101° jump. A partial fix reduced this to 73° but an interrupted seat entry still restarted as if fully seated. A second slow-down drill also exposed a frozen swing clock on a sudden stop. Its extreme 180° leg reversal in an intermediate build failed the joint check. That change must not be used on its own.

Second walk pass. Corrected the phase comparison, guaranteed swing progress while slowing, widened the travel leg during a side step and softened the common reach limit while loading either leg. Interrupted blends resume from the pose and seat fraction already on display. No added mesh or bone.

* `node tests/motion-blend.mjs` passed 549 base switches, maximum first-frame angle 7.44°, root translation 2.2 mm. No clip-layer gestures in this probe yet.
* `node tests/motion-feet.mjs` passed 147 contact traces, worst loaded drift 0.171 cm. Penetration and support gap rounded to 0.000 cm.
* `node tests/motion-joints.mjs` failed the jog. Its other six drills passed. During the forward walk peak local angular speed fell from 1,494 to 701°/s and maximum acceleration from 147,990 to 23,560°/s². The side step fell from 2,062 to 619°/s. The jog still measured 1,360°/s and 47,295°/s² against review limits of 1,100 and 40,000. Next, review the second camera and try the walking styles before the running pass.

## Dec 31 · 06:41 PT · Walking, third camera

[Second side step](review/walk-2.mp4) and [third side step](review/walk-3.mp4). Compare [second](review/walk-2.jpg) and [third](review/walk-3.jpg) sheets for Danny. The second widened the step but his shoulders and hands stayed still. In the third he glances into travel and lets his forearms counterbalance. I also checked frames 11, 18 and 24 of both passes. The first few frames still include an interrupted idle gesture.

The shared animator has relaxed, confident, tired, late, cool, shy, tall loose, short quick and heel postures, plus a phone glance and reduced swing for an occupied right hand. The base gait is selected once by cast identity or seed. Vega and Vinnie have name entries for actors identified by those keys. I have not verified those two identities in a venue. A person passing close to the player in Lot 57 now turns a shoulder and shortens the stride. This does not add general crowd routing or a bag prop.

After the third camera I adjusted the cadence and settling time. `node tests/motion-variety.mjs` now also checks 20 equal-speed walks for a full minute. Two entire traces originally matched. Keeping fractional step time through a straight and adding a small breathing rhythm gave 20 distinct traces, plus 20 distinct standing traces, 69 idle acts and 0.000 mm standing drift. `motion-feet` again passed all 147 cases at 0.171 cm maximum drift. The last six non-running joint drills passed. Jog still fails. The unmodified onfoot-walkers passed 12/12 before that last timing correction. High at 42 m still shows 21.79 cm between far poses at 60 fps. No claim of a pass at that distance. Venue capture started on the corrected walk.

## Dec 31 · 06:46 PT · Walking checkpoint

The venue build from the third walk pass emitted 4,463.56 kB (1,914.44 kB gzip). The original emitted 4,457.12 kB (1,913.42 kB gzip). This is a standalone venue size comparison, not the complete game's load or memory result. The camera job was still starting when this note was written. No complete venue film yet.

The [reader page](README.md) now links to the review sheet and paired captures. The [baseline table](BASELINE.md) distinguishes partial and missing jobs from completed jobs. `tools/motion/compare.mjs` prepares a side-by-side reel from the original audit and a fresh build with matching camera and frame metadata. Only the script syntax has been checked. A complete comparison reel requires the later movement passes.

Next check the planted shoes between skipped crowd poses and the intentional failure controls. Investigate the remaining jog fault during the first three steps. The failing 60 Hz trace is Leila, right shin, tick 38. The acceleration peak is Jas, left shin, tick 35. The inspection limits stay fixed.

## Dec 31 · 06:49 PT · Between crowd poses

The moving group used to carry its planted shoe between full poses. The next animation update pulled it back. Visible walkers in Lot 57 now advance just the six leg joints and root between scheduled poses. Full animation, cloth, gestures, faces and screening distances keep their existing frequencies. The subsequent full update deducts elapsed leg time once. Static cards, seats and hidden walkers skip this work. A weak map ties the active skeleton to the drawn group without serializing it into cloned user data. The base pose uses shared unit axes and helpers.

Results from the working tree, including the first jog trial:

* The unmodified `node tests/onfoot-walkers.mjs` passed 12/12. The 24 m and 42 m body probes all print 0.00 cm peak backward step at 30 and 60 fps, including the 42 m High body on 5 full poses per second. Before this change those figures reached 2.08 and 21.79 cm. This probe excludes Luna and tracks ankle motion, not every sole vertex.
* `motion-feet` passed 175 traces including 28 extra checks of the 30/5 Hz presentation path. Highest supported point drift 0.171 cm. `motion-input` ran the player's actual 60 Hz simulation with a 30/60/120 Hz draw clock. Same path across all six cases. First movement arrived in 16.7 or 33.3 ms. Camera vertical travel was 29.79 mm normally and 0.00 with Reduce Motion. Device and touch-dispatch latency are unmeasured.
* The interrupted pose check still passed. A first jog fix moved the acceleration failure to the stop. Keep the extra leg work provisional until a crowd timing comparison. The shortened venue recording is still loading in the software renderer.

## Dec 31 · 06:50 PT · Jog transition, measured repair

The first accelerating foot was given a new destination whenever changing speed changed the stance ratio. In Leila's trace the trailing leg folded by over 21° in one 60 Hz frame. Letting the first three steps launch earlier and carrying each free shoe's flight duration across the speed change removed that spike. An initial implementation snapped back to walking timing when braking. Leila's right shin changed velocity at 47,967°/s² on tick 195. Holding the flight time even on the first gentle walking step fixed her stop but pushed Jas's launch above the limit. Letting the estimate follow ordinary walking starts and preserving it on deceleration resolved both cases.

`node tests/motion-joints.mjs` passed all seven local-joint drills with unchanged limits, seven actors at 60 Hz ([full output](review/joints.txt)). In the jog, peak speed is now 1,021°/s and peak acceleration is 36,598°/s², down from 1,270 and 47,324 after the walk pass. Knee range 3.4–99.9°, elbow 9.9–99.1°. This drill accelerates to 2.7 m/s, cruises and brakes. It does not certify faster speeds or a venue. The three attempts are solver iterations. They do not count as three filmed passes. Next, retest the sole and crowd checks on the combined correction, check the injected faults, film the jog and inspect the venue output.

## Dec 31 · 06:56 PT · Player-camera walk

[Three-second diagnostic](review/patio-walk.mp4) and [capture metadata](review/patio-walk.json). Real V&V venue build from the third walking pass. A simulated thumb holds forward, then releases. The game camera is third person on the patio, Saturday at 21:00. Low quality at 640×360, 12 source frames/s, 36 frames, silent. The short recording used software GL via Mesa. Inspecting its frame sheet and individual frames 0, 6 and 17 showed that the character stays in view through the forward travel. The original venue camera cuts off the shoes and the renderer produces very dark, spotted skin and clothes. It cannot verify feet, an iPhone, or the later work. The image and materials have not been corrected in post. This is a walking diagnostic only. A still one-minute patio observation remains outstanding.

The stronger 3 m/s thumb drill exposed a phase wrapping problem that was absent in the gentler 2.7 m/s check. For the tall actors, 106 of 120 cruising samples had neither foot on the floor. In the display-rate probe, Leila's 120 Hz drive had a 69.29° thigh difference and Chad's a 96.05° difference at shared draw times. A 120 Hz draw was interpreting a repeated simulation tick as a stop, then reading the next movement twice as fast. The next checks will cover actual 3 m/s travel and presentation at 30, 60 and 120 Hz.

## Dec 31 · 07:01 PT · Full stick

The tall runners sometimes arrived just before the phase wrap, then immediately lifted the same foot twice. The planted shoe now holds through the wrap. A shorter touchdown correction absorbs part of the last step. The heel lifts ahead of the toe. A residual acceleration peak of 40,729°/s² in Jas's shin required a gentler first half of the swing. The animator consumes each player simulation tick once, with a missed intermediate position at 30 Hz and a repeated position at 120 Hz. This applies to ordinary land travel.

* [Outdoor full-stick drill](review/stick.txt) passes on all seven test rigs at 3 m/s, including Jas. The airborne fraction fell from 106/120 to 43/120 on Chad. Across the cast it is 41–45/120. Maximum measured knee speed 969°/s, maximum change 39,569°/s². The tolerances stayed at 1,100 and 40,000.
* Just before the last toe correction the running display-rate comparisons agreed at the shared timestamps at 30/60/120 Hz, within 0.0001° and 0.0001 mm. The combined feet pass showed 0.171 cm peak contact drift across 175 traces. Deliberately broken shoe, knee, neck, delayed input and inverted running knee each failed the intended test. Repeat on the arm trial.
* [First running pass](review/jog-1.jpg) from that same build. A runner should load, push away, let the arm swing past the hip, then catch the body with a soft knee. On this tape the rear arm falls too straight, Chad spreads his fingers throughout the swing, both shoulders sit level, Leila's elbows move like a gate and the chest angles scarcely change after takeoff. Review the next arm and upper-back pass in profile. The short tape does not cover exertion recovery or police activity.

## Dec 31 · 07:04 PT · Second running pass

Separate arm reach, stance and chest effort by travel speed. The first three strides push harder. On deceleration a counter-lean appears before the stop. The elbows now follow the shoulder and lead the wrist. A sustained run builds a short recovery breath. The on-foot Cop takes a compact line, and a guest leaving their group has a looser upper body. These are animation hints. They do not alter position, gameplay speed or timing.

[CPU results](review/jog-2.txt) from the upper-body trial before adding the final finger curl and role flags. Joints, feet, variety, input, rate, run and blend all passed. The 3 m/s player's mean cruising elbow bend went from 69–72° to 87–90° across the seven tested actors. The side camera confirms the more active drive but Chad's arms still [come too close together in profile](review/arms-2.jpg). Rear wrist too far forward, forearm angle too flat at mid-swing, fingers still wide, wrists arrive together and the torso stays upright for too much of the running cycle. The next pass needs a stronger backward pull, a measured landing for the hands on the hips and a look at the stop.

## Dec 31 · 07:08 PT · Third running pass

[Pass two](review/jog-2.jpg), [pass three](review/jog-3.jpg) and [quarter-speed video](review/jog-3.mp4). Compare the elbow on the backswing in profile. Chad's near hand now travels by his belt and the opposite forearm comes up. The hands cross in projection as the runner swaps sides, which is expected. Leila lets the shoulders drop as she comes to rest. Her hair hides part of the rear arm in profile. This 3-second run does not build enough effort for the hands-on-hips rest. Use the studio's new **recover** clip for an 8-second effort.

The first recovery trial put the wrist anchor out of reach on six shorter figures. The upper arm plus forearm of Jordy measures 49 cm. His wrist would have needed 58 cm of reach. Use the waist as the wrist anchor for those figures and allow the palm to fall towards the belt. Chad's long arms reach a lower anchor. Use the existing glass solver for both wrists.

[New measured pacing check](review/drive.txt). At 2.3, 3 and 4.3 m/s Chad's shoulder sweeps 68°, 84° and 107°. His elbows average 69°, 89° and 93°. All seven figures reach their own anchor within 2 cm and return to the resting breath. This is joint-space evidence. It does not prove surface contact in clothes. The sprint is a direct rig input above the current player speed. The normal outdoor control still tops out at 3 m/s. Real-venue running, all-outfit intersections and the crowd timing margin still need checks.

The negative control moved one wrist by 4.5 cm and correctly failed every actor.

## Dec 31 · 07:12 PT · Speech timing

The third running pass was retested with joints, drive, run, rate, input and blend. All passed. The next camera is a new close-up in the studio called **speak**. It plays the same line as **talk**. [Original frames](review/speech-before.jpg) show Jordy and Luna. On a question people glance away, come back, accent one word, round different vowels differently and breathe in the punctuation. In the original tape the mouth opens on a timer, the pause after “Hey” disappears, the eyes never leave dead centre, the wrist pulse ignores the accents and the head gives no sign of the question. The original three-second “Hi” and “Ready, steady, here we go!” traces were identical at four rates.

[First timing check](review/speech-timing.txt) uses the production cue cursor. Punctuation, line end, the six shapes in the test phrase, the listening nod, interruption and common frame times at 30/60/120 Hz pass. Replacing the supplied words with the same line each time correctly fails on timing. The duration, punctuation and spelling guide this approximation. An optional normalized loudness input can gate the mouth. I have not found a venue speech recording using it. A CPU cue does not prove that a face drawn at phone size reads clearly. Inspect the sheet and shader output separately.

## Dec 31 · 07:16 PT · First rendered dialogue pass

[Front and side](review/speech-1.jpg). Jordy looks away and comes back. His mouth closes in the pause. Luna's lips look the same every time her mouth opens. The portraits also show five issues. Luna's special paint sheet has its vertical origin at the other end, the shortest vowels over-compress Jordy's bottom lip, the brow stays level until the chin rises, the eyes move with the whole head, and the wrists stop almost as soon as the hands arrive. The next pass fixes the mouth coordinate and taper and moves the eye and brow patches on the flat faces. A separate listening preview checks the head and upper body in the absence of mouth movement. The shader check now records failures printed only to the browser console.

## Dec 31 · 07:23 PT · Second camera and third dialogue changes

In the corrected close-ups, Luna's smaller openings now differ by a few pixels from her wide vowel. Jordy faces the listener on the last word. Both still settle the hand and elbow together. A loud syllable moves them as much as a quiet one, listeners mostly nod on the same delay, the same glance falls exactly halfway through every line and all the long fingers open at once. The next trial varies the glance and emphasis by person, trails the wrist behind the elbow and lets the sculpted fingers open in sequence. A brief expression now changes shoulder height, rib angle and head bearing on the shared rig. Public dialogue and staff lines are unchanged.

The full source type check for the first speech composition was interrupted at 8:03 elapsed, exit 130, with no diagnostics produced yet. Its empty output and timing remain in the local tests directory. This is not a passing build. Check the currently changed files separately, then repeat full checks against the final revision. The later speech captures are still running in sequence.

## Dec 31 · 07:27 PT · Third dialogue camera

[Second pass](review/speech-2.jpg) and [slow clip](review/speech-2.mp4), [third pass](review/speech-3.jpg) and [slow clip](review/speech-3.mp4). Luna's arm comes out to the front and settles without a straight drop. In profile her face paint is nearly hidden. The front close-up carries more of the expression. The listening clip starts with Danny finishing a hand motion. His next nod is small and his cheek turns while the arms settle. He can still read as distracted. [Speech cursor](review/speech-timing-3.txt) reaches six shapes at each of three frame rates. This does not prove six clearly legible mouth shapes at normal venue distance. I checked the sheets and sample frames, not every frame in the library. Audio-level input has not been exercised against a recorded venue line.

Next is gesture review. A first timing check found only five distinguishable right-arm/wrist traces for eight waves, despite finger and left-arm differences. The follow-up varies the height of the right elbow and how the wrist rolls through each stroke.

## Dec 31 · 07:28 PT · Greeting and contact trial

Eight waves and fifteen other hand/arm actions are selectable in the studio. The actor API exposes `gesture(name, delay)`. I left the existing player controls alone. In the lot, a free listener answers the first standing speaker, and the attendant acknowledges nearby arrivals. A reply is delayed by 0.32 to 0.695 s. No actor's path changes. A walk or seat transfer releases the overlay. A second actor joins the studio for a handshake, fist bump, high five or hug. Their palms share a contact plane. These pair solves are studio only. A camera pose by itself does not equip a phone.

[Second rig check](review/wave-first.txt) separates all eight arm/wrist traces on seven actors. Paired contact error stays under 0.8 cm in the measured hold. The glass and door are moving markers in a fixture. The seat measurement uses a thigh radius. None of these certifies contact between clothed meshes in the game.

Part 4 is being developed independently. A later integration must preserve its conditional realChad stride and his individual sole dimensions, then repeat the shared Animator tests on that model. This branch has the existing figure.

The changed-file compiler found an impossible comparison on the ordinary cast's ID. Luna was reaching the same function through a double cast. The rig builder now accepts its actual Luna input and the cast is gone. Recheck against this signature after the camera run. The comparison reel generator also uses the full action key for each clip. New actions change only the dropdown indices in the captured metadata.

## Dec 31 · 07:33 PT · Gesture camera one

[Front and side](review/wave-1.jpg), [quarter speed](review/wave-1.mp4). Tyrone's regular wave points out like a push, with the hand below his eyes. His left shoulder stays put. Chad's high wave reaches above his head but turns edge-on to his friend. Danny's other hand is finishing a fidget as he greets Leila. Their heads come too close together and the camera cannot see between their torsos.

A right-handed greeting should turn the palm, free the shoulder, reach eye level, move the wrist after the elbow arrives and let the other arm counterbalance. The next pass shares hand rotation with the forearm, raises the elbow and gives the gesture priority over a fidget. I kept the 58 cm paired fixture and added a 74 cm one for everything except the hug. Folded arms, looking at a watch, the sleeve, a facepalm, pockets and the two camera actions now guide hands towards body-relative points. The next check measures where each one ends up.

The [negative trial](review/wave-negative.txt) removed the greeting delay, then moved a paired hand by 6 cm during contact. The wave and all four paired actions correctly failed. No errors were injected into the independent chair, glass and door trials.

## Dec 31 · 07:36 PT · Gesture camera two

[Frame sheet](review/wave-2.jpg), [quarter speed](review/wave-2.mp4). Tyrone's hand reaches eye level. A block wrist still reads as a very small movement, his whole arm turns too much, and both hand sweeps appear equally strong. Danny's solitary fidget is already under way at frame zero, and his hand stays pinned to one spot on his forehead. The next revision gives the first sweep more weight, turns the upper arm about its own axis, quiets the elbow, delays fidgets after spawning and has Danny lower his face and hand on an exhale.

The wider handshake initially missed by 2.077 cm. Raise the meeting point by 4.3 cm with increasing reach and let the solver make one additional correction. The larger two-distance check now measures 0.796 cm. The real release after a brief shove on the stick is being tested separately at three rates.

[First full interruption trial](review/hand-2.txt) found a 1,208°/s upper-arm change after a nudge at 30 Hz. The arm did release. The 0.24 s envelope is too abrupt. Next trial extends it to 0.29 s, holding the same 1,100°/s ceiling. The controller, movement speed and first-step timing are unchanged. [The intentional one-frame palm displacement](review/hand-negative.txt) was caught on all seven body-relative poses.

## Dec 31 · 07:38 PT · Third greeting camera

[Sheet](review/wave-3.jpg), [quarter speed](review/wave-3.mp4). At frame 54 Chad's fingers show across his raised hand. In the first film the palm was almost invisible. Compare frames 13 and 17 for Tyrone's short sweep. Frame 94 in the side view shows the new gap between Danny and Leila, with both hands together inside it. The other view still hides most of Danny. I subsequently changed the studio's dual camera for two-person greetings so both positions are offset. Explicit front, side, back and top views remain axial. The available poses still need close inspection in each actual location. The interactions at this point are a sample, with no proof yet that every hand is clear in every outfit.

The [third trial](review/hand-3.txt) passed. Facepalm recovery is fastest at 1,087°/s for one frame at 120 Hz, near the review ceiling. Release takes 0.267–0.300 s. These results are for a .088 s directional nudge during each of 23 overlays at three simulation rates. The next camera is the bench and high stool.

## Dec 31 · 07:43 PT · Seating and holding

The original [bench](review/mateo-reyes-sit-a.jpg), [standing up](review/mateo-reyes-rise-a.jpg), [stool](review/luna-stool-a.jpg) and [sip](review/chad-drink-a.jpg) show abrupt changes in both feet, a missing glance at the seat, shoulders stationary until landing, a wrist raised to the cheek and a heel disappearing into the bench. I also found two studio problems. The crowd preview didn't pass the actual seat kind on to the character. Its foot plate was at 23 cm, compared with 46.5 cm in the game. The preview played a sip clip without the glass-holding layer. The revised viewer now passes the seat kind, builds the support at the in-game height and draws a plain blue measuring glass with the existing grip.

[First camera](review/seat-1.jpg), [video](review/seat-1.mp4). There is a glance before the sitting motion and a small swallow after the glass tilts. The reported [chair contact](review/seat-1.txt) is within 0.94 cm. Yet Jordy's legs pass through the seat on the way down. He lands too far back, both ankles move together, the left hand rests without taking any load and Luna appears suspended beside the footrest midway up. A rapid return from the seat can change head orientation by 12.82° in one frame. The next pass changes the approach and weight transfer, clears the bench edge, moves Luna over the footrest earlier and eases the look off her shoulder. The camera and figure still share the same path. Total mounting time is unchanged.

## Dec 31 · 07:48 PT · The seat edge

[Second bench and stool camera](review/seat-2.jpg), [video](review/seat-2.mp4). The shins clear the cushion on descent and the supporting shoe reaches the tread. During the rise Jordy's hips went forward immediately, then reversed through the bench. The departure curve was expressed in distance from the cushion, while the motion layer expects distance left to travel. I corrected that sign before the next run. The second camera also shows flat fingers, feet rising together during the transfer, one heel beside the stool, and a quick stiffening at the end of the rise. The first-frame test now peaks at 7.44° across 549 base transitions. A new 60 Hz bench probe checks both shin centre lines, ankle depth, cushion and tread contacts. The upcoming measurement includes the return path.

## Dec 31 · 07:50 PT · Contact checked on the actual hands

The [close pair](review/handshake-before.png) revealed two faults in the earlier work. The gaze was being calculated from the base of the skull, so at arm's length both people were looking up. Block palms are much bigger than the small spherical contact markers. The initial [mesh check](review/contact-mesh-a.log) found up to 21.23 cm of overlap in projection on the line joining the pair. The smaller clearance to the other person's clothed body was 5.34 cm.

[Revised pair](review/handshake-after.png). The block cast, ordinary guests and Luna now sight from their actual eyes, reusing each rig's camera anchor. The studio fits the two wrist chains independently so the nearest parts of the hand surfaces meet at the same point, and verifiably stay out of the opposite torso. This expensive iterative solve runs in the review studio only. Gameplay still uses noncontact greetings. The [second test](review/contact-mesh-b.log) showed that comparing only mesh corners can miss a contact in the centre of a face. The [third test](review/contact-mesh-c.log) measures vertices against the other person's actual triangles, and separately checks overlap along the line between the people. Across seven handshake pairs and eight fixed samples each, at 74 cm separation, torso clearance is at least 16.98 cm and contact is within 0.85 cm. The largest overlap in projection is 0.06 cm. Danny and Leila have at least 17.89 cm of clearance from the other torso and come within 0.20 cm of one another at the fingertips. This test does not cover every pair, approach, retreat or two-person movement.

New [seat test](review/seat-3.txt) results cover seven ordinary rigs for both the flat bench and high stool. The nearest shin centre is 6.8 cm ahead of the checked bench edge. The seat anchor is within 0.94 cm of its surface. The tread result checks the ankle minus sole height at rest, not the skirt or heels during the transfer.

## Dec 31 · 07:52 PT · Third seat take and counter motions

[Front and side](review/seat-3.jpg), [quarter speed](review/seat-3.mp4). At frames 82, 86, 90 and 94 the chest goes over the knees and the feet step away from the bench. The reversed exit is gone. The [negative](review/seat-negative.log) drops each actor through the seat by 10 cm. It fails on all 14 actor and seat combinations as intended. The stool still needs closer inspection at the frame Luna transfers her weight.

The lot now plays a short payment gesture at order confirmation and a distinct collecting gesture when a served item is in reach, in front of a still player. On collection the right wrist follows the item up from the counter. These have no payment logic and never delay the order, the pickup or movement. A far pickup, a seated guest or Reduce Motion keeps the existing action. The studio also exposes wall, car and rail leans and a door gesture. The leans and handle gesture are available poses only. World anchor integration, verification of the pickup at an actual counter, and review of curb and lounge-chair transfers remain open. The driving hands already follow the wheel and the existing entry and exit hand paths. The steering callback doesn't pass brake pressure or collisions. Those integrations would change shared vehicle code and remain untouched. No changes to entry duration, skip, camera, physics or input.

## Dec 31 · 07:53 PT · Lower handshake and actual shoe contact

The earlier front and side looked almost like a fist bump. For the [final handshake](review/handshake-final.png), I lowered the shared contact 6.4 cm and turned the meeting plane by 1.04 radians. The thumbs are now up and the hands pass alongside each other. [Seven pairs at eight fixed instants](review/contact-mesh-d.log) reach the opposing palm within 0.26 cm. Projected overlap is at most 0.05 cm. Every hand has at least 11.23 cm clearance from the other body. The lowest weighted shoe vertex for each of the four feet stays within 0.05 cm of the floor in these samples.

## Dec 31 · 07:56 PT · Cover, glance, make room

The first [counter probe](review/props-a.log) found the arm hardly returned on the broadest silhouette. A longer withdrawal helped. The [second probe](review/props-b.log) found that the glass rose barely a millimetre on Jordy's shorter arm. Raising the wrist fixed that. [All six overlays](review/props-c.log) now have distinct arm tracks on all seven rigs and the three reaching actions return by more than 8 cm. The [negative](review/props-neg-c.log) drops the collecting gesture. The latest 30, 60 and 120 Hz interruption run includes all four reaction gestures too.

In the lot, guests notice someone approaching from the front at different times. They make room on their existing paths. Rain makes them hunch and cover their heads, and speeds up walkers until they reach shelter. The existing shelter map, player interaction, occupied hands, conversation, fan and party states and Reduce Motion still have priority. [Weather check](review/react-a.log), [control with weather off](review/react-neg.log). At equal speed the right shoe follows the dry track exactly and the lifted arm has settled again at the end of the run.

The venue now accepts a local position for a passing car, near miss, siren or helicopter through Crowd.witness and the motionEvent review hook. Responses include looking at the source, filming, covering an ear, recoiling over the back foot and putting up an open hand. This doesn't manufacture a sound, move a person past a collider, equip a phone or add these events to the driving game. The road engine does not yet send the cues. The roof character is unchanged.

## Dec 31 · 07:59 PT · Room tempo and staff

The [first reaction sample](review/react-1.jpg) and [clip](review/react-1.mp4) show the shielding hand at the brow rather than above Danny's head, both of Kate's wrists looking like fists, an almost stationary torso on the later recoil, a sharp ear-cover in side view and no visible prop in a film gesture. I moved the shielding hand higher and turned the recoiling wrists toward the viewer.

Eight dance styles, with the five additions ranging from a head nod to a small shuffle. They read the venue's existing audio clock, independently of volume. A suspended or absent audio clock keeps an internal beat. When the music restarts the dancer closes on the beat gradually. No audio content changed. I kept the original venue action labels and assigned a wider range of movement to guests on timed dance slots. The other three dance commands stay available to the player. The host opens a hand toward the room and the staff can pour or serve on the existing order clock. There is a mixer motion in the studio. I did not find an active DJ slot to bind it to.

[First dance check](review/dance-a.log). All supporting shoes stayed down, but the head and chest signatures of two new steps were the same. I gave the heel pulse a distinct vertical accent and reduced its chest rotation before the next run. The two-minute comparison is recording from the studio. Some newer corrections only affect movements outside its eight shots.

## Dec 31 · 08:00 PT · Recognizable regulars

The guest key carries first name, generated appearance, venue and outfit. Using the entire key previously changed a regular's timing when their outfit changed. Movement and expression timing now follow the name. Within eight families of walk, each named guest receives individual timing, head angle, hip roll and arm motion once at creation. Kate has a steadier stance than the earlier shared confident profile. Distinct profiles are available for Vega and Vinnie, but neither is currently a named person in the two guest lists. I did not invent bodies or replace anyone in the crowd. The new style check compares each name across two venues and different outfits. It will run in sequence with the dance repeat, negative controls and TypeScript check. The paired comparison was started before the regular timing edits, which affect the turn sample's Kate timing in the latest build.

## Dec 31 · 08:02 PT · Cost preflight and reproducibility

The first Node preflight lacked intermediate leg updates for moving actors and its single-order heap delta looked implausibly negative. I added the missing work and a reverse-order memory sample. This changes the load in the test, with no change to the limits. The script compares 48 animated rigs, including the gesture and speech state, with the archived original. It cannot replace a venue profile, memory measurement on an actual phone or a draw-call trace. The serial runner preserves each case independently, including failed negative controls. The patio tool now records the real first-person position after the view change, skips the redundant per-vertex diagnostic export while recording and checks the camera position on every captured frame.

## Dec 31 · 08:05 PT · Phone viewer

The viewer's compact controls now use equal-width columns with safe-area padding. Landscape keeps the canvas alongside the buttons as the list scrolls. The standalone Vite export carries the Three.js license. The new phone-sized check taps Pause, Step and overlays, verifies a 30 Hz step and records portrait and landscape controls on the actual single-file page. This camera is queued, not a result yet. [Test ledger](TESTS.md) records checkpoint coverage separately from the original checks.

## Dec 31 · 08:07 PT · Comparison in progress

All eight comparison takes have been captured. I checked the sample from each, then reviewed a [split frame](review/chad-jog-compare.jpg) in the encoded layout. The two camera pairs are readable. I updated the [review](REVIEW.md) with provisional scores, five remaining weak movements and unmeasured categories. The later name seed now stays inside the existing speech generator's precision range. The walk resolver tolerates a missing or non-string guest key. The still-to-do items include checking the final duration, retesting the adjusted dance and regulars, checking types, the full build, original checks and a full still patio minute.

## Dec 31 · 08:09 PT · Matched two-minute comparison

[Before and after film](review/OC-Ultra-motion-comparison.mp4), [capture hashes and chapters](review/OC-Ultra-motion-comparison.json). I checked one sample per new take, the encoded jog split and the finished stream. FFprobe reports 120.000 s, 2,880 frames, 24 fps, H.264, 928 × 416. The eight 15-second chapters show Jordy walking, Chad running, Danny stopping, Kate turning, Tyrone waving, Luna speaking, Jordy sitting and Kate dancing. The archive and new build are matched by actor, action, duration, image dimensions and cadence. Both sides of each chapter play 3.75 seconds of the same movement at quarter speed. The capture predates the last regular timing changes. It uses Part 3's body and motion. It does not demonstrate the new Part 4 body.

Integration note. The separate Real Chad branch adds a guarded driverStride recovery, timing, shoe clearance and toe-pitch path and true sole dimensions. Preserve the guard when reconciling the animators. Recheck the unselected cast and both Chad looks separately. No branch integration has been performed here.

## Dec 31 · 08:10 PT · Retest after the camera adjustments

[Dance, style and weather results](review/cast-b.log). All eight head and torso traces differ at both venue tempi. The support ankle stays at sole height. The name check passes 225 distinct regulars through two venues and outfit changes as well as ten fixed profiles. [Fault injection](review/cast-neg-b.log) raises the supporting shoe by 4 cm, then changes a regular's identity. Both checks detect the defects. The higher hand on the rain pass made the first actor's arm rotate at 1,090°/s, over the test's 18 radians/s limit. I removed the unnecessary point solve over the head and let the elbow hinge guide a slower rise and return. The next suite will include this revision.

## Dec 31 · 08:15 PT · Source checks

The scoped TypeScript pass checked all changed on-foot files without a diagnostic. It found 12 errors in the separate viewer. I changed the two newer JavaScript methods to ES2020 equivalents and read skin channels through getX/Y/Z/W, which are available on both ordinary and interleaved attributes. The recheck is queued. The separate project build still has to run. The first combined CPU runner stopped at the initial Git subprocess with EPERM, before any test ran. The rerun has subprocess access and the runner can now also receive the current revision through MOTION_REVISION. No failing case has been counted as passing.

## Dec 31 · 08:20 PT · Offline controls and crowd

I opened the single-file studio with network requests monitored and checked the [portrait](review/phone-portrait.png) and [landscape](review/phone-landscape.png) pages. No controls overflow horizontally at 375 × 667 or 667 × 375. There are 233 people and 77 movements. The page scrolls slightly vertically. With the view paused at quarter speed, one Step advanced 1/30 second. I also checked the side view with the skeleton and feet overlays. I see speckling on the original black suit under software rendering. The test ran in mobile Chromium. I have not tested Safari or physical hardware. This exported file's SHA-256 is `76d5996657426514e1ce7d07eb8aff704fa7bd4966e75fd999e25f433e098bbd`. It predates the later ES2020 helper edits.

The original [sportsbar crowd](review/sportsbar-after.log) checks passed. The corrected reaction test's peak arm speed is 462°/s across the seven people. The 48-actor CPU fixture failed with a +1.062 ms median difference, above the +0.5 ms budget. The original CPU median was 2.092 ms and the new one was 3.155 ms. The next pass needs to avoid repeated rotation work without skipping the in-between planted leg updates.

## Dec 31 · 08:22 PT · Leg solver work

The [full preflight](review/suite-d7.txt) passed 17 checks, with only cost left red. The same code under the memory fault had a +0.136 ms CPU difference. The change in timings is a reason to report individual runs. I kept the failed result and the same limit. The support solver now reuses each hip's transformation across sole roll, height limit and knee projection. It calculates the shin from two vectors in the same plane. It bypasses redundant rotation writes on unchanged channels and avoids wrapping an already small angle. It still replants the feet between sparse crowd updates. These changes need a repeat of the tests.

## Dec 31 · 08:25 PT · Source check and clap reference

The second [scoped TypeScript pass](review/checked-types.txt) completed all 31 sources without a diagnostic, including the revised contact helper and viewer. The solver recheck precedes the production build and the night-patio minute. I added a repeated cost command to keep the results of every independent CPU run.

Revisiting the fourth item from the original audit, [six successive samples](review/clap-before.jpg) show Tyrone's old clap from 0.60 to 0.93 s. His hands stay on opposite sides of his face, hardly move closer on the downbeat, barely change height, show no recoil at the wrist and are not supported by a corresponding shift of the shoulders and chest. The old wrist gap was at least 55.37 cm. A new test needs to measure the inner faces of the palms and the speed of the arm joints. Sculpted hands need surface verification separately. No revised clap is in this checkpoint.

## Dec 31 · 08:27 PT · Solver gate

[All five checks passed](review/solver-979.txt) on the optimized solver. The CPU preflight changed from +1.062 ms to −0.540 ms, with the 0.5 ms budget unchanged. The corrected fixture now needs independent repeats to see how stable that is. Planted drift remains 0.171 cm maximum. Joint limits, dance and the time-step checks are green. The production build is now running. The recorder reads the actual view and will collect the last frame's project counters after all frames are saved. It has a separate full-duration and stillness check.

## Dec 31 · 08:30 PT · Measuring the original venue

The project exposes its animation timer in Lot 57 through `crowdParts.anim`. I added a before/after recorder for that timer, separate from the rig fixture. It checks both pages at the first group in the same view, records the number of posed and drawn people as well as timing, and keeps each picture for comparison. The recorder has not run yet. I also changed the archive preparation to feed Git's tar directly to the extractor, so later tests need space only for the frozen tree and their own results.

## Dec 31 · 08:34 PT · Handoff boundaries

[Integration notes](INTEGRATION.md) separate player-visible actions, review-only poses and event hooks that still need a caller. The Real Chad branch has additional conditional handling for the last step at a hard stop, shorter landing and upward recovery. I recorded those alongside its earlier body, reach and toe guards. The Part 3 build is in progress, with the new venue measurements and fault checks queued serially. No integration has been attempted.

## Dec 31 · 08:52 PT · Production output

[`npm run build`](review/production-979.txt) finished. The project TypeScript check succeeded. Vite transformed 993 modules, with a warning about chunks over 4,000 kB. The resulting page grew by 34,597 bytes against the archived original. [Exact sizes and hashes](TESTS.md). The standalone venue page is now compiling for the fixed camera. The role of the separate driver branch remains unchanged.

## Dec 31 · 09:05 PT · Patio startup and hand contact

The game build reported exit 0. The [standalone venue](review/patio-build.txt) built in 3m 6s. I checked [the first frame](review/patio-start.jpg). Both sides of the aisle are occupied. The guest nearest the camera faces away. Distant figures are dark and the wall edges show visible aliasing on Low. First person, Saturday 21:00, camera height 1.78625 m. The full 600-frame recording is in progress. No completed minute or timing verdict yet.

The [pre-change hand probe](review/clap-markers-before.txt), using the same compiled rig as the solver check, saw zero moments when the block palms came within 2 cm on every tested actor. The normal column is the initial sentinel when there are no touches. A local experiment with an elbow-guided approach in chest space brought Tyrone's inner palm markers together four times at 60 Hz. That experiment has not yet been applied to the game, drawn or tested against the other bodies.

## Dec 31 · 09:05 PT · Paused at owner request

The last checked count was 28 of 600 frames. The current finite patio capture can finish and encode by itself in `tests/out/motion/patio60`. Its source frames, log and take metadata remain there. Both later queues were cancelled. No complete minute has been reviewed. On resumption, first check for `film.mp4` and run `node tools/motion/venue-proof.mjs patio60` only if finished. Then repeat the CPU and fault checks, the Lot 57 scene comparison and outstanding original tests. The clap experiment and proposed test stay local under `tests/out/motion` as `clap-plan-a.py` and `clap-pending-test.mjs`. No clap change is in the game. The last production build passed, and the 31-file check was clear. No merge, actual iPhone verification or claim of final scores.

## Jan 1, 2027 · 15:39 PT · Arcade stride and stop

The new direction calls for a relaxed, readable block walk and quick springy run. The curves are original. The hand drives against the opposite shoe, follows through a stop and keeps its reach while a sprinting heel is airborne. I kept the existing contact solver, speeds and per-person variation. The elbow used to change up to 35.28° in one 60 Hz frame on a sudden stop from 4.3 m/s. In the new seven-person [stride drill](review/stride-27.txt) neither elbow changes more than 10.11°. The standard Player still tops out at 3 m/s outdoors.

I also found a 1.903 mm discrepancy at 30 Hz on a corner, stop and restart. We carried the first position of a double update but used the second position's movement state for both. The first step now keeps its own state. At shared sample times the mixed and straight runs match 60 Hz to three decimal places in degrees and mm at both 30 and 120 Hz. Standing stays within the original tolerance. An initial typo in the expanded rate test failed parsing. I fixed it before rerunning the test. The gait, joints, feet, input, blend, run and drive tests passed. These are simulations and do not measure phone performance.

The old camera take stopped after 341 of 600 requested frames. I started a fresh fixed-camera minute under patio27 with the updated gait. Next, finish the interrupted clap work and inspect the new movement films, then complete build, performance and remaining checks.

## Jan 1 · 15:41 PT · Applause

The earlier block palm probe found no actual touches. The first shared wrist plane produced four touches per 1.5 s measurement interval, but Chad's hand left at 5.65 m/s on a release. I moved the blend reference to the untouched wrist so it travels only once during entry and exit. The final [measurements and negative checks](review/palm-27.txt) cover seven block skeletons at 30, 60 and 120 Hz. All seven showed four contacts in the test interval, with 0.208 to 0.296 m between palms when spread. Peak speed was 4.31 m/s. Moving the left wrist by 4 cm broke every hand pair as intended. The gesture uses the modeled grip plane where available. The block probe alone cannot prove visible skin contact on the sculpted hands.

Dance passed at both tempos. The sprint elbow and doubled-clock fault injections were caught. The patio build predates the clapping change. Its camera checks will therefore cover the earlier gait take. Next, inspect both hands on the current filmed bodies and finish the checks on this revision.

## Jan 1 · 15:49 PT · Studio export

The single-page viewer built from the clapping revision under tests/out/motion/studio27. Size 2,034,577 bytes. SHA-256 `fd947ba136967b9bf7ef2966f7221dff591f83ede003c253dbafbe01171fbada`. The additional on-foot type check passed all 31 files at 6ab56dc9c. The production build has started, and the camera take has not yet written its first frame. The pending tests extend the hand-plane probe to the actual finger rig and the turn fixture to repeated paused draws. Neither extension has a result at this checkpoint.

## Jan 1 · 15:59 PT · Two faults found in the new stop

I reviewed successive paired-camera frames on the revised gait. Jordy's arm reaches farther in profile, and regular Chad completes his last arm stroke during the stop. The stock fingers look wide open in profile. The separate Part 4 actor has its own fingers and release. The [Danny take](review/stop-early-fidget.jpg) revealed an unrelated hand lift right after his last step. The idle scheduler was already partway through an act when Danny stopped. Both arms now settle before a new scheduled act can start. In the seven-actor release test his wrist went from 5 cm above the shoulder to hanging below it.

I added twelve zero-time redraws in the middle of both the corner and the resumed run. The alternate rates now match the uninterrupted 60 Hz reference on this controller path to 0.001° and 0.001 mm. Before the change, repeated solves of one contact moved the hip 22.944 mm and turned a shin 16.090°. The player now reuses its pose on the paused tick. [Distinct before and after measurements](review/stop-pause-28.txt) include the hand checks repeated with the seven actual finger rigs at 30, 60 and 120 Hz. Each recorded four grip-plane contacts in the 1.5 second test interval. The grip-plane measure does not cover every piece of jewelry or a fully skinned palm.

The patio scene's first cold start timed out after 600 s before the first frame. I kept its exact page in tests/out/motion/venue27-source and extended only the warm-up wait for a capture retry. The recording length and proof requirements stay the same. The comparison and short reel are still being checked. The standing, gait, clap and pause probes passed. The compiler and viewer builds remain in progress.

## Jan 1 · 16:09 PT · Review capture

Version db219b0c7 built to tests/out/motion/stride28-studio/index.html. Size 2,034,696 bytes. SHA-256 `ce68d86e53e0e9c530a7ef0ec84e044e6a60346c24ef6c0aa239ce14667933be`. I watched consecutive sampled frames for Jordy, regular Chad and Danny. Danny now finishes the step with his hands at his sides. All three updated fault checks were caught. The first cut under compare27 runs 120 seconds at 24 fps, with 2,880 frames. It uses the earlier 6ab56dc9c take of the stop. I also checked the eight chapter samples in the finished file and the camera sequences for Kate, Tyrone and Luna. None of those samples is a full frame-by-frame review of the entire catalog. Next, replace the first four chapters with the new gait takes, watch the last clap and check touch playback on the updated viewer. Production and patio remain unverified at this checkpoint.

## Jan 1 · 16:13 PT · Real-speed proof

The 30 fps reel runs 16 seconds over 480 frames. Checked all four movement samples at one-second intervals and successive frames during each action. I also inspected Tyrone's new clap at frames 26 through 37. The inner edges of the hands now come together at chest height before separating again. Those takes use the db219b0c7 viewer and the ordinary character bodies. The separate Part 4 actor is excluded. A 30 fps capture does not establish that a phone sustains that rate.

## Jan 1 · 16:17 PT · Matched comparison and small screens

The [two-minute reel](review/OC-Ultra-motion-comparison.mp4) is now recut with the four corrected db219b0c7 gait takes. The remaining four chapters keep the reviewed 6ab56dc9c footage. The record includes both viewer hashes. The encoded file is 5,331,463 bytes, H.264, 928 × 416 at 24 fps with 2,880 pictures. I checked the updated side-by-side frame at 36.2 seconds. Danny ends with his hands by his sides on the new take.

In touch-enabled desktop Chromium I ran the downloaded studio at 375 × 667 and 667 × 375 and inspected both [portrait](review/phone-portrait.png) and [landscape](review/phone-landscape.png) images. No controls overflowed horizontally. There were 233 people, 77 movements, no external requests and no page errors. Stepping at 30 Hz advanced the expected interval. The dark suit still shows small flecks in this viewer. Phone hardware remains untested. The real patio camera has restarted. Next check its frames, finish the game and Lot 57 builds and rerun the fault tests.

## Jan 1 · 16:22 PT · Smooth pickups at high refresh

I found a way to move a character's arm while the simulation was completely stopped. During a pickup the venue blends the hand toward a carry pose after animation. Repeated frames applied that blend to an already moved hand. The new [test](../../tests/motion-redraw.mjs) measured up to 331 mm of drift after three redraws. It now measures zero to 0.0001 mm and catches the extra blend when it is put back deliberately. This fix only runs on the player controller. The standalone comparison and viewer do not use its pickup path.

The game compiler passed and Vite is still building. The patio remains in its cold setup phase. Next check the production and venue output, the full set of 21 checks, the negative controls and the camera proof.

## Jan 1 · 16:42 PT · Production and venue

The [production build](review/production-28.txt) passed. It started before my last player edit. I confirmed that the final code appears in the generated chunks, including the empty first tick case. The game HTML grew by 36,931 raw bytes against 55addddc6. The separate Lot 57 build is running. The 21 normal checks, fault injections, older CPU tests, three cost trials and on-foot type check are queued behind that build.

The [patio page](review/patio-build-27.txt) finished its cold start in 11 minutes 43 seconds. I checked the initial scene, the 2.8 second still and the 7.3 second still. The real Saturday 21:00 view has seated guests either side of the aisle. It has passed 130 of 600 frames with no measured drift. Do not treat a partial directory as a full minute. Next check `tests/out/motion/patio27b.log`, the camera proof and `tests/out/motion/validation28/status.txt`.

## Jan 1 · 16:54 PT · Hard reversals and missed frames

The [Lot 57 build](review/lot-28.txt) passed at the previous checkpoint. It predates the changes below. I checked additional game-camera frames and revised the [scores and weakest five](REVIEW.md). The private lounge camera is still recording.

The new controller probe revealed two independent defects. A steady 60 Hz reversal kept Danny’s right shoe behind him until his hips dropped 191 mm in a tick and the left shin flipped through 180°. Skipping a draw could change when that happened. The [first measurements](review/reversal-peaks-before.txt) show regular and delayed runs. The columns are actor, schedule, peak root displacement per tick in mm, tick, joint, peak local degrees per tick and tick. Those initial rotations include the root's correction for controller heading.

The player now retains two more positions and processes up to four controller steps before drawing. Only the final step is copied to the visible body. A turning runner can release a trapped support shoe, the travelling foot keeps its arc through a reversal and heel roll flattens smoothly through zero velocity. In the first corrected rerun Danny’s peak root change was 16.84 mm and all seven delayed traces matched their steady reference. A second sweep located the abrupt heel reversal. The [regular test](../../tests/motion-reversal.mjs) checks the complete delayed sequence and another nine reversal instants per character. Next check that test and its injected fault, the normal walk and jog, production builds and the patio proof.

## Jan 1 · 16:57 PT · Reversal gate and download

The [new 70-run check](review/reversal-feet-29.txt) passed at 8f72d2394. This uses the actual player controller and the shared rig. The controller stayed upright, the missed draws agreed at common sample times and planted drift was no more than 1.71 mm on the tested routes. Two more player position samples are stored once per controller. No shared crowd storage was added for the delayed draws.

The earlier experimental skin projection printed all 32 rows but kept its event loop open. I stopped the diagnostic before starting validation. It did not pass a geometry gate. A projected overlap of the detailed thumbs or rings does not establish a collision in three dimensions. The reviewed block clap and the plane probes remain separate evidence. The new viewer is building before the rest of the normal checks. Next verify its download package, then check both suites and the complete venue camera.

## Jan 1 · 17:05 PT · Interrupted hand movement

At 8f72d2394, 21 of 22 tests passed. One interruption peaked at 1,120°/s against a limit of 1,100°/s. The facepalm constrains the palm to the head on top of the shoulder movement. I tested its release at 290, 304, 310 and 315 ms. The two longer choices took more than the allowed 320 ms to release at 120 Hz, including the time to detect a step. The 304 ms trial satisfied both limits. I changed only this gesture and left the input response and thresholds intact.

The standalone 8f72d2394 viewer passed a 108-module build. It is packaged with the comparison and 30 fps reel. The archive and all 74 listed files passed integrity verification. The game camera has captured 34 seconds. Next run the new release through the unmodified test, complete the fault checks and verify the new viewer and minute.

## Jan 1 · 17:11 PT · Arm retest

The unchanged wave test passed all three rates at 6d143e11e. Hand placement and reaction checks also passed, and removing the delayed response still tripped the small wave assertion. [Retest output](review/release-30.txt). Every deliberate fault in the earlier full [22-test injection run](review/injections-29.txt) was caught. These runs are separate from physical phone and full venue measurements. Next finish the final viewer build, the older regression cases and the real fixed camera. The phone exercise is queued to use the 6d143e11e viewer after the camera finishes.

## Jan 1 · 17:17 PT · Regular studio build

The release-only viewer was compiled from 6d143e11e. The compiled script contains the 304 ms release and predates the optional thumb controls. The [record](review/standalone-30.json) pins the exact 2,035,707 byte page and both source trees. Packaging requires all three to match. The optional longer floor and thumb controls are a separate viewer. All new deliberate fault checks completed. The older checks and the fixed patio camera are running.

## Jan 1 • 17:19 PT • Walk into a run under touch control

The [new 15-second reel](review/OC-Ultra-Run.mp4) and [contact sheet](review/run-contact.jpg) show the actual Lot 57 player and shared rig. The first five seconds repeat Danny's 300-tick reversal. Kate follows a running curve and Jordy accelerates from walking. Every shot has 150 distinct time samples at 30 fps, a maximum speed of 3.0 m/s and a final speed of zero. Studio stride29 supplied the footage after the reversal correction, before the separate facepalm release correction. The film SHA-256 is 10267509b788ca8eda4323600c545dc75eb2a6732c68d76ce864b5576bfdee0f.

The standalone thumb pad uses the current studio and all six block-style leads. The first test showed bare grey strips beside the grid on a small screen. The wider canvas now fills both orientations. Only in this handheld review, the grid advances in whole tile increments to keep the same markings underfoot. The player no longer has to reset at the end of the 80 m floor. The original studio and the game use their existing camera behavior.

[Touch run](review/thumbpad.txt) passed. A simulated 375 × 667 phone walked, ran, reversed and stopped. At 667 × 375 the operator switched to Kate and used demo and reset. An additional 900 fixed ticks reached 44.65 m at 3.0 m/s. I checked the portrait and landscape pictures, including after that long run. This does not measure sustained device frame rate. The viewer SHA-256 is a6e081ce2abf6641016291d3308cad72c30a247a36ba51d8ffcf19e754e1e85a.

Rebuild from the game folder. The two video tools keep frames in tests/out/motion/run and use FFmpeg on the host.

```sh
node tools/motion/build.mjs
node tools/motion/thumbpad.mjs
node tests/motion-thumbpad.mjs
node tools/motion/run-record.mjs
sh tools/motion/run-encode.sh
```

NEXT. Check the uninterrupted patio film and the actual phone under sustained load. Preserve the independent regular motion studio and Chad packages.

## Jan 1 · 17:24 PT · Route replay and physical costume checks

The unmodified route test found a missing observer in the stripped replay. The new directed glance could read an absent observer. I guarded only the two checks that depend on an observer. [All 12 route assertions](review/walkers-31.txt) then passed at 30 and 60 Hz. Luna passed all 30 figure checks. The probe and sports bar crowd tests passed. I reviewed [successive frames through the original reversal fault](review/reversal-31.jpg) on Danny. The knee stays aligned through the step.

The protected regular studio build and its film remain independent of the manual touch viewer. The last change affects only the Lot 57 crowd when an observer is absent. Next check the older Luna cases, source diagnostics, repeated timing and camera drift over the full minute.

### 1 January 2027, 17:46 Pacific • shared touch review

The [paired film and touch instructions](TOUCH.md) use both source branches with the Lot 57 controller. The dressed driver exposed missed and repeated draw problems specific to Part 4. Its fix is in c87186d02. The regular controller and the driver now run the same reversal course in review, with all 150 pairs of speed and time readings equal.

The new opening test failed the former demo at 3.0668 radians. Changed the automatic walk to send forward input and the correct changing bearing, with the pad showing the corresponding screen direction. Kept idle camera orbit independent. Both bodies now start the demo at zero heading error. The 375 by 667, 667 by 375 and 390 by 844 browser checks passed with simulated touch. The compiled seven-character page is 3,797,926 bytes, separate from the production download. Rebuilt the six-character review with a fresh studio after an old copy correctly rejected the missing pad hook.

NEXT. Verify this controller inside the combined production scene after the separate branches have been reconciled by the owner. Include seated transitions and grip layers after repeated draws. Phone frame timing and thermal behavior remain unverified.

## Jan 1 · 17:48 PT · Fixed patio camera and repeat costs

The [minute on the patio](review/patio-60.mp4) passed the [camera and file checks](review/patio-60.json) with 600 distinct frames and no camera displacement. I reviewed selected frames and [the five-second strip](review/patio-60.jpg). Guests in the aisle and the near table change places and turn. Faces and hands are too small in the Low 640 × 360 view for a close assessment. The camera used the existing production venue built at f4954e774. The later releases remain separate.

[Three CPU runs](review/costs-31.txt) and [the 31-file type check](review/types-31.txt) passed at 2f3dc076f. The original Luna checks still fail on [the import and the menu wording](review/luna-failures-31.txt). Next verify the regular studio in both phone layouts and document the separate import diagnostic.

## Jan 1 · 17:51 PT · Regular phone review

The [two screen checks](review/phone-30.txt) passed using the archived 6d143e11e studio. I reviewed both full page captures at [375 × 667](review/latest-portrait.png) and [667 × 375](review/latest-landscape.png). Step advanced exactly one tick. The landscape note continues below the first screen. The separate [Luna import diagnostic](review/luna-diagnostic-31.txt) found no failing assertions in any switch state once Node resolved the existing TypeScript file. The stock command remains broken. Next finish the original dance and turn studio and repeat the heavier venue and device checks under controlled load.

## Jan 1 · 17:56 PT · Original dance and turn check

A clean [109-module studio build](review/legacy-studio-31.txt) at fad364941 passed the original 42 dance and 14 turn checks. The first launch requested missing Chromium 1194. The unchanged test ran with the installed Chromium 1254 used in the baseline. Both checks reported 0.00 cm of support drift. Peak vertical hip speed fell from 1.83 m/s to 0.66 m/s. The [shared touch review](TOUCH.md) also matched 3,546 displayed poses under irregular draw intervals and caught each of nine injected faults.

Next run the outstanding [full game and venue checks](TESTS.md) under controlled load. Verify performance, input response and cost on an iPhone. Check the [integration gaps](INTEGRATION.md), the five weakest motions and the incomplete action-by-action reviews before rating this work complete.

## Jan 1 · 18:15 PT · Vertical foot travel over a kerb

A forward jog onto a 15 cm kerb turned Danny's shin 180° between ticks 43 and 44. Walking obliquely put a corner through the raised pavement. At ce84ec230 the player checks the four corners, lifts before moving over the edge and delays lowering until the heel clears. The shin keeps the correct hinge direction at high knee lift. Movement input, position and the camera path are unchanged.

[All 24 crossings and controls](review/kerb-control-32.txt) passed, and all 18 intentional terrain faults were detected. The [before and after record](review/kerb-pairs-32.txt) includes the exact flat checks. Next verify the first redraw on an inclined start. A synthetic 7% grade put the toe 10.29 mm below the surface until the first simulation tick. The later reference-style changes and their tests are independent.

### 1 January 2027, 18:16 Pacific • pavement film

Captured both revisions at the same 240 positions, checked the rendered samples and validated the 16 second, 240 frame file. See TOUCH.md. The arm and heel recovery pass based on the two owner videos is in progress separately. Initial changes need additional checks on the shorter rigs and step contact.

### 1 January 2027, 18:25 Pacific • second running reference

[Running study and raw measurements](review/stride/README.md). Incorporated both owner recordings into an original player gait. A fuller heel recovery, higher leading wrist and banking into a turn retain actual controller positions. The first two attempts found a short-body reversal and long-run step failure. Both have regression coverage, including a full stride sweep over the same 15 cm kerb. All 120 samples of the crossing suite passed. The long approaches still allow a 3.87 mm sole dip. The flat/grade redraw and deliberate fault checks are separate.

NEXT. Verify the paired film and touch studio. Recheck the independently dressed driver and the full city on a physical phone. Complete the older non-running items in REVIEW.md.

### 1 January 2027, 18:33 Pacific • walking and recovery

[Walk, turn and grade results](review/stride/README.md). The original shoulder-height range was 5 to 9 mm across a walk. Tuned a looser alternating stroke and counterbalance. All seven deliberate walks passed and all seven one-draw wrist faults were detected. The contact suite now passes 162 cases including a 3.92 m offset that put the trim of a tilted shoe through a step. The updated normal rig and the fitted driver in both settings passed 3,546 mixed timing comparisons. Twelve movement checks passed in the combined run including recovery, reversal, foot, elbow, draw and timing tests. Grade correction and the first reference street build remain separate from release.

NEXT. Inspect the complete walking film and latest paired studio, finish the source-specific cost and build checks and continue the outstanding non-locomotion work in REVIEW.md.

### 1 January 2027, 18:38 Pacific • matched walk and interactive camera

The [new walk film](review/stride/OC-Ultra-Walk.mp4) matched all 240 positions before encoding. The file is 840 by 712, with 720 frames in 12 seconds including half-speed replay. Reviewed front and side samples. [Viewer 47](TOUCH.md) includes both the different regular walks and the fitted driver. The browser passed both orientations and the sustained run. On-foot and studio type checks returned zero diagnostics. Failed earlier speed label lookup in viewer 43 is recorded. The corrected reader is tested.

NEXT. Record the result of the independent production build from 83d8febd2, update the measured budget and finish the separate speech study. Phone timing and movement in all venues remain unconfirmed.

### 1 January 2027, 18:42 Pacific • printed speech

At 2.2 m the top edge of the moving decal displaced 124 pixels above Jordy's mouth when he spoke. [New and old shapes](review/speech/README.md) show the smaller vertical window. All three test distances now have zero changing pixels above the mouth and byte-identical resting faces. At the middle distance the two most similar cues now differ in 116 pixels. The updated timing test found all six cues plus silence at 30, 60 and 120 Hz. Removing an individual cue and breaking the original timing each failed as intended. These are stills of text-timed speech.

NEXT. Verify overlapping blinks and vowels, then measure the latest rig cost and record the production build for the walk and run. That build started before the printed speech changes.

### 1 January 2027, 18:46 Pacific • speech during a blink

The [blink comparison](review/speech/BLINK.md) caught all 15 of the disappearing open mouth poses in the control. The revised material reuses the original closed eyelids without replacing the speaking mouth. All 45 software-rendered comparisons across seven printed faces passed. The camera, expression state and lighting were held constant. The full body used one draw per isolated model. The separate guest and sculpted systems remain outside that evidence.

NEXT. Review the wider arm stroke against the phone recording. Record the three rig cost trials including the over-budget sample. Recheck the new source and the separate production build, which predates these face edits.

### 1 January 2027, 18:47 Pacific • rear arm stroke

A second visual review flagged the narrower elbows in the first run. [Three paired views](review/stride/README.md) show the added room on each side of the ribs. All seven regular figures cleared the joint and launch checks in the isolated trial. First render resolved an original module through a link. The bundle was checked and that control was kept separately from the second render, which contains the widened stride. Both used 240 matching inputs.

NEXT. Re-run the full movement checks and the width control against the earlier revision. Check the updated standalone viewer, repeated CPU samples and production builds.

### 2 January 2027, 00:49 Pacific • resumed stride evidence

The saved production48 build completed successfully. Its src, scripts, public, package, game and project TypeScript configurations, Vite configuration and entry point matched 0e24b2607 before further changes. The single page SHA-256 was 970bee5448d2248d1dfcc9da73de19086f3ebdc65401032b9e784d3fe29e97af. I verified the file and reviewed twelve samples of the [12-second arm comparison](review/stride/OC-Ultra-Arm-Drive.mp4). The running arm comes farther out and follows the shoulder around the turn. The block hand still presents a broad flat surface at the front of the swing. The [test record](TESTS.md) preserves both cost trials, the seven earlier width failures and the timeout in the original onfoot-stride-strip capture.

NEXT. Connect Vega & Vinnie's printed group conversation to the same speaker and listener cues as Diamond. Check that lines line up with the mouths without overriding seated guests or held props.

### 2 January 2027, 00:58 Pacific • conversation in the bar

Connected Vega & Vinnie's existing captions and speech bubbles to guest, staff and player mouth timing. Guests in earshot at the same table now have listening cues. In a standing greeting, the second guest can wave after the first. The gesture respects seated and occupied hands, other activities and Reduce Motion. The [test record](review/speech/venue-checks.txt) includes all 22 original social checks, five rig and timing checks, the 30/60/120 Hz dialogue check and a deliberately missing line which failed as expected.

The separate venue build, motion TypeScript checker, headless live venue capture and isolated production49 build were still running at this checkpoint. No phone or live-room result is inferred from the simulated pair.

NEXT. Inspect the live venue and build logs in tests/out/motion/live49 and the production49 result. Rerun the current recorder against the standalone build. The first capture selected only speakers with an existing bubble. The recorder now also checks live talk icons. Then measure actual full crowd cost against the original. Remaining scene and review gaps are listed in [integration](INTEGRATION.md) and [tests](TESTS.md).

### 2 January 2027, 01:00 Pacific • checked conversation types

All 32 changed on-foot sources and both studio sources passed the separate motion type checker after Git access was available. NEXT. Collect the venue, browser and production49 results as above.

### Jan 2 2027, 01:24 Pacific · High stool transfer

The earlier seat test checks the settled foot. It missed Jordy's heel sliding sideways while the hips were still crossing the plate. The new probe follows the ankle on the supporting side during that transfer, both climbing and descending. It uses both approach sides and rotates and offsets the stool. The new target follows the tread in world space after the leading shoe clears the edge. The second shoe leaves later. The camera path, final sitting point, bench and the separate skirt path stay as they were.

[Measurements](review/tread/transfer.txt) for the seven standard rigs. At 30, 60 and 120 Hz, 84 transfers had 0.285 mm maximum drift, down from 194.847 mm. The same 5 mm test failed on the original and with a 30 mm injected ankle displacement. All 14 endpoint checks, the rate check and 549 blends passed. These numbers measure the ankle joint in the supporting part of the step. They do not certify the toes or skirt clearance.

The first dialogue recorder used an unavailable bar camera, followed by a standalone build that lacked the speech cursor. A fresh bundle reached Chris at the door. [The mouth moved](review/speech/door-mouth.json), but the [guard's wallet](review/speech/door-wallet.png) hid every bubble and its button overlapped the art in a 640 by 360 landscape viewport. The assertion correctly failed. The revised recorder uses the open patio, keeps both original bubble and caption checks and flags stale builds. The venue switch is untouched.

NEXT. Collect the fresh standalone and patio evidence in tests/out/motion/live49, verify the actual Lot 57 crowd against the frozen build and review the separate skirt path.

The fresh standalone venue build succeeded after the foot change and contains both guestSpeech and speechShape. The 34-file motion type check returned zero diagnostics. The isolated production49 game build predates the foot change. Its result must be reported separately.

## 2 January, 01:45 Pacific. Studio delivery and shoes

The [studio archive](review/Motion-Studio.zip) passed a CRC check and byte comparison against the originals. I reviewed both phone layouts. FFprobe reported 120, 60 and 16 seconds for the included earlier films. The [shoe test](review/tread/heels.txt) passed all three draw levels and rejected the injected displacement. See the review for the exact scope.

NEXT. Check the second patio still and the saved conversation samples, then the production50 build and the Lot 57 paired measurement.

## 2 January, 02:05 Pacific. Speaker and neutral posture

I reviewed the [front view of the guest](review/speech/close/bubble.png) and the follow-up line in the built club. The initial Lot 57 performance check failed. For the next pass I kept the neutral joint angles in doubles and recompute them when the stance or posture changes. This removes repeated trigonometry on the same fit while letting hands, shoulders and breathing change. The pre-change and revised roots and bone orientations matched exactly in all 3,360 sampled poses. Forcing fresh construction also matched. Injecting a corrupt posture failed at frame 40.

The [tests](review/lot49/checks.txt) include the three-process failures and three later passes. The targeted type, rates, tread, blend, speech and seat checks passed. I refreshed [the downloadable studio](review/Motion-Studio.zip) and compared the 375 and 667 layouts. Both touch tests passed. An additional byte comparison failed. 237 and 228 pixels respectively changed between captures. The layout and controls looked consistent. [Details](review/lot49/studio51.txt).

NEXT. Collect game51 and crowd51 in tests/out/motion/live49. Keep the first live miss even if the follow-up is faster. No iOS performance claim.

## 2 January, 02:19 Pacific. First complete pair after caching

The [game build](review/lot51/production.txt) passed. The [paired Lot 57 runs](review/lot51/repeat.txt) match hashes and cameras. The median animation increase is now 0.45 ms. The mean and long frames still miss. The host was also drawing four Ultra street cameras.

NEXT. Repeat on the same binaries once the other renderers exit. The unchanged venue-cost tool will save to tests/out/motion/quiet51-cost. Preserve both measurements.

## 2 January, 02:30 Pacific. Isolated repeat

[The second paired run](TESTS.md#repeat-without-concurrent-street-rendering) passed the build hash, seed, entry and error checks. I reviewed the screenshots and the peak timings. The median overhead was 0.30 ms. The mean missed again at +2.826 ms. Six bodies were in view at the revised peak, step 68. This sample retained all frames.

NEXT. Trace animation in Lot 57 around steps 60 through 76 on the same route and compare the two binaries. Establish how much time is spent in pose evaluation, in browser pauses and in the rest of the crowd update. Check on a physical phone. The wider gesture, turn, interaction, audio sync, cast comparison and integration reviews are still open.

## 2 January, 02:33 Pacific. Crowd timing trace

The [instrumented replay](TESTS.md#lot-57-timing-trace) did not reproduce the earlier spike. There was no captured garbage collection or deoptimization in the revised frames 60 through 76. Its largest animation sample over the whole run was 16 ms. The traced mean difference was still +1.442 ms. I left both untraced misses in the record.

NEXT. Measure the animator per person with a CPU profiler on device. Use the same six nearby bodies and step sequence. Retain the 0.5 ms limit. Check the remaining gestures, transitions and cast appearances separately.
