# OC Ultra • second shoot

**Production checkpoint.** The cloud render machine disconnected on the opening camera test. The camera files, shot lists, sound scripts, [copy](social.md) and edit decisions are here. No finished pilot, rough or release film has been verified. The comparison scores and weakest-shot picks are pending a full picture and sound review.

| Film | Cut | Story and look |
| --- | --- | --- |
| [After Dark](night-plan.md) | 32 s • 16∶9 and 9∶16 | A touch of the brakes wakes the city. Start on a single red blade against wet black, grow through copper sunset to the full width of the neon street, cut the power and bring it back in one beat. The portrait camera runs its own track. |
| [Heat 5](heat-plan.md) | 21 s • 9∶16 | A single patrol becomes a seven-car trap. Crimson stays in sight against steel shadows. The last half second joins directly to the opening shot. The truck slit and the helicopter beam are alternative hooks. |
| [Friday Night in OC](friday-plan.md) | 24 s • 9∶16 | Chad takes credit for a goal in a bar. Shoot his embarrassment like a thriller. Hold the amber light until a siren turns the room’s photo gag into a chase. |

## Camera and edit

Work from `top-speed-ultra/` on this branch. Use Node, the project dependencies, Playwright Chromium, Python 3 with NumPy, SciPy, Pillow, fontTools and Brotli, and FFmpeg with x264, AAC and ffprobe. Keep room for the JPEG sequences under `tests/out/trailers-v2/`. Keep the same frozen build through review. Each camera roll is keyed to the HTML and capture sources.

```sh
npm run build
node tools/trailer/v2-edl.mjs
python3 control/trailers-v2/edit.py pilots
```

Watch and commit the three graded, scored tests in `pilots/` before proceeding. Inspect every pickup in both the full and phone-size edits, muted and with the [sound mix](SOUNDS.md). Retake occluded faces, missing lamps, clipping, sudden changes of detail, bad eyelines or distracting text. Reject every sponsor board and menu. The edit commands never substitute a placeholder for missing footage.

```sh
python3 control/trailers-v2/edit.py rough
# Example after camera review
python3 control/trailers-v2/edit.py rough --films T1V --reshoot night-blade-v
python3 control/trailers-v2/edit.py final --edit-only
python3 control/trailers-v2/edit.py openings --edit-only
```

Roughs go to `tests/out/trailers-v2/rough/`. Final encoding targets 1080p at 30 fps and checks stream format, length, size and decoded loudness before promoting a working file. Each master gets a half-second contact sheet and a clean thumbnail. Inspect the first and last frame together on Heat 5. Score hook, story, camera, light, energy, sound and ending against the previous three cuts after viewing the final encodes.

## Evidence so far

The JS camera sources and the edit plan were evaluated in V8. The 34 definitions map to 960 frames per After Dark format, 630 for Heat 5 and 720 for Friday. The five synthetic traffic checks each caught an injected stationary police unit. A separate check used the game’s schedule seed and week 51 Friday fixtures and a simulated camera clock. The second HBL goal is at 21:07:26.909 in the 21:00 game. The shot checks the actual match, score and channel at local frame 81, film frame 336. These are timing checks only. The on-screen picture and crowd still need verification.

The previous cuts were reviewed in sampled frames and contact sheets. Full playback, the new camera runs, Python mix and encoding, actual audio measurements, a revised visual comparison and final delivery remain open.
