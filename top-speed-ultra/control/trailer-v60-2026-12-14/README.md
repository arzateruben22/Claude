# OC Ultra trailer, v60 cut (2026-12-14)

`oc-ultra-trailer-v60.mp4`: 25.000 s, 750 frames, 1920x1080, 30 fps, H.264 High CRF 18, AAC. The owner's
"Midnight Runout" track, copied unchanged from the 2026-12-07 trailer.

Owner, 2026-12-14: "focus on an updated cinematic trailer for this game working with everything you have".

## What changed from the 12-07 trailer

Only the middle eight seconds (6.0-14.0 s). The owner's wheel opening, the Real 405, the Tempesta drift, the night
car, the tail on the 18.0 s hit and the owner's end card are the 12-07 frames. Every cut is on a beat (15 frames).

| Frames | Shot | Lower third |
| --- | --- | --- |
| 180-239 | `v1-harbor`: Rossini GT on Harbor Blvd, day | ANAHEIM STREETS / Off the freeway. Into the city. |
| 240-284 | `v2-seat`: OC Hypercar seat on Harbor Blvd, sunset, 38-39 mph | |
| 285-329 | `v3-pursuit`: Pursuit at night, look-back at the patrol car closing | PURSUIT / Outrun the heat. |
| 330-374 | `v4-vv`: on foot into Vega & Vinnie's | PARK. WALK IN. / Vega & Vinnie's / Diamond Boulevard |
| 375-419 | `v5-diamond`: on foot toward the Diamond Boulevard gate, Saturday 8 PM | (same, out at 412) |

Dropped to make room: the garage stage, the old freeway seat shot and the Vela E chase.

## How it was made

All five shots are real in-game footage of the v60 build (commit `6d97d6030` line, published 2026-12-14), Ultra,
captured by `tools/trailer/capture.mjs` on its seeded virtual clock (`V60_SHOTS` in `shots.mjs`). Collisions in
frame: 0 for the three driving shots. Lower thirds: `tools/trailer/lower-thirds.mjs` (PNGs in `lower-thirds/`).
Cut: `tools/trailer/cut_v60.py`.

    node tools/trailer/capture.mjs --build=<dir> --shot=v1-harbor --out=<frames>   (and v2-seat .. v5-diamond)
    node tools/trailer/lower-thirds.mjs --fonts=<dir with bsd900.ttf> --out=<lt>
    python3 tools/trailer/cut_v60.py --base=control/trailer-update-2026-12-07/oc-ultra-trailer.mp4 --frames=<frames> --lt=<lt> --out=<mp4>

## Checked

- ffprobe: 750 video frames, 25.000 s.
- `sheet-trailer-2fps.jpg`: every half second of the cut, looked at by eye.
- Not checked: playback with sound by ear (no audio output here); the track is a stream copy of the 12-07 one.

## Known limits

- The pursuit shot is dark; the patrol car's headlights bloom large in the look-back view.
- The Diamond Boulevard shot is from outside the gate; few people are in view.
- The first seat take (Platinum Triangle) hit something at frame 27 and was thrown away.
