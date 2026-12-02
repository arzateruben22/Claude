# v3: the 3D rebuild (owner feedback: "simplify for the viewer" + the motion-design reference)

Everything on screen is now rendered 3D: a real-size Earth (ray-marched atmosphere, ocean, Natural Earth continents,
clouds: `scripts/rework/earth.js`, generated from `scripts/view.html`) behind a three.js world drawn around a floating
origin (the sea platform, the ribbon, the car, the channel's 3D Mono, Newton's tower, two airliners, the space station).
The owner's ChatGPT plates are no longer used. One camera rig for the whole film (`scripts/rework/timeline.js`: keys of
target / direction / log-distance, Hermite with limited tangents, so moves hand into each other and never overshoot),
sub-frame motion blur (adaptive, 180 deg shutter), depth of field with eased focus, a light grade.

Simplicity rule: at most ONE text element at a time (plus the small green badges); numbers are spoken, a big number only
when it is the point ("62 miles", "22,236 miles"); comparisons are pictures (two arrows racing, no labels), then <= 5
words. Explainers: the equator ring, a height ladder of icons (cloud, plane, star, station, flag), airliners below the
car, a glass of water boiling, a scale dial ("Almost the same!"), Newton's cannonball (three throws, real gravity),
the two speeds (long fast arrow vs tiny slow one, "Way too slow."), the space station zooming past (real speed, then
slow motion), the spinning-rope view from above the pole (the car's arrows close in), the arrows becoming equal at
22,236 mi, Mono floating, Mono drifting away.

Files (scratch, not committed: too big): see the report / `scripts/rework/finish.sh`. Lines: `voice/README.md`
(Possibility Lab section, v3) and `timeline/voice_slots.json`. Build: `scripts/rework/render_film.mjs` (streams chunks
straight into ffmpeg, resumable), `scripts/rework/film_sound.py`, `scripts/rework/finish.sh`.

V3_NUMBERS

---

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

## v2: motion + ASMR pass (owner feedback "more animation" + "ASMR background sound")
- Animated 3D Mono (the channel's robot, `set/robot.js`, in `scripts/mono/page.html` + `render.mjs`, poses from
  `scripts/mono_anim.py`, 30 fps): cold open at the open hatch (leans out, looks down, looks back at camera, blinks),
  the twist (steps out, hangs a beat with wide eyes, tumbles away shrinking toward the clouds, arms flailing), the payoff
  (arms out, slow drift and gentle turn, happy blinks), the bonus (waves bye drifting up and away).
- Owner plates brought to life: the climber sways, its rollers roll with the climb, the ribbon shivers, Mono blinks /
  glances / goes wide-eyed at the big beats behind the window glass, a bounce through the cloud deck; the cabin: Mono's
  head breathes, the light cools with height, frost creeps in from the rim in ch3, a slight shake through the clouds.
- Coverage: high angle down the ribbon to the shrinking platform (and later to the cloud deck), low angle up the
  ribbon, slow orbits around the car, two fly-bys, slow push-ins everywhere (freezedetect: none).
- Living world: cloud wisps streaming past (two parallax layers, speed from the climb), airliners with spreading
  contrails, gulls in ch1, the ISS with its arrays catching the Sun (smooth, no flash), satellites gliding in the high
  chapters, the day/night line crossing Earth from ch7 with city lights on the night side, the Moon beside Earth at
  22,236 mi. Flash check: 0 big luma jumps, 0 flash windows.
- ASMR layer (sound.py asmr()): cabin room tone + vent hiss, soft roller clicks paced by the climb, muffled hull wind
  below ~12 mi (gone above), frost crackles in ch3, soft rounded taps for chips (the bright blips are gone), rustles and
  creaks when Mono moves, a breath-like swell at the payoff; nothing booms in space (the old fall thud and ISS whoosh
  are removed). Whole mix low-passed at ~10 kHz (energy above 10 kHz: -79 dB). mux_voice.py ducks this whole bed
  (music + ASMR) -6 dB under the voice. Chapter starts and voice_slots.json are unchanged (9:24).
- 720p review copy: /tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/review/PL-elevator-into-space-REVIEW-720p-v2.mp4

## Renders (v2, 2 Dec 2026, no voice)
- Duration 9:24.0 (564.0 s), 16,920 frames, 1920x1080 30 fps H.264 CRF 16, AAC 256 kb/s.
- Sound bed (music + ASMR): -17.0 LUFS integrated, true peak -2.7 dBTP (ffmpeg ebur128). After the voice mux: -16 LUFS, TP <= -1.5.
- Freeze check (freezedetect, 2 s): none (the end card drifts). The cold-open freeze is 1.8 s (5.2-7.0 s).
- The mp4s are larger than 95 MB, so they are NOT committed; they are in the build scratch dir:
  `/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/pl-build/elevator-16x9.mp4` (master, 185 MB), `/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/pl-build/elevator-16x9-youtube1440.mp4`, `/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/pl-build/picture.mp4` (no sound),
  `/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/pl-build/bed.wav`. Rebuild anywhere with `scripts/render.sh <scratch>` (about 1.5 h on 4 CPUs).

## Chapters
| Start | Chapter | Height | Shots |
|---|---|---|---|
| 0:00 | Cold open | 62 mi door, counter rewinds to 0 | door art push-in, freeze 1.8 s on "YES or NO?", rewind |
| 0:18 | Ground floor | 0 to 1 mi | platform art push + pull-away, climber over the sea, cabin window, horizon 89 mi |
| 1:20 | Above the clouds | 1 to 7 mi | white-out through the deck, climber above it, two airliners below, cabin |
| 2:20 | The deadly line | 7 to 12 mi | cabin with frost, navy sky, Armstrong limit chip |
| 3:18 | Space | 12 to 62 mi | black sky, thin blue limb, curve; Karman line, horizon 703 mi |
| 4:20 | The twist | 62 mi | door art, POV fall (view tips and drops), gap bars NEEDED 17,556 vs SIDEWAYS 1,056 pulsing |
| 5:30 | The space station | 62 to 250 mi | ISS streaks past twice; 1,105 mph / 88.5% |
| 6:32 | The long climb | 250 to 22,236 mi | Earth shrinks to a ball, speed graph closes in, "time x5,900" |
| 7:38 | Arrival | 22,236 mi | whole Earth, boxed SIDEWAYS 6,877 = NEEDED 6,878 mph |
| 8:23 | He floats | 22,236 mi | Mono floats beside the empty car; Earth's pull 2%; loop to the door, "At 62 mi: NO. At 22,236 mi: YES." |
| 9:08 | Bonus | 22,236 mi | Mono drifts outward; end card (boxed answer) |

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

## Known issues / notes
- The 3D Mono is the channel's procedural robot (close to, not identical with, the owner's illustrated Mono); the
  hatch is a simple white sphere hull with a round door, not the owner's car art.
