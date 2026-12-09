# The trailer, updated (2026-12-07)

The owner's own 25 s cut (`owner-refs/video/trailer-2026-12-06/owner-trailer-update.mp4`) with its middle re-shot on
today's build and his music (`owner-refs/audio/trailer-2026-12-06/Midnight_Runout_2026-12-07T044630.mp4`) in place
of the old sound. Brief: `owner-refs/briefs/trailer-update-2026-12-06.md` (its last table is the cut).

- **The file:** `oc-ultra-trailer.mp4`: 25.000 s (750 frames at 30 fps), 25,604,640 bytes (25.6 MB). H.264 High, yuv420p,
  BT.709 TV range, CRF 18, faststart; AAC LC 48 kHz stereo, 256 kb/s: the music from its own 0.0 s, cut at 25.0 s with a
  0.4 s fade out.
- **Footage:** every new frame is the game rendering itself (headless Chromium, SwiftShader), build
  `claude/pursuit-one` e8a3a254 (7b9dc000 plus the handoff note), `dist/top-speed-ultra.html`, Ultra, 30 fps,
  adaptive quality off, the game's own cameras, seeded and frame-exact (`tools/trailer/capture.mjs`). The lower thirds,
  the fades and the cut are edit graphics.
- **Kept as the owner made them:** his frames 0-119 (the wheel opening) and his end card (his frames 660-749, then his
  last frame held to 25.0 s). Re-encoded once at CRF 18: against his file, luma PSNR 48.7 dB over frames 0-119 (the lowest frame
  47.7), 55.7 dB over the end card, 55.9 dB over the held frame. The only near-black frames are his own flashes (45-51,
  82-87, 114-119) and the last frame of the dip into the end card (599).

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

## The shots

Frames are the new cut's (30 fps); "used" is the capture's own frames. Shot ids are `tools/trailer/shots.mjs`'s
`UPDATE` list; each capture's log is in `captures/` (speed, collisions counted by the game, the sun's flare per frame).

| New frames (s) | Shot | Seed | Used | What it is | Measured in the capture |
|---|---|---|---|---|---|
| 0-119 (0.00-4.00) | the owner's | | | his wheel opening, his black flashes | |
| 120-179 (4.00-6.00) | `u1-405` | 101 | 0-59 | the Real 405: the OC Hypercar, day, moderate traffic, the drone (cinematic shot 3), the owner's same move; his fade up from black over frames 120-124; "THE REAL 405" in over 124-128, out over 174-178 | 69-70 mph, 0 collisions, no flare |
| 180-284 (6.00-9.50) | `u2-stage` | 102 | 0-104 | the OC Hypercar (Founder) on today's garage reveal stage, its timeline from 1.6 s to its end (6.2 s): the light sweep, the turn, the push-in to the hero angle | (the stage has no drive) |
| 285-359 (9.50-12.00) | `u3-seat` | 103 | 0-74 | the OC Hypercar from the driver's seat: the blocky hands, the new wheel, the cluster, the hood; under an overpass; HUD off | 101 mph, 0 collisions, no flare |
| 360-419 (12.00-14.00) | `u4-chase` | 104 | 0-59 | the Vela E (Electric Blue), chase cam, heavy traffic, HUD on | 89-90 mph, 0 collisions, no flare |
| 420-479 (14.00-16.00) | `u5-drift` | 305 | 21-80 of 87 | the Tempesta (Track Yellow) drifting under the Jeffrey Rd gantry at sunrise, the hero rear three-quarter (cinematic shot 0), the sun behind the camera; "SUNRISE TO MIDNIGHT / Six cars. One coast. Your pace." in over 432-434, out over 503-505 (into the Rovente, as his ran on into his night shot) | peak slip 34.2 deg (33.7 at capture frame 36), wall 4.72 m at the closest, 0 collisions, 55-72 mph, no flare |
| 480-539 (16.00-18.00) | `u6-rovente` | 106 | 0-59 | the Rovente (Rovente Crimson) at night, the hero rear three-quarter: the chevron tail lamps, the R badge, the mesh rear grille | 69-70 mph, 0 collisions, no flare |
| 540-599 (18.00-20.00) | `u7-tail` | 107 | 0-59 | the OC Hypercar's tail at night, light traffic, the low rear three-quarter (cinematic shot 2) rendered at 3840x2160 with its 1920x1080 window round the tail kept (twice the lens from the same camera, not an upscale); its LED wake held at 0.88 s on the first frame, so the red bar is dark at 18.00 s and lights from the centre out over frames 541-547 (to 18.23 s), on the music's hit (18.004 s); the last four frames dip to black as his tail shot did (x0.855, 0.542, 0.229, 0.107) | 63 mph, 0 collisions, no flare, the wake 0.88-2.85 s |
| 600-749 (20.00-25.00) | the owner's | | | his end card (his 660-749, its fade up included) at 600-689, his last frame held 690-749 | |

