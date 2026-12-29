# The app build's phone budget (A16)

Measured 2026-12-07 (PT) with `node tests/phone-budget.mjs <app build>` on the iPhone app build (`npm run build:ios`,
frozen copy). Test browser: headless Chromium with SwiftShader, at 393 x 852 with touch and a device pixel ratio of 3.
The game picked its own phone defaults (graphics Low, retro style, pixel ratio capped at 2).

**These are measurements only.** Nothing in the game's graphics was changed for this file.

**What the numbers are and are not.** They show the budget's shape, so the cuts below can be chosen. They are not an
iPhone's memory report:
- Safari's JavaScriptCore keeps a different heap from Chromium's V8.
- An iPhone's GPU shares memory with everything else, and iOS counts the WebView's memory in its own way.
- The GPU numbers come from `tests/gpu-mem.mjs`, a model that adds up what WebGL was asked to allocate. It is not a
  driver reading.

The first real check is the oldest iPhone the owner wants to support, in Xcode's memory gauge (see
`ios-app/README.md`).

## The file

`top-speed-ultra.html` (the app build) is **10.4 MB**.

| Part | Size in the file | Size decoded |
|---|---|---|
| Script that loads at start: the game's code and the road network | 4.27 MB | — |
| Within that, `src/data/oc-network.json` | about 2.2 MB | — |
| Chunks loaded when needed: Pursuit, the retro look, the radio and so on | 5.66 MB | — |
| Within the chunks, the two Pursuit music tracks (m4a, as base64) | 3.8 MB | 2.8 MB |
| Styles | 0.25 MB | — |
| Self-hosted fonts (12 woff2) | 0.24 MB | 0.2 MB |
| Images (17 webp, 1 png) | 0.6 MB | 0.4 MB |

Beside the file, since 2026-12-28: `www/film/`, the menu's film, 40 animated pictures, **26.7 MB** in all (28,025,330 bytes; 3.0 to
3.75 MB a car, eight cars; it was 23.6 MB before the paint's window was made exact enough, the same evening). None of it is in the
page: the page itself grew by 6,523 bytes of code (measured on the web one-file build, 22,268,832 to 22,275,355 bytes), and nothing
of the film is read before the menu is up (`tests/home-street.mjs`). One shot (0.3 to 1.0 MB) is held as a picture at a time and at
most two cars' files are kept (about 7.5 MB). **Not measured on an iPhone:** what Safari holds
while an animated WebP plays, and whether it plays once and from its first frame as Chromium does. Measure it in Xcode's memory
gauge with the rest; if it costs too much, take the film out of the app by not copying `www/film/` (the menu then keeps its still).

## At the menu, after boot

| Measure | Value |
|---|---|
| JS heap after a forced GC | 90.4 MB used (158.5 MB reserved) |
| Decoded audio | none |
| three.js | 325 geometries, 63 textures, 404 draw calls, 563k triangles |
| GPU memory (model), total | **110.5 MB** (peak 123.7 MB) |
| GPU memory, textures | 75.9 MB |
| GPU memory, buffers | 12.3 MB |
| GPU memory, render targets | 7 MB |
| GPU memory, drawing buffer | 15.3 MB (786 x 1704) |

The largest GPU items:
- 6 textures of 1024 x 512, sRGB with mipmaps: 16 MB.
- 2 textures of 768 x 1024, RGBA16F: 12 MB.
- 8 textures of 512 x 512, sRGB with mipmaps: 10.7 MB.
- 1 full-screen target of 786 x 1704, RGBA16F: 10.2 MB.
- 2 textures of 512 x 1024, sRGB with mipmaps: 5.3 MB.
- 1 full-screen texture of 786 x 1704, depth, with mipmaps: 5.1 MB.

Boot to the menu took 33 s here. That is software rendering on a heavily loaded shared machine, not a phone's time.

## In a Pursuit run, music playing

This was measured about 8 s after the music's two tracks had been decoded.

| Measure | Value | Added since the menu |
|---|---|---|
| JS heap after a forced GC | 164.6 MB used (232.8 MB reserved) | **+74.2 MB** |
| Decoded audio | 2 buffers, 238 s, **58.1 MB** (float32, stereo) | +58.1 MB |
| three.js | 504 geometries, 91 textures, 379 draw calls, 804k triangles | |
| GPU memory (model) | 129.4 MB (peak 140.2 MB); textures 91.2 MB, buffers 15.9 MB | +18.9 MB |

The new GPU item in the run is 14 textures of 1024 x 128 with mipmaps, 9.3 MB.

**Rough total in a Pursuit run:** about 165 MB of JS heap, 58 MB of decoded audio and 130 MB on the GPU, so about
**350 MB**. On top of that comes the WebView's own overhead, which this test can't see.

No page errors were seen during the measurement.

## Cuts, ranked by what they save for what they risk

None of these has been made. Each would need its own change, test run and owner sign-off.

