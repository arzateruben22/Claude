# Seven drivers on the same controller

[Five-second test](review/OC-Ultra-Turns.mp4) · [15 paired samples](review/turns.jpg) · [Touch runs and recording hashes](review/driver-pad.txt)

Chad is on top. Danny is below. Both receive the same 300 controller steps. Watch the reversal at 1.53 seconds, the sideways turn at 2.75 seconds and the change from running to standing at 3.30 seconds. Both cameras show the original rendered frames, with a shared input caption and speed below. The caption shows the input phase. Measured speed can still be changing after the input switches.

The demo uses the Part 3 player for both. It builds six regular characters on Part 3 and loads the actual dressed Ultra character and his animator from Part 4. Both builds share the renderer and camera. Their production code is still on separate branches. This comparison does not resolve their overlapping Animator changes.

## Build the touch page

From this branch's top-speed-ultra folder, point the first argument at a separate installed copy of the Part 4 project. The reviewed sources used 2f3dc076f for the regular rig and c87186d02 for the driver.

```sh
node tools/motion/driver-review.mjs /path/to/od-chad/top-speed-ultra tests/out/motion/drivers --camera
node tests/motion-thumbpad.mjs tests/out/motion/drivers --driver
```

Open OC-Ultra-Move.html in a browser with WebGL 2. The first walk is towards the viewer. Touch the pad to take over. The outside ring runs. Swipe over the character to orbit. Centering the pad lets the camera orbit without moving a stationary actor. Reset returns to the front three-quarter angle. The arrow keys and Shift also work.

The test uses browser touch at 375 by 667, 667 by 375 and 390 by 844. An earlier version moved forward while giving the player a backward walking command. That version failed the new opening test at 3.0668 radians of heading error. The replacement sends a forward stick on a moving bearing. Both opening walks measured zero heading error. The long run is 900 simulation steps. Its reported 44.65 m and 3 m/s are measured at the end of those steps, before release.

## Reproduce the paired film

```sh
node tools/motion/build.mjs tests/out/motion/ensemble
node tools/motion/run-record.mjs tests/out/motion/ensemble tests/out/motion/regular-takes
node tools/motion/run-record.mjs tests/out/motion/drivers tests/out/motion/driver-take --driver
sh tools/motion/turn-pair.sh tests/out/motion/driver-take tests/out/motion/regular-takes
```

The paired film used the earlier Danny take from the 15-second run reel. The script checks finite joint readings, identical input phases, sample times and measured speeds at all 150 frames. It requires FFmpeg with drawtext and DejaVu Sans Bold. It does not interpolate poses. The review capture uses fixed simulation time, two steps per frame. It cannot measure an iPhone frame rate.

## Mixed refresh rates

Run `node tests/motion-cadence.mjs` for the regular cast. Add `--chad=/path/to/od-chad/top-speed-ultra` to also run the dressed driver in Ultra and Retro using the Part 4 controller. Append `--break` to displace the root by 35 mm after step 125.

[Recorded results](review/cadence.txt) compare each displayed pose to the same moment of its own 60 Hz reference on an unobstructed flat road. The eight-second test includes 30, 60 and 120 Hz intervals in one run, irregular tick boundaries, up to four controller steps per draw, paused redraws and a stop, reversal and restart. All 3,546 comparisons were inside 1 mm and 1 degree. Deliberate displacement failed for every rig. These figures measure consistency across draw schedules. They do not measure display latency or actual frame rate.

### Step at the edge of the pavement

[Side-by-side study](review/OC-Ultra-Curb.mp4) and [sample frames](review/curb.jpg). Danny uses the actual player, skeleton, mesh, collision set and pavement grid in a side-on lighting studio. Each shot shows one second at 60 ticks/s played back at quarter speed. The old clip uses e744a4127 and the new one uses ce84ec230, before the later running style study. Both captures have exactly the same X and Z and tick at every one of the 240 poses. All four records below measure the largest difference between consecutive right-leg or pelvis samples. See motion-kerb for both shoes, full mesh contact and redraw checks.

| Crossing | Shin rotation before / after | Ankle vertical mm | Hip vertical mm |
| --- | ---: | ---: | ---: |
| Walk up | 54.19° / 12.17° | 155.24 / 28.35 | 33.44 / 16.90 |
| Run up | 180° / 16.58° | 153.54 / 30.83 | 40.22 / 17.76 |
| Run down | 36.54° / 11.29° | 161.63 / 27.50 | 116.26 / 28.69 |
| Diagonal run | 180° / 12.85° | 150.25 / 30.83 | 42.74 / 20.57 |

To reproduce, run `node tools/motion/curb-film.mjs <source root> <output folder>` on each revision. Use separate folders under tests/out/motion. Each source tree must resolve this project's dependencies. Then use `node tools/motion/curb-pair.mjs <old output> <new output>` with FFmpeg and DejaVu Sans Bold installed. Omitting the second folder makes a before-only film. The studio disables anisotropic sampling for the preview to keep uniform clothing visible in Mesa. It does not modify the game.

### Review camera and replay speed

The standalone pad now opens behind the walker. Swipe horizontally to orbit, vertically to tilt, or do both together. The speed button toggles between full speed and half-speed playback. The controller always advances at 60 ticks per simulated second. Reset centres the figure and restores normal speed. The automatic demo includes a full-speed straight before the turn. The readout now reads a single scalar, avoiding a complete skeleton sample every 140 ms.

The first build reused an existing setter name for that scalar. The touch test timed out because the speed text remained empty. Renamed the reader to liveSpeed, added an explicit test and reran the checks. Build 44 passed touch launch, run, reversal, orbit, elevation, playback rate selection, reset, the 44.65 m run, dressed driver and return to the cast. It includes the reference run on the six standard figures and the earlier dressed driver build. Testing covered 375 by 667, 667 by 375 and a 390 by 844 return. These were emulated touch events on a software renderer.

### Viewer 47

[Touch results](review/stride/pad47.txt) for the seven-figure review page. The page contains the new standard walking and running stroke plus the updated fitted driver. Two small soft floor shadows follow the measured heel and ball in the touch viewer and fade during recovery. They are confined to the review page. The packaged game is unchanged by this camera feature. Touch tests started the dressed walk at 1.4 m/s facing along the path and the sustained straight reached 44.65 m at 3 m/s. The viewer and the fitted driver's dedicated studio select their actors from separate source trees. They do not merge the game branches.
