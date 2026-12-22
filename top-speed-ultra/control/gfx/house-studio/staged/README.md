# Get out and Drive at 375 px

Ultra graphics sold separately. Included with the Founder Edition. Internal test captures from frozen build f1324094. The two runs used isolated Chromium on three CPU cores with SwiftShader. Each strip follows the crossing out and the return below the blue line. Unused cells on a short row are navy.

Over 294 frames the two runs had no held or repeated frames, covers, blackouts or fades. Both commands exited 1. Every callback and tap passed the 250 ms limit. Raw display gaps exceeded it. The synchronous pixel read waits for the software renderer and remains included in the raw gap. These numbers cannot establish iPhone performance.

Peak times in milliseconds, out / back. Each column reports its own maximum.

| Preset and site | Tap | Frames | Callbacks | Display gap | Pixel read | Minimum traffic |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Retro Low · [Diamond Boulevard](lot57-strip.jpg) | 1.1 | 25 / 24 | 69.7 / 40.5 | 2283.3 / 3483.2 | 2206.7 / 3473.3 | 31 |
| Retro Low · [Vega & Vinnie’s](stoppage-strip.jpg) | 1.4 | 25 / 24 | 64.0 / 44.4 | 1966.6 / 1749.9 | 1898.5 / 1715.5 | 32 |
| Retro Low · [Orangewood Studio](studio-strip.jpg) | 1.1 | 25 / 24 | 34.0 / 149.2 | 1649.9 / 1816.6 | 1615.7 / 1809.7 | 32 |
| Ultra · [Diamond Boulevard](lot57-ultra-strip.jpg) | 1.1 | 25 / 24 | 94.3 / 74.5 | 9482.9 / 10183.0 | 9373.9 / 10167.1 | 31 |
| Ultra · [Vega & Vinnie’s](stoppage-ultra-strip.jpg) | 1.5 | 25 / 24 | 155.9 / 119.4 | 7916.2 / 4199.8 | 7752.7 / 4162.3 | 32 |
| Ultra · [Orangewood Studio](studio-ultra-strip.jpg) | 1.3 | 25 / 24 | 175.1 / 49.1 | 12349.5 / 5033.1 | 12156.1 / 5013.8 | 32 |

Run `node tests/anaheim-park.mjs <frozen-game> --staged --quality=low --style=retro` and `node tests/anaheim-park.mjs <frozen-game> --staged --quality=ultra` with distinct `PARK_OUT` paths.
