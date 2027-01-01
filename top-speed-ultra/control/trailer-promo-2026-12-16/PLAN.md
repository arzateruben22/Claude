# OC Ultra promo trailer, vertical first (plan, 2026-12-16)

Owner, 2026-12-16 ~4:14-4:16 PM PT (`owner-refs/DECISIONS.md`, "a promo trailer for the owner's clipping channel"):
"Provide me the latest trailer and the best captions and description to put - I'm gonna start promoting it on my
clipping channel", "Introduce all our new features and revisions", "And show the the futuristic Anaheim too".

- **What:** a 9:16 cut for Shorts, Reels and TikTok first (the game is phone-first): 1080x1920, 30 fps, 28.000 s
  (840 frames), H.264 High CRF 18 yuv420p, AAC, -14 LUFS like the v60 cut.
- **Sound:** the owner's ElevenLabs score (`owner-refs/audio/trailer-2026-12-14/elevenlabs-score-2026-12-14.mp3`,
  30.0 s, about 120 BPM) from its own 0.0 s, and five of the six lines of his narrator take
  (`elevenlabs-narrator-2026-12-14.mp3`), sliced at the same places as `tools/trailer/narrate.py`.
- **What it introduces** (new since the v60 trailer, 2026-12-14): the futuristic Anaheim (lands tonight, ~7:30 PM PT),
  the freeway's Anaheim exit prompt, one continuous drive into a venue's lot with no loading screen, the locals who
  greet you, the party guest, Pursuit's Heat 5, Founders' Road and the OC Hypercar, the Retro and Ultra looks.
- **Footage:** real in-game frames of the newest build only, captured by `tools/trailer/capture.mjs` on its seeded
  virtual clock (`PROMO_SHOTS` in `tools/trailer/shots.mjs`), rendered at a phone's CSS size (540x960 at device pixel
  ratio 2) so the game lays out its own phone UI and Ultra draws at its own pixel-ratio cap. No mockups, no AI images.
  The captions, the touch mark on the exit prompt, the split line between Retro and Ultra and the fades are edit
  graphics.

## The score's beats

Measured on the file (onsets, 22 kHz): a beat every 0.499 s (120.2 BPM), its strongest onsets at x.48 and x.98 s, so a
cut on any 0.5 s mark (every 15 frames) lands within one frame (20 ms) of a beat. The quiet open (0-4 s, -53 to -33 dB),
the build (4-16 s, -34 to -12 dB), the break (16.015-17.99 s, down to -52 dB), the hit at 17.99 s (-10 dB, the
loudest), the long tail (21-30 s, fading out by 29.5 s). Cuts below are on 0.5 s marks; the pursuit's angle change is
on the break (16.0 s) and the Hypercar is on the hit (18.0 s).

## The shots

