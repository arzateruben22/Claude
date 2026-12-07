# The trailer, updated (2026-12-07)

The owner's own 25 s cut (`owner-refs/video/trailer-2026-12-06/owner-trailer-update.mp4`) with its middle re-shot on
today's build and his music (`owner-refs/audio/trailer-2026-12-06/Midnight_Runout_2026-12-07T044630.mp4`) in place
of the old sound. Brief: `owner-refs/briefs/trailer-update-2026-12-06.md` (its last table is the cut).

- **The file:** `oc-ultra-trailer.mp4` (not cut yet: the shots are still being captured).
- **Footage:** every new frame is the game rendering itself (headless Chromium, SwiftShader), build
  `claude/pursuit-one` e8a3a254 (7b9dc000 plus the handoff note), `dist/top-speed-ultra.html`, Ultra, 1920x1080,
  30 fps, adaptive quality off, the game's own cameras. The lower thirds and the cut are edit graphics.
- **Kept as the owner made them:** his frames 0-119 (the wheel opening) and his end card (his frames 660-749, then his
  last frame held to 25.0 s).

## Where the cuts land (the music, measured)

The music's audio is 25.003 s (the download's container is 29.4 s with its picture). Its hats tick every 0.125 s; the
low band's onsets (20-120 Hz), folded over a half-second beat from 2 s to 16 s, peak 5 ms after every half second, so
the beats sit at x.005 and x.505 s (the brief's 120.2 BPM; the fold fits 120.0). Each cut is the beat nearest the
brief's time, rounded to a frame:

| Cut | Beat (s) | Low-band onset found there (s) | Frame |
|---|---|---|---|
| into the Real 405 | 4.005 | 4.001 | 120 |
| into the garage stage | 6.005 | 6.009 | 180 |
| into the seat | 9.505 | 9.511 | 285 |
| into the Vela E chase | 12.005 | 12.026 (weak; the grid 12.008) | 360 |
| into the drift | 14.005 | 14.011 | 420 |
| into the Rovente (the break) | 16.005 | 16.059 (weak; the grid 16.008) | 480 |
| into the tail bar (the big hit) | 18.005 | 18.004 (the strongest onset in the track) | 540 |
| into the end card | 20.005 | none (the ring-out; the grid 20.008) | 600 |

Loudness (0.5 s means): the groove -24 to -26 dB; 16.0 s -31, 17.0 s -39 (the break), 18.0 s -18 (the hit), 20 s -29,
22 s -42.5, 24 s -67, 24.5 s -87.

## Status (2026-12-07 ~12:57 AM PT)

Shooting. Captured and checked: the tail bar (u7-tail), the Real 405 (u1-405), the garage stage (u2-stage). Still to
shoot: the seat (u3-seat), the Vela E chase (u4-chase), the drift (u5-drift), the Rovente (u6-rovente). Each finished
shot's capture log goes in `captures/` as it lands.
