# OC Ultra motion review

[Original movement reel](before/OC-Ultra-motion-clean.mp4) · [Before measurements](METRICS-BEFORE.md) · [Priority list](WORST-30.md) · [Original tests](BASELINE.md) · [Chronology](LOG.md) · [Sources](SOURCES.md) · [Provisional review](REVIEW.md)

## Open the studio

Run `node tools/motion/build.mjs tests/out/motion/site` from `top-speed-ultra`. Serve the single file `tests/out/motion/site/index.html` and visit it in the phone browser. It runs as a separate viewer. It uses the source at build time, so rebuild to check another revision. The compiled HTML is a review artifact and is outside the game download.

Choose a person, action, camera, step rate and playback rate. Pause and press Step to advance exactly one simulation tick. Each floor interval is 10 cm. The speed slider selects a straight path to test different paces. Turn on the skeleton or contact dots to check where a foot takes weight. The studio uses level-one bodies. It cannot show every effect added by a venue, an actual device's performance, or differences in crowd update frequency.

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
