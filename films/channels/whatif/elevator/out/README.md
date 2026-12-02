# What If You Took an Elevator Into Space? (Possibility Lab, long video, 16:9)

Built 2 Dec 2026 from TREATMENT.md / SCRIPT.md / calc.py. Picture + sound bed are final-ready; the owner's voice
is NOT in yet (no synthetic stand-in): drop the ElevenLabs clips into `voice/` and run `scripts/mux_voice.py`.

## Files
| What | Where |
|---|---|
| Master 1920x1080 30 fps H.264 (CRF 16) + bed, no voice | `elevator-16x9.mp4` (see "Renders" below for the path) |
| YouTube 2560x1440 (Lanczos upscale of the master, CRF 15) | `elevator-16x9-youtube1440.mp4` |
| Picture only (for the voice mux) | `picture.mp4` |
| Chapters (YouTube description) | `out/chapters.txt` |
| QA contact sheets (one frame per chapter at mid-chapter / at 20 %) | `out/qa-contact.jpg`, `out/qa-contact-2.jpg` |
| Thumbnail draft (thumb art + short title) | `out/thumbnail-draft.jpg` |
| Timeline (chapters, shots, chips, cues, height every 2 s) | `timeline/film.json` |
| Voice slots (code, text, start_s, max_dur_s) | `timeline/voice_slots.json` |

RENDERS_PLACEHOLDER

## Chapters
CHAPTERS_PLACEHOLDER

## Numbers
HUD (always on, JetBrains Mono, marker): HEIGHT, WEIGHT, SIDEWAYS, NEEDED TO STAY UP, computed every frame with
calc.py's own formulas at the car's height (`scripts/plan.py: physics`). At the stated heights they equal calc.out:
1 mi 99.9% / 1,040 / 17,691; 7 mi 99.6% / 1,041 / 17,678; 12 mi 99.4% / 1,042 / 17,666; 62 mi 96.9% / 1,056 / 17,556;
250 mi 88.5% / 1,105 / 17,160; 22,236 mi 2.3% / 6,877 / 6,878. The car holds at each stated height while its chips
and voice lines play, and climbs (eased, never jumps) between them. Badges (assume green): "∵ assume: climbs at
200 mph", "Thought experiment", and "time ×N" while climbing (N = real climb time at 200 mph / screen time).
The cold open shows the 62 mi door and rewinds the counter to 0 (the script's "back to the ground floor"); the
loop back to the door near the end fades the HUD out (it is a flashback, not the car).

## Voice (owner)
Record the lines in `voice/README.md` (pl-00-hook ... pl-10-bonus), save as `voice/<code>.mp3|wav`, then:

    python3 -I scripts/mux_voice.py . <scratch>/picture.mp4 <scratch>/elevator-16x9-voiced.mp4 --bed <scratch>/bed.wav

It places each clip at its slot start, warns when a clip is longer than its slot, ducks the bed -6 dB under the
voice, and sets the mix to -16 LUFS / true peak <= -1.5 dBTP. (Without --bed it regenerates the bed with sound.py.)

## How it is made
- `scripts/view.html` + `scripts/shoot.mjs`: the live view out of the car, a WebGL single-scattering atmosphere
  (from One More Orbit's sky.html) extended with camera altitude as a uniform, an Earth sphere (ocean with glint,
  Natural Earth land mask, latitude-coloured land), two procedural cloud layers (cumulus deck ~1.6 mi, cirrus
  ~6 mi) with distance level-of-detail, cloud shadows, a white-out when the car crosses the deck. The platform sits
  on the equator in the Gulf of Guinea (0°, 7.5°E). Rendered 1600x900 at 6 fps (15 fps for fast moves), blended.
- `scripts/comp.py`: owner's art (door, platform, cabin with the live view in its transparent window, climber over
  the live view with its ribbon run to the frame edges), Mono cut-out from the owner's ref-robot.png (payoff),
  airliners, the ISS streak, the gap bars (ch5), the speed graph (ch7-8), the boxed answer, chips, end card.
- `scripts/sound.py`: procedural bed (A lydian pluck pulse rising in key/brightness with height, pad, bass, cabin
  hum, wind below ~12 mi, cues). `scripts/render.sh` runs everything in order.
- Art: the plates are the owner's ChatGPT illustrations (AI art: disclose, `timeline/film.json` aiArt true).

KNOWN_PLACEHOLDER