| # | Frames | Time (s) | Shot (`PROMO_SHOTS` id) | Part | Caption | Narrator |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0-59 | 0.0-2.0 | HOOK: the futuristic Anaheim at night, wet neon street, chase cam (`p1-neon-hook`) | B | ORANGE COUNTY. / BUT NEON. | "This... is Orange County." 0.25-2.75 |
| 2 | 60-119 | 2.0-4.0 | The Real 405 at sunset, the Rossini GT from the drone (`p2-405`) | A | REAL OC / FREEWAYS | (the line's end) |
| 3 | 120-179 | 4.0-6.0 | The green exit prompt ("Exit 0.3 mi" / "Anaheim streets"), a tap, taking the exit (`p3-exit`) | A (freeway); B (the street end, re-take once the neon is in) | EXIT STRAIGHT / INTO ANAHEIM | |
| 4 | 180-239 | 6.0-8.0 | Neon Anaheim by day and dusk, buildings and signs (`p4-anaheim`) | B | ANAHEIM, / REIMAGINED | |
| 5 | 240-299 | 8.0-10.0 | One drive into Vega & Vinnie's lot, no cut, no loading (`p5-lot`) | B | NO LOADING / SCREENS | "Then park it... and walk right in." 9.40-12.28 |
| 6 | 300-344 | 10.0-11.5 | On foot, walking in (`p6-walkin`) | B | PARK. / WALK IN. | (its second half) |
| 7 | 345-389 | 11.5-13.0 | A talking pair turns: "Hey, what's up dude!" (`p7-locals`) | B | THE LOCALS / TALK BACK | |
| 8 | 390-434 | 13.0-14.5 | The party guest dancing up to people (`p8-oneguy`) | B | ...AND THERE'S ALWAYS / THAT ONE GUY | |
| 9 | 435-539 | 14.5-18.0 | Pursuit at Heat 5, night: film camera off the nearest patrol car, a rear three-quarter, then side-on from 16.0 s (`p9-pursuit`) | A | OUTRUN / THE HEAT | "Push it too far..." 14.58-15.79, "...and they will come for you." 16.06-17.88 (in the break) |
| 10 | 540-614 | 18.0-20.5 | On the hit: the OC Hypercar a player earns (`p10a-hypercar`, 18.0-19.0), then the Goals and passport panel's Founders' Road (`p10b-founders`, 19.0-20.5) | A | EARN THE / OC HYPERCAR + 400 MILES + A 4:00 HEAT 5 CHASE | |
| 11 | 615-674 | 20.5-22.5 | Retro or Ultra: the same seeded drive in Retro Low and Ultra, split down the frame (`p11-retro-ultra`) | A | RETRO / OR ULTRA | "Six cars. One coast." 20.55-23.10 |
| 12 | 675-839 | 22.5-28.0 | End card: the owner's OC ULTRA / TOP SPEED card from the v60 trailer, reframed to 9:16 (`p12-end`) | A | COMING SOON / ON iPHONE | "OC Ultra. Coming soon." 23.40-26.07 |

- "Every legend... starts somewhere." is left out: the cut opens on the neon hook, and the line belongs to the wheel
  opening of the 16:9 trailers.
- Pursuit runs 3.5 s (two angles of one drive) so its line can end in the break, before the hit.
- The music: the v60 narrated mix's treatment (the voice over a ducked score, the quiet open lifted), a fade out over
  26.5-28.0 s, -14 LUFS integrated.

## Part A and part B

- **Part A (this pass, the v78 build on `claude/pursuit-one`):** shots 2, 3 (the freeway: the prompt, the tap, the
  exit), 9, 10, 11 and 12. None of them needs the futuristic Anaheim: freeways, Pursuit, the menu, the Retro/Ultra
  split and the end card look the same before and after it lands.
- **Part B (after the futuristic Anaheim lands tonight, ~7:30 PM PT, on its merged build):** shots 1, 4, 5, 6, 7, 8,
  and the street end of shot 3 if the exit's last frames show Anaheim's buildings. They show the neon streets and the
  on-foot social pass (the talking pairs' greeting and the party guest), which are on other branches today; capturing
  them now would show the old look or features not yet in this build.
- Until part B is in, `tools/trailer/cut_promo.py` puts a black card with the shot's name in each missing slot, so
  the cut can be run and checked now (`rough-part-a.mp4`).

## Captions

- 12 transparent 1080x1920 PNGs, one per shot, by `tools/trailer/promo-captions.mjs`.
- Type: the v60 lower thirds' fonts, bigger and bolder for a phone: Big Shoulders Display 900 (the game's display face)
  for the headline, 112-150 px, uppercase; DejaVu Sans Bold, widely tracked, for the one sub-line. Ultra tokens
  (`PROJECT_OC_STYLE_GUIDE.md`): #F6FBFF headline, #8BD6FF second line, an #408CFF accent rule, a #030915 plate at 72 %
  behind the words so they read over any frame; 10 px corners.
- **The safe area (9:16):** every caption, label and the end card's words sit in x 64-944 and y 200-1520 of the
  1080x1920 frame: clear of the bottom 20 % (y over 1536) and the right 12 % (x over 950), where TikTok, Reels and
  Shorts put their buttons, captions and account line, and of the top bar (y under 160). Shot captions sit high
  (top at y 300) over the sky; on the UI shot (10b) and the end card they sit lower, still above y 1520.
- In 2 frames after the cut, with a 5-frame rise; out over the last 4 frames of the shot.

## The 16:9 version

A follow-up, not this pass: every capture here takes minutes per second of footage on this machine's software GPU
(SwiftShader) while two other builds share it, so a second 1920x1080 capture of each part A shot doubles that. The end
card (the owner's own 16:9 frames) and the captions' layout are the cheap parts. When it is made, the same
`PROMO_SHOTS` render at 1920x1080 with `--size=1920x1080 --dpr=1`, and the captions get a 16:9 layout (bottom-left, as
the v60 lower thirds).

## Rules this cut keeps

- Real in-game footage of the newest build only; only features that exist in that build. Never shown or named: gems,
  cases, the house, Turf Wars, Act Natural, multiplayer (the menu's Online switch is not in any frame), prices.
- No sponsor billboards (Lumevina, the streamer, Bite Club: their OK is pending): captured on the web build, where
  the in-world ads do not exist.
- No real car brands (our own cars: Rossini GT, Vela E, Tempesta, OC Hypercar, Folata). Nothing claims live weather
  or traffic. PG.
- Zero collisions in the driving shots (capture.json counts them; a take with one is re-shot on another seed).
