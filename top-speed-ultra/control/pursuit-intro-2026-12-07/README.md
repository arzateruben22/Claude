# Pursuit's intro and Pursuit's music (2026-12-07)

Branch `claude/pursuit-intro`, from `claude/pursuit-one` (83d47013). Briefs: `owner-refs/briefs/pursuit-intro-2026-12-07.md`
(the intro) and `owner-refs/audio/pursuit-music-2026-12-07/README.md` (the music). Not merged.

## The intro

Code: `src/game/pursuitIntro.ts` (timings, cameras), `Game.ts` (the section "Pursuit's intro"), `Traffic.ts` (the ghost
patrol car, `rewind`), `AudioEngine.siren()`, `App.tsx` and `styles.css` (`.pintro`, `data-intro`).

- **Shot 1, 0 to 1.2 s** (it is already running through the loading screen's 0.35 s fade). The camera is ahead of the
  player's car on the lane line between the two cars, looking back: 0.5 m off the road and 9.5 to 6.4 m ahead in
  landscape (36 degree lens), 0.95 m up and 13.5 to 11 m ahead on an upright phone (60 degrees). The patrol car is in
  the next lane, 11.5 m behind closing to 8.5 m, its light bar flashing.
- **Shot 2, 1.2 to 3.0 s.** A cut to behind the patrol car (6.6 m back and 1.6 m up in landscape, 10.5 m and 2.2 m on an
  upright phone), a 0.3 s hold, then the camera sweeps forward past it in a low arc to the driving camera the player has
  chosen (the seat, the chase camera, any of the five). The patrol car drops back from 8.5 m to 17 m. The siren starts
  0.15 s before the cut and rises through it. The HUD, top bar, corner dial and touch controls fade in from 2.0 s.
- **The lights on the screen.** Red on the left edge and blue on the right, in turn, 2.5 times a second, soft (no hard
  full-screen flash).
- **Skip.** Any key, tap or click: control on that frame. The key or tap does nothing else (Escape does not pause).
  A pause or a hidden tab also ends it.
- **Not every time.** The two shots play on the first Pursuit run of a session (a page load) that the player starts.
  Every later run gets the red and blue wash alone for half a second, over the HUD, with control at once.
- **Reduced motion.** One still for 1.6 s: shot 1's frame as it is at 0.95 s, the car at its start, the light bar's two
  halves lit steadily, the edge wash steady, the siren; then the driving view.
- **Fair.** `start()` makes the run before the intro plays, and nothing is simulated until control. The player's car is
  drawn up to 100 m back along its road and brought to its start at its start speed; the traffic is drawn back with it;
  the patrol car in the shots is drawn only and is not one of the run's units. At control the car is placed with the
  arguments `start()` used. The suite compares the run's state (car, Pursuit's clock and meter, score, distance, steps
  simulated, traffic, pickups) before and after: the same after a full intro, a tap, a key and the still.

### Strips (final build, Rossini GT, I-405 North, day, clear)

Frames at -0.2, 0.3, 0.75, 1.15 s (shot 1) and 1.25, 1.6, 1.95, 2.3, 2.65, 2.93 s and control (shot 2).

| | 390 x 844 | 844 x 390 |
|---|---|---|
| Retro Low | `retro-390x844-shot1.jpg`, `retro-390x844-shot2.jpg` | `retro-844x390-shot1.jpg`, `retro-844x390-shot2.jpg` |
| Ultra | `ultra-390x844-shot1.jpg`, `ultra-390x844-shot2.jpg` | `ultra-844x390-shot1.jpg`, `ultra-844x390-shot2.jpg` |

Also `retro-844x390-chase-shot1.jpg` and `-shot2.jpg` (settling into the chase camera) and `retro-390x844-still-still.jpg`
(reduced motion: 0.2 s, 1.0 s, control). Made with `tests/pursuit-intro-shoot.mjs` and `tests/pursuit-intro-strips.py`.

### What looks off

- The patrol car of the shots is gone at control (17 m behind, out of the driving view; a seat mirror could show it go).
  The run's own first unit arrives 3 s into the chase, 45 to 70 m back, as before.
- Settling into the seat, the camera passes through the car's tail and rear glass (about 0.2 s); the cabin is drawn from
  the last 7 % of the sweep and is dark for those frames.
- At 1.95 s the camera passes close to the patrol car's light bar, which is a plain bright box at that range.
- On an upright phone the two cars are small in shot 1 (a lane apart, both whole, in a 30 degree wide view).
- Not measured on a phone: frame times at the cut. On High and Ultra the patrol car and its light bar are drawn once
  by the warm-up's hidden frames; Retro Low has no warm-up.
- Only one car, one freeway, day and clear weather were shot. Night, rain, the other cars and a start near a road's
  beginning (the run-in shortens there) were not.

## The music

Code: `src/game/audio/Score.ts`, `pursuitTracks.ts`, `music/*.m4a`; `tools/pursuit-music.py`; `Game.soundtrack`;
Settings > Sound > Music (`Settings.pursuitMusic`, default 50 %).

