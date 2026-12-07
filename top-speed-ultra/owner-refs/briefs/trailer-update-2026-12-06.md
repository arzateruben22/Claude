# The trailer, updated to the current game (2026-12-06)

The owner, ~8:18 PM PT: "Also here's an updated trailer, I really like the beginning but fix anything with our new
update added and graphics etc", then "Lmk if level labs can help with this" (ElevenLabs).

Source: `owner-refs/video/trailer-2026-12-06/owner-trailer-update.mp4` (25.0 s, 1920x1080, 30 fps, H.264 + AAC 48 kHz
stereo, sound from start to end; tagged "OC Ultra | Top Speed — Cinematic Trailer"). It is the owner's edit built on
our 2026-11-25 footage (`claude/trailer`: `control/trailer/TRAILER_PLAN.md`, `tools/trailer/` capture, drift search
and cut scripts). Contact sheets at 2 frames a second: `contact-0-12s.jpg`, `contact-12-25s.jpg` beside the video.

## The owner's cut, shot by shot (cut times measured with ffmpeg's scene detection; ~ = to confirm frame-exact)

| In–out (s) | What is in it now | Update |
|---|---|---|
| 0.0–4.0 | The OC Hypercar's wheel turning, close on the garage stage, blue calipers; a black flash at ~2.5 | **Keep exactly** ("I really like the beginning") |
| 4.0–6.0 | Drone/chase behind the OC Hypercar on an empty I-405; lower third "THE REAL 405 — Orange County / Built from open map data" | Re-shoot on today's freeways (passes 1–3 since 11-25: the flat houses and blocky trees are gone or better); same move; same lower third |
| 6.0–9.5 | The OC Hypercar on the old reveal turntable | Re-shoot on today's garage stage (tiled fine render, fog, reflection panels) |
| 9.5–12.0 | Driver's seat in the Rossini GT, the old realistic hands with a watch | Re-shoot after the blocky hands land; proposed in the OC Hypercar to show the new wheel (the owner's render, carbon flat bottom), the cluster digits and the hood from the seat |
| 12.0–14.0 | Chase behind the Vela E (Electric Blue), HUD on | Re-shoot with today's HUD and the Vela E's new lamps |
| 14.0–~16.8 | The Tempesta (Track Yellow) drifting at sunrise/sunset under the Jeffrey Rd gantry; lower third "SUNRISE TO MIDNIGHT — Five cars. One coast. Your pace." A faint ring near the car is the game's sun lens-flare ghost (it reads like a touch joystick) | **"Six cars"** (the Rovente makes six); re-shoot the searched drift (`drift-search.mjs`); remove the ring (fix the flare ghost in the game, or frame the sun out) |
| ~16.8–~20.5 | The Rossini GT at night, headlights, red tail lights | Re-shoot; proposed: the Rovente (Rovente Crimson) to show the newest car, its metal mesh rear grille and tail |
| ~20.5–~22.0 | The OC Hypercar's tail light close-up at night | Re-shoot on today's stage/car |
| ~22.0–25.0 | End card: the OC ULTRA lockup, TOP SPEED, "COMING SOON", "Google Play / App Store" | **Keep** (the owner's line) |

## How

- **Build:** `claude/pursuit-one` after the blocky driving hands and the OC Hypercar hood merge (the cockpit shot needs
  both); one build for every shot.
- **Capture:** reuse `tools/trailer/` from `claude/trailer` (seeded, frame-exact, Ultra, 1920x1080, 30 fps; settle
  frames before recording). Each new shot cut to the owner's frame counts so the sound's hits land where they do now.
- **Edit:** the owner's audio track kept as it is; the first 4.0 s and the end card are the owner's own frames; the
  lower thirds re-set in the same type and place, with "Six cars". H.264 High, yuv420p, CRF 18, faststart, AAC.
- **Honest claims:** real in-game footage only, as before.
- **Proof:** a before/after contact sheet per replaced shot to the owner; at most one re-shoot round.

## ElevenLabs (the owner's question)

It helps with the sound, not the picture: sound effects (engine revs, a whoosh on each cut, tyre squeal on the drift,
the LED wake), an original music track, and a short voiceover with a stock or designed voice (not a real person's
cloned voice). Simplest: the owner makes the sounds on elevenlabs.io and sends the files. Or the owner adds an
ElevenLabs API key through the environment's secure key form (never in chat) and the session generates them. Use a
plan whose terms allow commercial use. Music stays original or licensed (`CLAUDE.md`).

## The owner's music (2026-12-06 ~8:58 PM PT: "sent")

`owner-refs/audio/trailer-2026-12-06/Midnight_Runout_2026-12-07T044630.mp4` (the ElevenLabs download: a 960x540
video with the track; 29.4 s, AAC 48 kHz stereo). Measured (loudness every 0.1 s, onset and tempo analysis):
- **120.2 BPM**, as asked.
- 0–0.7 s silence; a swell 0.7–2.0 s; the main groove from **2.0 s** (no separate hit at 4 s).
- A break from **16.0 s** (10–15 dB down) with a riser at 17.7.
- **The big hit at 18.0 s** (the loudest moment, -11 dB), then a ring-out to silence by ~24.5 s.

It put the final hit at 18 s, not 22 s. Decided (best production call, the owner may overrule): the new cut follows the
music rather than the old timing, so the biggest moment lands on a picture:

| In–out (s) | Shot |
|---|---|
| 0.0–4.0 | The owner's wheel opening (kept), over the swell into the groove |
| 4.0–6.0 | The Real 405 |
| 6.0–9.5 | The hypercar on today's garage stage |
| 9.5–12.0 | The OC Hypercar from the seat (blocky hands, new wheel and hood) |
| 12.0–14.0 | Chase, the Vela E, HUD on |
| 14.0–16.0 | The Tempesta's drift, "Sunrise to midnight / Six cars. One coast. Your pace." |
| 16.0–18.0 | The Rovente at night, in the music's quiet break |
| 18.0–20.0 | On the big hit: the OC Hypercar's tail light bar wakes |
| 20.0–25.0 | The owner's end card over the ring-out |

Every cut snapped to the nearest measured beat. The music runs from the trailer's 0.0 s (its own 0.0 s), cut at 25.0 s
with a short fade.
