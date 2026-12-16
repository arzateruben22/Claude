# Vega & Vinnie’s crowd

The patio, bar, bartender and TV players share the driver’s blocky style. The title and loading progress remain live. Low and HD use a 30,598-byte WebP, down from 32,322 bytes at the same 480 × 720 size. Ultra uses a 271,398-byte 1024 × 1536 WebP. Decoded at four bytes per pixel, the illustration is 1.32 MiB on Low and HD and 6 MiB on Ultra. Both assets are inline. The screen adds no WebGL draws or new stops when moving from the car to the venue.

| Viewport | Level | Original | Revised |
| --- | --- | --- | --- |
| 375 × 812 | HD, 42% | [Before](375-before.jpg) | [After](375-after.jpg) |
| 812 × 375 | Low, 60% | [Before](low-812-before.jpg) | [After](low-812-after.jpg) |
| 375 × 812 | Ultra, 60% | [Before](ultra-375-before.jpg) | [After](ultra-375-after.jpg) |
| 1440 × 810 | Ultra, 60% | [Before](ultra-1440-before.jpg) | [After](ultra-1440-after.jpg) |

Run `npx vite build --config src/onfoot/vite.sportsbar.config.ts`, then `LOADING_UHD=1 node tests/venue-loading.mjs`. The optional PNG in `tests/out/loading/` renders the actual 60% stage at 2160 × 3840, with the UI at output resolution and the Ultra illustration scaled to fit. The paired proofs use JPEG quality 80. Browser captures use Playwright Chromium with SwiftShader.

## Verification

The game and standalone bar both built before and after. The previous loading test passed 4/4 on `d9dcf98d`. The expanded check passed all 12 layouts there and correctly failed the Ultra resolution check at 480 × 720. The revised build passed all 12 layouts, preset dimensions and the UHD export. The largest paired JPEG is 142,950 bytes. The driving file grew by 359,650 bytes and the standalone bar by 359,617 bytes. These are file sizes. No device memory or frame-time result is inferred.

[Open the 2160 × 3840 loading screen](../../../owner-refs/images/vv-loading-2026-12-15/vega-and-vinnies-uhd.webp)
