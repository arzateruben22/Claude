# OC Ultra motion review

[Two-minute comparison](review/OC-Ultra-motion-comparison.mp4) · [One minute on the patio](review/patio-60.mp4) · [Original movement reel](before/OC-Ultra-motion-clean.mp4) · [Before measurements](METRICS-BEFORE.md) · [Priority list](WORST-30.md) · [Original tests](BASELINE.md) · [New checks](TESTS.md) · [Chronology](LOG.md) · [Sources](SOURCES.md) · [Provisional review](REVIEW.md) · [Integration and remaining gaps](INTEGRATION.md)

For direct control, open the [separate touch review](TOUCH.md). It pairs the dressed driver with the regular cast, uses the same touch input and shows a reversal from both views. The main studio below has the full movement catalog.

## Open the studio

Run `node tools/motion/build.mjs tests/out/motion/site` from `top-speed-ultra`. Serve the single file `tests/out/motion/site/index.html` and visit it in the phone browser. It runs as a separate viewer. It uses the source at build time, so rebuild to check another revision. The compiled HTML is a review artifact and is outside the game download.

Choose a person, action, camera, step rate and playback rate. Pause and press Step to advance exactly one simulation tick. Each floor interval is 10 cm. The speed slider selects a straight path to test different paces. Turn on the skeleton or contact dots to check where a foot takes weight. The studio uses level-one bodies. It cannot show every effect added by a venue, an actual device's performance, or differences in crowd update frequency.

### Compare the new stride

[Watch the four 30 fps takes](review/stride-28.mp4) or [check one image per second](review/stride-28.jpg). The reel runs at normal speed for 16 seconds on the shared character bodies. See [the release check](review/stop-pause-28.txt) for what changed when the stick went back to center.

Select **Front + side**, then move **Travel speed**. This switches the viewer to **Free speed**. Watch the hands and opposite shoes in the side view. Switch to **¼×** to see where the elbow changes direction. The normal outdoor controls reach 3 m/s.

| m/s | What to watch |
| ---: | --- |
| 1.35 | The wrist follows a wide, relaxed shoulder swing. |
| 2.30 | Elbows fold as the jog starts. |
| 3.00 | Watch the feet leave the floor and the rear heel lift. |
| 4.30 | Check sprint reach, then slide to zero to see the arms finish the stroke. |

For a stop with player input, select **Stop**. **Recover** shows the change in breathing after a longer run. Use **Clap** on Tyrone to check how the wrists meet and release.

## Review samples

* [Standing](review/standing.mp4) and [sheet](review/rest-3.jpg). Compare hand and shoulder timing on the front and side cameras.
* [First walk pass](review/walk-1.mp4). Jordy walks, Danny steps sideways and Chad rounds a corner.
* Danny's [second](review/walk-2.mp4) and [third](review/walk-3.mp4) passes show the difference between separating the feet and balancing with the forearms.

* [Running pass three](review/jog-3.mp4) pairs the front and side camera for Chad’s acceleration and Leila’s stop. The studio also includes a longer **recover** take.
* [Dialogue](review/speech-3.mp4) shows the **speak** close-up and **listen** reaction. The dialogue is silent. The studio supplies a line of text and the time to say it.
* Compare the [first wave](review/wave-1.mp4) with [the raised hand](review/wave-2.mp4). Picking **handshake**, **high five**, **hug** or **fist bump** adds a second actor to the viewer. Keep the side camera in view to see the space between the arms.

These captures use 60 simulation ticks and 15 source images per second. The review files play at quarter speed. The dated log records which changes came after each camera.

## Reproduce a short take

Build to a directory with a tag, for example `node tools/motion/build.mjs tests/out/motion/recheck-studio`. Run `node tools/motion/inspect.mjs recheck danny-tran/side/0 chad/corner/0.5`. Each shot is specified as person/action/start-second. The output directory `tests/out/motion/recheck` contains both cameras in every frame, a sheet, slow MP4 and HTML hash. The capture tools require local Chromium, FFmpeg and ffprobe. The actual phone viewer requires none of those.

## Read the automated checks

The `motion-*` tests run on the local animator and skeleton. Run individual tests with Node, including the .mjs extension. A `--break` option injects an intentional fault for the checks that support one. A valid check must pass its ordinary case and catch the injected error. A passing metric only applies to its own fixtures and tolerances. Use the dated log for the actual exits, scenarios, known failures and remaining work.

## Newer footage and checks

* [Seat and stool](review/seat-3.mp4) show a sit, a stool transfer and a stand. See the [second pass](review/seat-2.jpg) for the reversed exit.
* Compare the [original pair](review/handshake-before.png) with the [lower handshake](review/handshake-final.png). The [surface measurements](review/contact-mesh-d.log) check the weighted palms, both torsos and all four soles at eight times on each pairing.
* [Early outdoor responses](review/react-1.mp4) include the rain cover, a startled reaction and ear cover.

Run the full CPU suite with `node --expose-gc tools/motion/checks.mjs`. Start another process with the extra argument `--break` to check each fault injection. You can also name a subset after the command, such as `dance style react`. Results go in a new folder under `tests/out/motion/checks`. The cost fixture needs the original tree prepared as in [Baseline](BASELINE.md). It is a local CPU and retained memory preflight. The project measures the full crowd inside the game separately.