1. **Stream the Pursuit music instead of decoding it whole.** This saves about 58 MB.
   - Today, `decodeAudioData` turns two 119 s tracks into 58 MB of float samples, and both stay in memory for the run.
   - Playing them through an `<audio>` element, routed into Web Audio with `MediaElementAudioSourceNode` where the
     mix needs it, keeps them compressed (2.8 MB).
   - A smaller step is to decode only the track that is playing, which saves about 29 MB.
   - Risk: the music's seamless loop and crossfade timing need rechecking.
2. **Ship the music as files beside the page in the app, not as base64 inside the script.** This takes 3.8 MB out of
   the file and saves the parse-time string copies.
   - Capacitor serves `www/` from the device, so the app can load `./shadow-briefing.m4a` directly.
   - This is a build-only change for the app; the web's single file would stay as it is.
3. **Find out what makes up Pursuit's +74 MB of JS heap.** This needs a heap snapshot; it is not a cut yet.
   - Likely candidates are the Pursuit chunk's own data, its traffic and police, and the base64 music strings (item
     2), but this test did not break the number down.
   - A heap snapshot of a Pursuit run, taken in Safari's Web Inspector on a phone, would show what it is.
4. **The road network, 2.2 MB of JSON parsed at start.**
   - Shipping it as a separate file, or in a compact binary form, would cut both the parse time and the parsed
     objects' heap.
   - It is also a data pipeline change (`tools/oc-network/`), so it carries more risk than items 1 and 2.
5. **Half-float render targets.**
   - Three RGBA16F items (2 x 768 x 1024, plus the full-screen 786 x 1704 target) take 22 MB.
   - Where the look allows, 8-bit targets would halve that.
   - This is a rendering change (`src/game/render`), so it is out of this brief's scope and needs the owner's look
     check.
6. **The drawing buffer's pixel ratio.**
   - On Low the game already caps it at 2 on a 3x phone.
   - 1.5 would save about 7 MB of drawing buffer and more in the full-screen targets that follow its size.
   - The cost is visible sharpness, so it is the owner's call.
7. **Texture atlases.** About 34 MB sits in texture sets of 1024 x 512 and 512 x 512. Lower mip levels or smaller
   sources on Low would cut part of it. This is graphics work; it is listed for completeness only.

## How to rerun

```
npm run build:ios
cp dist/top-speed-ultra.html <scratch>/app.html
node tests/phone-budget.mjs <scratch>/app.html
```

Add `--graphics=high` to try another preset.

## Physical device pass · December 13, 2026 PT

The Debug shell has an optional local sampler. The owner can run it from Xcode on the oldest target iPhone. It is compiled out of Release builds. It prints compact `OC_DEVICE` lines to the Xcode console, with no network transmission, device identifiers, player names, locations, screenshots or stored log files. It uses the game's existing frame statistics and a five-second timer. It stops when the scene becomes inactive and restores the previous battery-monitoring setting.

1. Follow the [shell setup](README.md) through running locally on a phone. Use the Debug configuration. In **Product → Scheme → Edit Scheme → Run → Arguments** add `-OCDeviceTrace` as a launch argument. Keep a separate matched baseline without the flag.
2. Record iOS and device model, display brightness, audio level, Low Power Mode and the selected car in your local notes. Start cool at the same battery range for each run. For a battery comparison use wireless debugging, unplug the phone and keep the screen awake. A plugged-in run cannot establish discharge. Use the same route, settings and duration twice.
3. Start on Retro Low. Repeat the phone test's two Low → Ultra → Low cycles while driving, holding each preset at least 30 seconds. Repeat in Anaheim near South Olive Street with traffic. Check a High drive on both CA-241 directions and I-5 near CA-55, then a full Pursuit with music. For a sustained test drive for 15 minutes under the same conditions on both builds. Stop early on a temperature warning, a crash or critical thermal state.
4. Background the app once to close the last session. Copy just the `OC_DEVICE` console lines into an ignored file under `tests/out/`. From the game directory, run `node ios-app/scripts/device-report.mjs tests/out/device.log`. A session without a stop is marked incomplete. Each return to the app begins a new session. Remove the launch argument when finished.
5. Confirm the same scenes in a separate Release profiling run with Instruments. Review the app **and** WebKit WebContent and GPU processes, device memory pressure, energy use, frame pacing and reloads during quality switches. The Debug sampler's Mach footprint covers only the host process. The 350 MB test threshold belongs to the WebGL allocation model and cannot be applied to this process reading.

The report separates scene, mode and graphics preset. Menu and paused frames are excluded from driving statistics. The p95 is over sampled frame intervals. Use Instruments for every-frame timing and GPU stalls. Thermal values are iOS states (nominal, fair, serious, critical), not temperature in degrees. Battery values are whole percentage points. A null change means no reliable unplugged interval. Short runs and unchanged levels cannot establish battery life. Hardware readings have not been collected here.

`node tests/ios-device.mjs ios-app/www/index.html` checks the opt-in guards, synthetic session parsing and the WebView's read-only sampling expression on the built HTML in Chromium. It does not invoke UIKit or the Mach APIs.
