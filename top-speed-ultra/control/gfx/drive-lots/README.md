# Anaheim by car and on foot · December 16, 2026, 5:09 PM Pacific

Low and High sheets show rolling navigation above the two venues. Each cyan line divides Get out from Drive back. The direct strips show Drive after opening a venue link. The two Ultra strips cover the taproom only. JPEG quality 80, headless Chromium with SwiftShader and Moderate traffic. These are software estimates with synchronous canvas reads on a shared CPU.

| Preset and width | Venue | Observed ticks | Cars moving while parked | Min traffic | Out / back frames | Longest gaps out / back (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Low 375 | Taproom | 136 | 19 | 32 | 24 / 24 | 24582.3 / 14882.7 |
| Low 375 | Cantina | 120 | 15 | 31 | 24 / 23 | 15232.8 / 8549.6 |
| Low 1440 | Taproom | 128 | 19 | 32 | 24 / 23 | 20165.9 / 36381.8 |
| Low 1440 | Cantina | 119 | 13 | 31 | 24 / 23 | 17765.9 / 19266.0 |
| High 375 | Taproom | 117 | 19 | 32 | 24 / 23 | 19815.8 / 28598.9 |
| High 375 | Cantina | 136 | 18 | 32 | 24 / 23 | 49598.0 / 13499.5 |
| High 1440 | Taproom | 116 | 19 | 32 | 24 / 23 | 29465.4 / 53514.6 |
| High 1440 | Cantina | 134 | 2 | 32 | 24 / 23 | 31215.5 / 22232.5 |
| Ultra 375 | Taproom | 112 | 19 | 32 | 24 / 23 | 33115.4 / 22065.8 |
| Ultra 1440 | Taproom | 111 | 19 | 32 | 24 / 23 | 53731.2 / 73847.0 |

All ten recorded round trips reported zero holds, repeats, covers, visible loading UI, veils or forbidden movements. The four completed Low and High runs **failed** the 250 ms limit. Low stopped at the first timing assertion after both trips. The test now checks timing last so it can also exercise the other return cameras. Ultra reached Park at the cantina in both widths, with the taproom already over budget. No Ultra suite pass claimed.

After a normal build run the commands below. Use low with retro, high and ultra with standard. Omit --wide for 375. Set PARK_OUT to a distinct path per run.

```sh
node tests/transitions.mjs dist/top-speed-ultra.html --quality=high --style=standard --wide
node tests/anaheim-park.mjs dist/top-speed-ultra.html --staged --quality=high --style=standard --wide
node tests/venue-direct.mjs dist/top-speed-ultra.html --wide
node tests/vv-title.mjs dist/top-speed-ultra.html
npm test -- --only=venues
```

Low and High navigation passed at both widths with 32 cars each. The High retry distinguishes the end of the two requested menu starts from gameplay. The first run counted four ticks of the menu exit. All six direct checks passed after resolving the initial cockpit pose, including both expired-pass choices. The four direct returns had 92 frames with no holds, covers or fades. Title checks passed 14/14. The venue group passed 19/19.
