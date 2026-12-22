# Get out and Drive at 375 px

Ultra graphics sold separately. Included with the Founder Edition. Internal test captures from frozen build 3c74d98d. The two runs used isolated Chromium on three CPU cores with SwiftShader. Each strip follows the crossing out and the return below the blue line. Unused cells on a short row are navy.

Over 196 frames the two runs had no held or repeated frames, covers, blackouts or fades. Both commands exited 1. Every callback and tap passed the 250 ms limit. Raw display gaps exceeded it. The synchronous pixel read waits for the software renderer and remains included in the raw gap. These numbers cannot establish iPhone performance.

Peak times in milliseconds, out / back. Each column reports its own maximum.

| Preset and site | Tap | Frames | Callbacks | Display gap | Pixel read | Minimum traffic |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Retro Low · [Diamond Boulevard](lot57-strip.jpg) | 3.2 | 25 / 24 | 63.6 / 34.0 | 2116.6 / 3749.8 | 2058.3 / 3729.7 | 31 |
| Retro Low · [Vega & Vinnie’s](stoppage-strip.jpg) | 4.5 | 25 / 24 | 53.9 / 31.9 | 1516.6 / 1216.6 | 1465.4 / 1202.7 | 31 |
| Ultra · [Diamond Boulevard](lot57-ultra-strip.jpg) | 4.9 | 25 / 24 | 205.5 / 91.6 | 10316.3 / 13549.4 | 10103.1 / 13514.1 | 31 |
| Ultra · [Vega & Vinnie’s](stoppage-ultra-strip.jpg) | 6.4 | 25 / 24 | 164.0 / 81.4 | 8333.1 / 5266.5 | 8180.0 / 5159.6 | 31 |

Run `node tests/anaheim-park.mjs <frozen-game> --staged --quality=low --style=retro` and `node tests/anaheim-park.mjs <frozen-game> --staged --quality=ultra` with distinct `PARK_OUT` paths.