The drift's window: the capture has 87 frames for 60. Capture frames 17-20 show a hard-edged white square at the
Tempesta's left rear wheel as it flicks into the slide (1,090-2,354 near-white pixels there; every other frame under
40, the tail lamps' cores); frames 21-80 are clear of it and hold the whole slide: turning in at the cut, the peak 0.5 s
in, the swing back at 1.1-1.3 s, straight again at the end.

## The lower thirds

Re-set in the game's own chrome word (`src/ui/styles.css` `.word`: Big Shoulders Display 900, skewX(-8deg), the chrome
gradient) in the Rossini GT palette, with a DejaVu Sans Bold sub-line and an orange rule, by
`tools/trailer/lower-thirds.mjs`. Size, tracking and place were fitted to the owner's own frames (overlap, IoU, with his
lettering: "THE REAL 405" 0.90, its sub-line 0.71, "SUNRISE TO MIDNIGHT" 0.77). His in and out frames are kept. The
sub-line now reads "Six cars. One coast. Your pace." (his read "Five cars' One coast' Your pace'", with raised ticks for
full stops). The overlays are `lower-thirds/lt-405.png` and `lower-thirds/lt-sun.png`.

## What changed against the owner's cut

- **The timing follows the music** (the brief's decision): his drift ran 14.00-16.77 s (his frames 420-502), his night
  shot 16.77-20.50 (503-614), his tail 20.50-21.87 (615-655), a dip, then his end card from 22.00 s (660). Now the drift
  is 14.0-16.0, the Rovente 16.0-18.0 in the music's break, the tail bar 18.0-20.0 on the big hit, and his end card
  runs from 20.0 s: his 3.0 s card, then his last frame held 2.0 s over the ring-out.
- **The sound:** his music in place of the old audio, from 0.0 s.
- **The Real 405:** the same move in the same place on today's freeway (crisper lane lines, today's houses); the same
  lower third, re-set.
- **The stage:** today's garage reveal stage, the same reveal beats.
- **The seat:** was the Rossini GT with the old realistic hands and a watch; now the OC Hypercar with the blocky hands,
  the new wheel, the cluster and the hood.
- **The chase:** today's HUD and the Vela E's lamps; his had a sky jump at 13.70 s (his frame 411), gone.
- **The drift:** his had the sun in frame and the game's lens-flare ghost (the ring that reads like a touch joystick);
  now sunrise with the sun behind the camera: no ring (no flare frame in the capture). The sub-line says "Six cars", with
  full stops.
- **The night car:** was the Rossini GT with a truck alongside; now the Rovente.
- **The tail:** his was a tight side close-up with the bar already lit; now the whole tail from behind, close, with the
  bar waking on the hit. The one re-shoot round was used here: the first take (1080p, `captures/u7-tail-wide.json`) had
  the car under half the frame, weaker than his close-up.

## The proof

- `sheet-trailer-2fps.jpg`: the whole new trailer, a frame every 0.5 s (50 frames).
- `before-after-1-the-real-405.jpg` ... `before-after-7-tail-light.jpg`: per replaced shot, six frames of his shot
  (his own times) over six of the new one.
- `oc-ultra-trailer-plan.json`: the timeline as cut (sources, frame ranges, the fades, the lower thirds' ramps).

## Rebuilding it

From `top-speed-ultra/`, on `claude/trailer-update` (one browser at a time; S = a scratch folder):

```
npm install && npm run build
node tools/trailer/capture.mjs --build=dist --shot=u1-405 --out=$S/frames      # and u2-stage ... u7-tail
python3 tools/trailer/pack_shot.py --frames=$S/frames --shot=u1-405 --delete     # optional: one clip per shot
python3 tools/trailer/cut_update.py --owner=owner-refs/video/trailer-2026-12-06/owner-trailer-update.mp4 \
  --music=owner-refs/audio/trailer-2026-12-06/Midnight_Runout_2026-12-07T044630.mp4 --frames=$S/frames \
  --lt=control/trailer-update-2026-12-07/lower-thirds --out=control/trailer-update-2026-12-07/oc-ultra-trailer.mp4 \
  --work=$S/cut --drift-from=21
python3 tools/trailer/sheets_update.py --owner=owner-refs/video/trailer-2026-12-06/owner-trailer-update.mp4 \
  --new=control/trailer-update-2026-12-07/oc-ultra-trailer.mp4 --out=control/trailer-update-2026-12-07
```

## Left, and anything worse

- **The drift's sky** is greyer and flatter than his low sun: the price of keeping the sun out of frame. The flare
  ghost itself is not fixed in the game.
- **A white square at the Tempesta's left rear wheel** for four frames as it flicks into the slide (capture frames
  17-20, not in the cut). Not traced; worth a look in the game, since it would show in play too.
- **The tail close-up is from behind,** not from the side like his: the game's cinematic cameras have no side
  close-up, and this build was not changed for the trailer.
- **The end card's last 2.0 s are a held frame** (his card is 3.0 s; the music's ring-out needs 5.0 s).
- Nothing was published, merged or opened as a PR.
