# iPhone device checks · December 13, 2026 Pacific

The iPhone tasks now have an opt-in sampler, a console report and a local file share sheet. These measurements cover the shell and JavaScript in this checkout. No iPhone, Apple SDK or Xcode was available. The outstanding native procedures are in [PERF.md](../../../../ios-app/PERF.md#physical-device-pass--december-13-2026-pt) and [the shell README](../../../../ios-app/README.md#device-tracing-and-native-file-sharing).

## Frozen builds

Baseline `2fdea01`, sampler `1d39bc8`, share adapter `bdaf99e`, returning-player fixture `cf6068f`. Each HTML file came from a separate production build copied aside before rebuilding. See [hashes and target membership](artifacts.json). The device recorder is Swift behind both `#if DEBUG` and the `-OCDeviceTrace` launch argument. It has no release code path or network transport.

| Result | Before | After |
| --- | ---: | ---: |
| Web HTML | 13,547,002 bytes | 13,547,003 bytes |
| iOS HTML | 13,565,282 bytes | 13,565,518 bytes |
| App shell checks | 20/20 | 20/20 |
| Web Share adapter checks | 4/4 | 4/4 |
| Native message sent with 88,356-byte PNG fixture | 0 | 1 |
| Synthetic download clicks in that iOS fixture | 1 | 0 |

The original WKWebView path claimed the export was saved after clicking an anchor. That click alone gives no confirmation on iOS. The same fixture now delivers exactly the PNG bytes to an emulated WebKit recipient and returns shared on confirmation. Only the revised app HTML carries its handler name. Unsupported devices report an error when Web Share is also unavailable. The web builds retain the ordinary browser fallback.

## What ran

From the game directory, install the iOS shell's pinned packages with `npm ci --prefix ios-app`. Keep each web build with `npm run build` and each app build with `npm run build:ios` in the directories below. Copy the iOS build last. The local test tree lives under `tests/out/crew/dynamics/top-speed-ultra/tests/out/followup` in the main checkout.

```sh
z=tests/out/followup
d=control/gfx/followup-2026-12-13/device
node ios-app/scripts/copy-web.mjs --no-build
node ios-app/scripts/check-shell.mjs
(cd ios-app && ./node_modules/.bin/cap sync ios)
node "$d/artifacts.mjs" "$z"/{base,ios-before,web-after,ios-after}/top-speed-ultra.html
node "$d/compare-share.mjs"
node tests/share-files.mjs
node tests/ios-share.mjs
node tests/ios-device.mjs "$z/ios-before/top-speed-ultra.html"
node tests/ios-device.mjs "$z/ios-after/top-speed-ultra.html"
```

- The Capacitor sync succeeded. The app's copied index matched the revised iOS HTML byte for byte. The Xcode project's Sources phase includes the scene delegate and the file handler once each.
- Playwright Chromium used headless SwiftShader. All 13 iOS adapter outcomes passed, including four PNG checks, one JSON message, three invalid requests, cancellation, native failure, an unexpected reply, fallback to Web Share and unsupported sharing. There were zero downloads and zero page errors. No content was sent externally.
- In the first browser exercise the empty app profile showed its tracking prompt. The Free Drive click timed out in 600 seconds. Using the same returning-player, tracking-unavailable profile as `tests/app-build.mjs`, both builds passed 3/3 checks. The sampler read the menu, Retro Free Drive and pause. No tracking prompt or game behavior was changed in the builds. See [diagnostic output](checks.txt).
- Synthetic trace fixtures covered foreground sessions, charging, missing battery and frame readings, paused gameplay, thermal peaks, app footprint, partial sessions and malformed records. The diagnostic records the host process only. Check WebKit and GPU processes separately in Instruments. Samples come from the existing game counters every five seconds. They cannot establish a complete frame-time distribution.
- The Swift grammar checker initially flagged the conditional directives inside the class. Checking the Debug and Release expansions separately and the share file produced zero syntax errors. This check does not type-check Apple framework calls. Real share-sheet presentation, cancellation, file availability, battery drain, heat and memory still need a signed device run.
