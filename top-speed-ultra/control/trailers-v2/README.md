# OC Ultra • Trailers v2

Staged in OC Ultra at Ultra quality on the game build from `4ba9c12b`. Each master is H.264 at 30 fps with 48 kHz stereo AAC. Measurements below are from the encoded files.

| Film | Picture | Length | MB | LUFS-I | dBTP | Stills |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| [After Dark](T1-after-dark.mp4) | 1920 × 1080 | 32 s | 36.98 | −14.13 | −2.21 | [Sheet](T1-after-dark.sheet.jpg) · [Cover](T1-after-dark.thumb.jpg) |
| [After Dark, portrait](T1-after-dark-vertical.mp4) | 1080 × 1920 | 32 s | 36.62 | −14.13 | −2.21 | [Sheet](T1-after-dark-vertical.sheet.jpg) · [Cover](T1-after-dark-vertical.thumb.jpg) |
| [Heat 5](T2-heat-5.mp4) | 1080 × 1920 | 21 s | 24.78 | −14.01 | −2.43 | [Sheet](T2-heat-5.sheet.jpg) · [Cover](T2-heat-5.thumb.jpg) |
| [Friday Night in OC](T3-friday-night.mp4) | 1080 × 1920 | 24 s | 27.02 | −14.07 | −2.18 | [Sheet](T3-friday-night.sheet.jpg) · [Cover](T3-friday-night.thumb.jpg) |

[Captions and YouTube copy](social.md) · [Sound sources and cues](SOUNDS.md) · [Graded pilots](pilots/)

- **[After Dark](night-plan.md)** follows one pulse of red from the Rovente’s rear arrows through copper sunset to neon Anaheim. The door at Vega & Vinnie’s cues a cut to black. The whole street returns at 21.60 s. Portrait has its own lenses and camera paths.
- **[Heat 5](heat-plan.md)** turns one patrol into a seven-car trap. Warm sun gives way to a rain-soaked searchlight, the SWAT wall slides past from 13.5 s under the shouted radio call, then the jets arrive at 16 s. The HEAT caption grows and reddens with each level. Test the first second with [A · tail](openings/Heat-5-A.mp4), [B · truck](openings/Heat-5-B.mp4) or [C · beam](openings/Heat-5-C.mp4). Keep the master audio. Only A, the master opening, joins the end seamlessly on consecutive source frames 14 and 15.
- **[Friday Night in OC](friday-plan.md)** gives Chad a warm spotlight and a packed bar. The cheer belongs to the TV goal at 11.20 s, frame 336. Police lights set up the second photo request, delivered by caption and a shutter sound. There’s no police pose or voice-over.

## Editorial review

Subjective scores out of ten. Both After Dark edits are scored against the December 23 wide cut. The other comparisons use the [December 23 vertical cuts](../trailers-three-2026-12-23/).

| Cut | Hook | Story | Camera | Light | Energy | Sound | Ending | Weakest moment |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| After Dark · old | 4 | 5 | 7 | 8 | 6 | 8 | 6 | 14–16 s · another empty centreline at the musical peak |
| Wide | 9 | 8 | 9 | 9 | 8 | 9 | 9 | 24.8 s · the jump from street to showroom is abrupt |
| Portrait | 9 | 8 | 8 | 9 | 8 | 9 | 9 | 24.8–27.2 s · the showroom’s bright ring draws the eye away from the dark doors |
| Heat 5 · old | 7 | 6 | 5 | 5 | 7 | 7 | 6 | 18 s · the phone menu interrupts the jet pass |
| Heat 5 · new | 8 | 8 | 9 | 8 | 9 | 8 | 9 | 1–2.5 s · the single patrol is the least dynamic angle |
| Friday · old | 4 | 6 | 5 | 4 | 5 | 7 | 7 | 18.5–20.5 s · dance dialogue stalls the night |
| Friday · new | 8 | 9 | 8 | 8 | 8 | 9 | 9 | 15.5–17 s · the wide walk to the car looks brighter than the adjoining shots |

## Checks and limits

- Reviewed the full mixes against sampled video, checked sequences of every frame silently at reduced size and inspected phone-size samples. No real-time playback or physical handset test. Automated checks covered stream format, running time, loudness, motion and black frames. The 24-frame blackout in After Dark is intentional.
- Native 1080p throughout. A 4K pass was impractical on the software renderer. Wet streets still show fine dark dashes in some reflections. The revised wheel move tilts away from the worst patches. The live reflection probe sometimes blackened the cars, so those cameras use the game’s sky reflection. Running lights stay lit with the beams down, so exposure rises with the beam.
- Trimmed a held garage start and two cleared frames after venue time skips. Both butterfly doors open in the game’s garage. All five chase takes passed movement checks. No changes to the game.

## Heat 5, v3 (December 27)

- All takes redrawn on SwiftShader (leave `TRAILER_ANGLE` unset for this film). All six takes pass `checkHeatTrace`. The table row above is the v3 encode; the scores under Editorial review are for the v2 cut.
- `v2-h5-wall` is staged on a build of the live game (`claude/pursuit-one`). Point `TRAILER_LIVE_BUILD` at that build's `dist` folder.
- The rain take raises the wet road's lowest roughness to 0.66 for the camera only; without it the wheel paths mirror the black sky as dark dashes.
- Reviewed as stills: a sheet at 4 frames a second and both sides of every cut. Not every frame was viewed, and it was not played in real time or listened to.

## Rebuild

From `top-speed-ultra/`, use the project dependencies, Playwright Chromium, FFmpeg with x264, ffprobe and Python with NumPy, SciPy, Pillow, fontTools and Brotli. This Linux shoot used Mesa for driving and SwiftShader on foot. If needed, set `TRAILER_CHROME` to the Chromium executable. Keep the same build for every stage. Rolls and roughs are cached under `tests/out/trailers-v2/`.

```sh
npm run build
node tools/trailer/v2-edl.mjs
export EGL_PLATFORM=surfaceless LIBGL_ALWAYS_SOFTWARE=1 TRAILER_ANGLE=gl-egl TRAILER_WALK_ANGLE=swiftshader
python3 control/trailers-v2/edit.py pilots
python3 control/trailers-v2/edit.py rough
python3 control/trailers-v2/edit.py final --edit-only
python3 control/trailers-v2/edit.py openings --edit-only
```