- **Files.** The owner's two originals are untouched in `owner-refs/audio/pursuit-music-2026-12-07/`. Each has 120.0 s of
  audio (the 124.4 s is the video stream), no silence at either end and no fade: cut hard, so a plain loop would jump.
  `tools/pursuit-music.py` bakes the loop in (the last second fades out over the first second fading in, equal power)
  and encodes 96 kbps AAC stereo: `shadow-briefing.m4a` 1,490,404 bytes, `shadow-circuit.m4a` 1,471,150 bytes, 119.0 s
  loops. The encoder pads the end by 19 ms; the game finds the loop's ends in the decoded sound and leaves padding out.
- **When.** Pursuit only. Loading and decoding start behind a Pursuit run's loading screen; the music comes in with the
  intro's second shot, or at control when the intro is skipped, on a retry, or with no intro. It fades out over 1.5 s at
  the run's end, stops on the menu (the decoded tracks are let go there), and pauses with the game (the same audio
  context, the one the Start tap unlocks).
- **Which track.** Shadow Briefing until a unit is within 60 m or the Busted meter is up; then a 2 s equal-power
  cross-fade to Shadow Circuit; back once no unit is within 110 m and the meter is empty. Both loop together from the
  same instant, so neither restarts.
- **Mix.** Through the AudioEngine's context, compressor and master volume. Briefing at 0.5, Circuit at 0.34 (it is
  mastered about 7 dB hotter), times Music, times Master. Levels were set from the files' measured loudness, not by ear.
- **Music at 0.** The chunk is never imported and nothing is decoded. Raised during a run, it loads then.
- **Failure.** A file that will not load or decode leaves silence (`state: 'failed'`), no error.
- **Size.** The tracks are in their own on-demand chunk; the single-file page carries them as data URIs inside it.
  `dist/artifact.html`: 6,702,374 bytes before, 10,666,697 after (under the 16 MB limit). The page's download grows by
  4.0 MB even for a player who never opens Pursuit: a single file cannot leave them out. A hosted multi-file build
  fetches them only when a Pursuit run starts.
- **Memory.** Decoded at 32 kHz the two tracks hold about 61 MB while a Pursuit run is on (released on the menu). Not
  measured on a phone.
- **Not heard.** No one has listened to this build: the loop seam, the levels against the engine and siren, and the
  cross-fade are checked by numbers only.
- **Licence.** The brief's reminder stands: the owner should confirm the music generator's licence covers a game that
  may be sold, before this ships.

## Tests

Frozen copies, headless Chromium with SwiftShader, `--only=boot,pursuit,abilities,perf`.

- **Start build** (83d47013): 73/73.
- **Final build**: 81/82. The nine new checks pass (four for the intro, three for the music, and each page's "no page
  errors"). The one failure: "Pursuit: stopping with a unit on you gets you busted ... (the end card says so)" read
  "Escaped 0:22 at Heat 1", the end card of the run before it (a run's card comes 1.2 s after the run ends; the check
  read whatever card was up). Rerun on the same copy with the group's other "Pursuit:" checks: 8/8.
  - That check now waits for its own run's card. With that, the whole `pursuit` group on the same copy: 17/18. The
    failure was "Pursuit pickups: driving through one ...": the round key still showed "Clear Path active" from the
    300 s pickups check before it (which effect is running when that check ends depends on the run's random traffic).
    Rerun with that check before it: 5/5. The progress log has this check failing and passing on a rerun on earlier
    builds too. Its code is not touched here.
- The suite's `drive()` helper now ends the intro after a menu start (a player's tap), so the checks written for
  control at once run as before; `drive(page, label, { intro: true })` keeps it.

New checks (the `pursuit` group, each on its own page):

1. Pursuit's intro: the first run from the menu opens on shot 1 then shot 2, both cars in frame in each, the HUD
   waiting; at control the run is as start() made it and its clock starts.
2. Pursuit's intro: a retry gets the lights' half-second flash only, with control at once; Free Drive and a start by
   the game's own hook have none.
3. Pursuit's intro: a tap ends it at once and gives control (the run unchanged); so does a key, and the key does nothing
   else (Escape does not pause).
4. Pursuit's intro: reduced motion gets one still (the camera and the cars hold, the light bar lit steadily), then
   control.
5. Pursuit's music: none on the menu or in Free Drive (the tracks are not asked for).
6. Pursuit's music: the first track is up after control; it cross-fades to the second as a patrol car closes in and
   back when clear; it pauses with the game and stops at the run's end. (On two stand-in buffers made in the page.)
7. Pursuit's music: with Music at 0 nothing is asked for or decoded; raised mid-run it loads; the real files decode or
   fall back to silence, without an error. (Here they decoded: both loops 119 s.)

## Left

- A listen on a real phone: the loop seam, the music's level under the engine and siren, the cross-fade distances.
- Frame times at the cut on a phone; memory with the music on.
- The shots at night and in rain, and with the other cars.
- The owner's confirmation of the music generator's licence.
- Keeping the shots' patrol car on as the run's first unit (today it is gone at control).