- Orbit look (fix after coordinator QA): above ~110 km (ch6 on) the shader switches to an orbit style: ocean-dominant view
  (the camera turns west-northwest over the Gulf of Guinea, then north-up at GEO), thin swirled/streaky soft clouds with
  partial transparency, muted land with soft coasts. Below that, the cumulus look is unchanged.
- At 0 mi the HUD shows 1,039 mph, while claims c1 / calc.out's equator line say 1,040 (calc.py uses R = 6,378 km for
  that line and R = 3,959 mi = 6,371 km for its height table). No single radius gives both 1,040 at 0 mi and the
  table's values: 1,040 at 0 mi needs R >= 3,959.8 mi, but 1,042 at 12 mi needs R <= 3,959.05 mi. The HUD keeps the
  table radius so every stated height matches calc.out exactly. Owner's call: either say "about 1,040" (as c1 does),
  or switch calc.py and the film to the equatorial radius (3,963.2 mi) everywhere, which shifts several numbers by
  1-9 mph (e.g. 62 mi: 1,057 / 17,547; 22,236 mi: 6,878 = 6,878).
- Glyphs: every chip/badge/end-card string was audited against its font. Characters Figtree lacks (≈ in "Armstrong limit
  ≈ 12 mi") are drawn from JetBrains Mono (comp.py runs()); the ∵ (in no bundled font) is drawn as three dots.
- Payoff/bonus: Earth large in the background (~45% of frame height, low left), the empty car and the 3D Mono (~190 px)
  in front; Mono floats a little way from the car, and in the bonus waves and drifts slowly up and away from it.
- The music bed is procedural (no samples); it was checked by levels only, not listened to.
