# Running under touch control

Two private owner recordings arrived on 1 January 2027. The first is 8.11 seconds long. The second is 9.23 seconds. Both show the runner from behind at a nominal 60 fps. No video, mesh, pose file, art, interface or sound from those recordings ships here. Only the observed movement informed the original procedural animation.

The first clip shows a straight from 2.62 to 5.40 s, then a moving camera. The second shows a straight from 2.60 to 5.16 s and a sharper turn near 7 s. I compared repeated dark silhouettes in a central crop over integer offsets of 23 to 46 frames. The lowest differences came at 38 and 35 frames per full two-step cycle. These are estimates. The camera moves and neither recording offers a long steady walk. The exposed sole faces back in flight, the shoulders alternate height, and the front hand appears near the collar. The wrist does not hang at the waist throughout the stride.

## What changed

* Old. Danny's simulated straight at 3 m/s implied a 31.1-frame period. Measured foot pitch peaked around 20°. The lead wrist remained 11 cm below the shoulder.
* First pass. A stronger returning heel and a softer wrist improved the silhouette. This failed joint checks on two short characters and caused overextension on an incline. I rejected it.
* Second pass. [Eight poses before and after](pose-b.jpg). The lift now builds over the launch, starts only after push-off and cannot instantly vanish if the thumb comes off the screen. Shorter rigs kept their step timing differences. The 24 early contact probes and the 70 sharp reversals passed.
* Third pass. [Shoulder and turn study](pose-c.jpg). The upper row shows pass two, the lower row adds a shoulder roll and stronger banking. Head movement partially cancels the turn. This leaves the first-person camera alone. The player’s 3 m/s maximum, movement path and contact duration are unchanged.
* Full-speed crossings. An extra 3 to 4.86 m of running found another problem. Holding back the foot until it cleared a step pulled it past the length of the leg. A faster lift, less delay and a shorter look ahead at full stride cleared all 96 new starts. There is still up to 3.87 mm of shoe penetration in those tests. The 7% cross-slope at initial attachment also allows a 7.86 mm corner dip. Both are below the 10 mm check.

## Measurements

[Run, turn, release and standard step checks](flat-and-launch.txt) include the seven original figures, with the original Chad body. Full cycles measured 36.4 to 38.0 frames and heels reached 61.2 to 63.1°. Danny measured 37.2 frames, 62.3° and a lead wrist 3.4 cm below shoulder level. These are read from the world-space bones. Flattening the left shoe made the recovery check fail for all seven. Removing the terrain sampler made the slope check fail. The independently dressed Chad has his own measurements on the separate driver branch.

[Expanded crossing test](crossings.txt) uses the final ground correction. It repeats the original 24 checks and varies the starting point every 6 cm through a complete stride for three 15 cm crossings. Across those 96 additional runs the largest single-tick shin change was 18.14°, vertical ankle change 33.77 mm and pelvis change 25.76 mm. Run it with `node tests/motion-kerb.mjs --sweep`. Normal checks keep their original thresholds. These short studio results cannot establish how quickly a particular phone renders the city.

## Playback

[Play the comparison](OC-Ultra-Stride.mp4) • [six key frames](Stride.jpg) • [contact sheet](poses.jpg)

The clip starts from the rear and eases down towards the second recording’s lower camera. Start, walk, run, turn, release. The left column uses 93cd5dd49 and the right column uses the third revision of the run. The original walk is the lead-in on both sides. All 240 horizontal positions were compared before encoding. The first four seconds are at 60 different poses per second. The replay holds each pose for two display frames. The 840 by 712 file has 720 frames in 12 seconds. The grid and simple oval ground mark are scale aids. The camera and clothes sampler are for this study only.

Run `node tools/motion/stride-film.mjs <source> <folder>` separately for each source. Assemble with `node tools/motion/stride-pair.mjs <earlier folder> <later folder>`. The source directories must contain src and resolve dependencies. The local video tools need FFmpeg and DejaVu Sans Bold.

The additional 12 continuous grade runs in crossings.txt distinguish a tall step from a long uphill stride. A 5% or 7% ramp had been flattening the sole to about 20°. The midpoint check recovered 61.89° without changing the 24 standard or 96 extended step results. The complete suite has 132 runs.