For the skinned pair check, run `node tools/motion/contacts.mjs tests/out/motion/site handshake` after building the studio. To record the matched comparison, put the archived camera clips under `tests/out/motion/audit/clips` and run `node tools/motion/compare.mjs tests/out/motion/site compare`. The script verifies actor, action, duration and sampling clocks from both exports. Reusing an existing tag after changing the build fails deliberately.

### One minute on the patio

[Watch the patio](review/patio-60.mp4), [see a frame every five seconds](review/patio-60.jpg) or [inspect the camera record](review/patio-60.json). The camera stays at the same point in Vega & Vinnie's at 9 p.m. on Saturday. This uses the earlier f4954e774 venue build on Low, before the later control and seated motion fixes. The fixed 10 fps capture shows crowd behavior at 640 × 360. Use the 30 fps studio take for the walk and jog.

To recreate the capture on another revision, build the venue with `npx vite build --config src/onfoot/vite.sportsbar.config.ts`, then run `node tools/motion/venue.mjs patio27b 60 still 10` and `node tools/motion/venue-proof.mjs patio27b`. Use a fresh folder name to keep an earlier recording. The camera record includes a hash of the source HTML and the final MP4. A take needs its own matching HTML to reproduce the scene.

## Phone controls

Open the single HTML export directly in a browser or serve it as static HTML. No game server, account or network requests are needed. Select the person, then their movement, then the camera. Pause before using Step. The frame-rate menu changes simulation time per step. The playback menu slows the view. The recorded [portrait](review/latest-portrait.png) and [landscape](review/latest-landscape.png) pages show the controls and skeleton at the 6d143e11e checkpoint. These are full-page screenshots, including the text below the initial viewport. Rotate or scroll to reach it.

To check the export on a desktop, run `node tools/motion/phone.mjs tests/out/motion/site` after the studio build. The check uses a touch-enabled Chromium context. A physical iPhone still needs testing.

After a complete minute run `node tools/motion/venue-proof.mjs patio` with the same label. It checks the camera drift, time of day, frame count, distinct images and encoded duration, then makes a review sheet at five-second intervals.

### Full scene measurement

Use two folders with game and Lot 57 builds of the same respective revisions. The original baseline archive contains both. From the project, run `node tools/motion/venue-cost.mjs lot57-cost tests/out/motion/frozen .` to compare it to the local builds. The recorder uses the two venues' own `crowdParts.anim` counters at the same Diamond Boulevard viewpoint on Low. Each recording starts a fresh browser, settles for 24 ticks, then captures 90 samples at 30 simulation ticks per second. It records worker errors, animation time, how many people were posed, draw calls, triangles, JavaScript heap after garbage collection, and the raw and compressed game sizes. Keep the photographs beside the record to check the scene.

Run `node tests/motion-scene.mjs tests/out/motion/lot57-cost/measurement.json` to check the result and add `--break` to inject a 50 ms delay. The check reports the median, 95th percentile and peak. It uses the median for differences in frame measurements. The script records the JavaScript heap separately because it excludes GPU storage and does not establish the device's memory footprint. No claims about physical iPhone performance can be made from these samples.

### Reproduce the real-speed reel

With the offline viewer built under `tests/out/motion/stride28-studio`, run these in the game folder. The motion capture tool skips completed takes only when their source metadata match.

```sh
node tools/motion/film.mjs tests/out/motion/stride28-studio play28 --all --fps=30 '--match=^(mateo-reyes-walk|chad-jog|danny-tran-stop|kate-morgan-corner|marcus-bell-clap)$'
node tools/motion/replay.mjs play28 30
```

The replay uses the first four takes, keeps their original timing and confirms all 480 output pictures. The separate [Tyrone applause sample](review/clap-28.jpg) shows a full hand separation and return in 12 successive images.

### Matched comparison

The [source record](review/OC-Ultra-motion-comparison.json) identifies the archived reference and both newer builds. The viewer from 6ab56dc9c recorded the wave, conversation, seat transfer and dance. The four locomotion chapters use the db219b0c7 viewer and the newer 30 fps recordings above. All the original shots on the left are from the same 55addddc6 baseline.

Run the standard comparison first with the earlier viewer and then specify the newer reel folder as the final argument.

```sh
node tools/motion/compare.mjs tests/out/motion/studio27 compare27
node tools/motion/compare.mjs tests/out/motion/studio27 compare27 play28
```

The 15 fps camera first samples after four ticks of the 60 Hz simulation. The 30 fps camera reaches that instant in its second picture. The comparison therefore uses pictures 2, 4, 6 and so on from the faster camera. Both sides run at quarter speed. The file has eight 15 second chapters and a 24 fps playback clock.

### Review download

With the archived studio at 6d143e11e and verified patio frames available locally, run `node tools/motion/review-pack.mjs stride30-studio 6d143e11e patio27b`. The archive includes the regular motion studio, the normal-speed reel, the paired comparison, the patio minute, build records, review notes, the source list and measured checkpoints. The script validates the source revision and file integrity. Larger historical evidence and the separate manual touch review link to their corresponding repository revision.
