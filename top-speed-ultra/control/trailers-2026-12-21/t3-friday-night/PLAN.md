# T3 "Friday Night in OC": the plan

1080 x 1920, 30 fps, 35.90 s (1077 frames). 721 captured frames in 15 shots. Written 2026-12-21, repaired after the review the same night, before any capture: no browser, build or capture was run for it.

| File | What it is |
|---|---|
| `shots.mjs` | The shots, in `capture.mjs`'s own form. Append to `tools/trailer/shots.mjs` |
| `walk.mjs`, `capture-walk.patch` | The one tool change: a shot on foot can bring a script. No game code changes |
| `cut.json`, `captions.json` | Every cut, word and sound, by frame |
| `cut_friday.py`, `words.py` | The cut script: follows the lists, draws the bubbles and cards, checks the captures |
| `sound.py`, `venue_music.py` | The whole sound track, made in Python in about a minute |
| `post.md` | The words to post it with |
| `storyboard.jpg`, `animatic-previs.mp4` | The cut on stand-in pictures, to judge the framing and the jokes' timing. **Not game pictures. Never post them** |

## The idea

Chad arrives in a red car whose door opens like a wing, puts a hand to his sunglasses, and nobody is there; even Security has never heard of him. Inside, it all comes true: the women get heart eyes and run at him, the cameras flash, and the whole bar throws its arms up behind him, for the goal on the big screen. Then a siren goes past, everybody looks at him, he says "Alright, gotta run.", jogs to the car as its wing goes up for him, and the last flash of the night is the police's: "They want a picture too."

**Why it works with the sound off.** Every joke is a picture and a short line, and each is answered by a later one:

| Set up | Paid off |
|---|---|
| The hero pose, watch first (2.0 s) | An empty car park: "…Tough crowd." (4.2 s) |
| "Do you know who I am?" (5.7 s) | Silence, then "Not sure. Ask at the bar." (8.4 s) |
| Photo, photo | Photobomb (14.9 s) |
| "…Tough crowd." | The party guest says it back to him (21.1 s) |
| The whole bar cheers him (22.3 s) | GOAL, on the screen behind him (23.6 s) |
| "Can I get a picture?!" (11.9 s) | The police take one (31.4 s) |

**Time to read.** Every spoken line has at least a third of a second a word, and never less than 1.2 s.

## The first two seconds, frame by frame

| Frames | Seconds | Picture | Sound |
|---|---|---|---|
| 0 | 0.00 | The full picture at once; it is also the poster in a feed. Harbor Boulevard at sunset, the lens half a metre over the road. The red Rovente sits low and wide in the frame, lamps on, rolling straight at us. Over it hangs El Azahar, the game's 150 m orange blossom made of light, and the road mirrors both | The bar's tune starts on its riff, full level |
| 1 to 3 | 0.03 to 0.10 | The car rolls. No words yet: the picture gets three frames alone | The engine drops as it slows |
| 4 to 7 | 0.13 to 0.23 | "Friday night in OC" comes up in the sky, in the game's own chat glass | |
| 8 to 14 | 0.27 to 0.47 | The last half metre. At rest on frame 14 | |
| 15 | 0.50 | The driver's door unlatches (beat 2) | A click, then the gas strut breathing out |
| 16 to 41 | 0.53 to 1.37 | The door swings up and forward like a wing. Half way at frame 28 | |
| 42 | 1.40 | Its tip reaches into the blossom's petals. This is the picture to remember | |
| 43 to 57 | 1.43 to 1.90 | It holds; the lens creeps in. The words have been up 1.8 s | |
| 58 to 60 | 1.93 to 2.00 | The words are gone. Three frames of car, wing and flower | |
| 61 | 2.03 | Cut, on beat 5: the diamond watch on Chad's wrist | |

The car's last metre was run on the game's own `Physics.ts` in Node: with the brake at 0.36 it is at rest on frame 14, and on frame 9 with the unmerged faster cars. The latch opens on 15 in both.

## The beat map (measured)

How: both tunes are the game's own, so there is a score to check against. `venue_music.py` writes the WAV and the time of every note. I decoded the WAV and found the beats again from the sound alone, in Python with numpy (spectral flux, autocorrelation for the tempo, peaks for the hits). Halftime Strut: 118.00 beats a minute, and the low hits I found lie a median of 3 ms from the score's. Patio Lights: 96.00, 2 ms. In the finished mix every cut on a beat from the first one inside the bar to the siren has its kick within 17 ms (a frame is 33 ms).

One beat of Halftime Strut is 15.25 frames. Cuts are on the nearest frame.

| Seconds | Frame | The tune | The cut |
|---|---|---|---|
| 0.00 | 0 | Bar 9, beat 1: the riff | 1 Wing |
| 2.03 | 61 | Bar 10, beat 1 | 2 Hero. His lens glints half a beat after beat 5 (frame 84) |
| 3.57 | 107 | **Stops dead**, one beat before you expect it | 3 Alone. A cricket. The line comes 19 frames later |
| 5.63 | 169 | Patio Lights, quiet, from a small speaker: hold music | 4 Door. No beat cuts here: the pauses run it |
| 10.37 | 311 | Halftime Strut, bar 25, the last chorus | 5 Wait |
| 11.90 | 357 | 3 beats on | 6 Stampede |
| 13.93, 14.43, 14.93 | 418, 433, 448 | A shutter on each of three beats | 7 to 9 The photos |
| 15.97 | 479 | Bar 27, beat 4 | 10 Table |
| 18.50 | 555 | Bar 29, beat 1 | 11 You (held four beats) |
| 20.53 | 616 | One beat ducked by 20 dB | 12 Nothing: Chad's face. The cricket again |
| 21.03 | 631 | Back in | 13 No reply: "Tough crowd!" |
| 22.30 | 669 | Half a beat early, so the roar comes up on the beat | 14 Cheer |
| 23.60 | 708 | Bar 31, beat 3 | 15 Screen |
| 24.60 | 738 | The tune is behind a wall now | 16 Siren |
| 25.37 | 761 | **No music for 1.6 s**: one glass, and the room at about -45 dB | 17 to 19 Stare: the crowd, the party guest, Chad's face |
| 26.93 | 808 | A chime; the drum fill from frame 835 | 20 Gotta run |
| 28.33 | 850 | Bar 9, beat 1 again: the riff, his shoes, the wing's latch | 21 Jog |
| 29.33 | 880 | 2 beats on: engine, siren | 22 Run |
| 30.37 | 911 | 2 beats on | 23 Picture |
| 31.40 | 942 | Shutter; the tune winds down like a tape | 24 The police's photo |
| 33.13 | 994 | The riff once more, four beats, one chord at 35.17. Then the cricket | 25 The end card |

## The shots

The numbers are the cuts in `cut.json` and `storyboard.jpg`. All of them: the game's **Ultra** setting, 1080 x 1920. The street shots are in clear weather with light traffic. "Twice" means each captured frame is shown for two, with twice the time in it: half the capture cost at true speed, and it suits blocky people.

File names without a path: `main.ts`, `life.ts`, `chat.ts` are in `src/onfoot/venues/sportsbar/`, `Game.ts` in `src/game/`, `onfoot-social.ts`, `fan-club.ts` in `src/onfoot/engine/`. Line numbers: the main line `claude/pursuit-one` (the Fan Club merged there at 6:58 PM PT, `a7a2c9451`); the doors on `claude/getout-doors-2026-12-21`. Lines move as branches merge: search for the name.

| No. | Seconds | Frames | What we see | Camera and its move | What makes it possible | Time and weather | Needs a merge | Without it (today's build) |
|---|---|---|---|---|---|---|---|---|
| 1 | 0.00 to 2.03 | 0 to 60 | The Rovente rolls up; its door goes up into the orange blossom. `fn1-wing` | On the road, 0.5 m up, looking south; creeps in 0.6 m; 50 degrees | T1's camera on rails (`rig.mjs`): `placeCar` Game.ts:1167. The door: `doorPose` Game.ts:4832 on the doors branch. The blossom: `HOLOGRAMS` anaheim/CityFx.ts:105 | Sunset, clear | **Doors** (the wing). Neon pass 3 or 4, for the street's look only | `fn1b-wing-shut`: the same without the door. `--swap=fn1-wing:fn1b-wing-shut` |
| 2 | 2.03 to 3.57 | 61 to 106 | The diamond watch, held for ten frames; up to his face; his hand goes to his sunglasses; a glint. `fn2-hero` | 0.7 m from his left wrist, then up and round to his face | `setClock`, `go`, `camera` in main.ts; the pose: `fanPress` main.ts:1413 | Thursday 4:30 PM, last sun. No day shows | **Chad hair** | As it is, but it shows today's Chad: don't |
| 3 | 3.57 to 5.63 | 107 to 168 | The same second from 7 m: an empty car park. "…Tough crowd." `fn2-hero` | Still, eye level, 7 m away. Twice | The Fan Club's own ending when nobody is near: `CHAD_SOLO` fan-club.ts:83 | The same | **Chad hair** | As it is, but it shows today's Chad: don't |
| 4 | 5.63 to 10.37 | 169 to 310 | The back door. He asks; Security thinks; Security answers. `fn4-door` | Locked, behind Chad's shoulder. Twice | `say` life.ts (search `sayLine`); the answer: chat.ts:73 | Thursday 4:57 PM, dusk | **Chad hair** | As it is, but it shows today's Chad: don't |
| 5 | 10.37 to 11.90 | 311 to 356 | One woman turns round to the lens; her eyes become hearts. `fn5-fans` | 1.35 m in front of her, closing to 1.2 m. Slow motion (0.45) | `fanStage` main.ts:1422, `fanEligible` 1414, `fanPress` 1413 | Friday 9 PM, inside | **People variety** | As it is, with today's crowd |
| 6 | 11.90 to 13.93 | 357 to 417 | They come at him from all sides, hearts and phones. `fn5-fans` | 1.3 m behind his eyes (0.6 m if a wall or a fan is in the way), still. Double speed. In this view he is not drawn | The same press; `view('first')` | The same | **People variety** | As it is, with today's crowd |
| 7 to 9 | 13.93 to 15.97 | 418 to 478 | Three stills: the sunglasses, the lapel, the party guest's face. `fn7-photos`, `fn7b-bomb` | 1.3 m from him, among the fans; then 1.1 m from the party guest | The fans' first two flashes: `fans().photos` main.ts:1412; the spin: `social` main.ts:1674 | The same | **Chad hair**, **People variety** | As it is, but it shows today's Chad: don't |
| 10 | 15.97 to 18.50 | 479 to 554 | The party guest dances up to the wrong group. Hands go to a head. `fn8a-table` | Square to them, 2.6 to 3.8 m, still | `social(seconds)` main.ts:1674 runs the guest ahead unseen; the lines: `PARTY_GROUP`, `PARTY_GROANS` onfoot-social.ts:263 to 270 | The same | **People variety** | As it is, with today's crowd |
| 11 to 13 | 18.50 to 22.30 | 555 to 668 | He dances up to Chad. The talk panel offers "Nice moves!". Chad's face: nothing. "Tough crowd!" `fn8b-you`, `fn11-face` | Side on to both of them, still; Chad's face from 1.1 m; back. The end twice | `PARTY_YOU`, `PARTY_IGNORED` onfoot-social.ts:264, 267; the panel is the game's own | The same | **Chad hair**, **People variety**. Glass chat boxes: the panel's look only | As it is, but it shows today's Chad: don't |
| 14 | 22.30 to 23.60 | 669 to 707 | Chad in a ring of light. The whole bar throws its arms up behind him; he touches his sunglasses for them. `fn9a-cheer` | Over the bar, 2.3 m up, drifting down 0.1 m | A goal at 21:07:26.9 of the screens' week 51 (worked out from engine/sim/tv.ts:144); `setWeek` life.ts:1744, `crowdAt` 1873 | Friday 9:07 PM | **Chad hair**, **People variety** | As it is, but it shows today's Chad: don't |
| 15 | 23.60 to 24.60 | 708 to 737 | What they were cheering: GOAL on the big screen. `fn9b-screen` | The front row, looking up; a slow zoom in the edit | The same goal; the banner: engine/sim/broadcast.ts:118 | The same | **People variety** | As it is, with today's crowd |
| 16 | 24.60 to 25.37 | 738 to 760 | One patrol car goes past under the bar's lit sign, side on, red and blue. `fn10-siren` | Across the street, 3.2 m up, square to the front, drifting 0.5 m | Pursuit on Anaheim's streets: `start` Game.ts:1224; one car: `spawnCop` traffic/Traffic.ts:172, driven by `pursue` anaheim/LocalTraffic.ts:111 | The game's Live sky, 7:52 PM in June | Neon pass 3 or 4, for the street's look only | As it is |
| 17 to 19 | 25.37 to 26.93 | 761 to 807 | The crowd looks at the lens; the party guest; Chad's face. They breathe. `fn9b-screen`, `fn8b-you`, `fn11-face` | Still, with a slow zoom. Twice | The crowd watching the screen, filmed from under it | Friday 9 PM | **Chad hair**, **People variety** | As it is, but it shows today's Chad: don't |
| 20 | 26.93 to 28.33 | 808 to 849 | His hand, the glint: "Alright, gotta run." `fn11-face` | 1.1 m from his face, still | `fanPress`; the line: `CHAD_BYE` fan-club.ts:82 | Friday 9:12 PM | **Chad hair**, **People variety** | As it is, but it shows today's Chad: don't |
| 21 | 28.33 to 29.33 | 850 to 879 | He jogs down the side of the Rovente at the lens; the wing goes up for him. `fn13-jog` | By the wheel stop in front of the car, 1.3 m up, still. 1.2 times real speed | `stepFrames` with the stick held, main.ts:1442 (1474 on the doors branch); the door: engine/car-door-walk.ts, `HOLD_M` 2.4 | Friday 4:36 PM: the same sun as the street's sky | **Chad hair**; **Doors** (the wing) | Without the doors only: the same, the door stays shut |
| 22 | 29.33 to 30.37 | 880 to 910 | Shot 1's street, the last of the light: the Rovente whole in one lane, one patrol car whole in the next, 9 m back. `fn12a-run` | 24 m behind the Rovente, closing to 22.8 m. 1.5 times real speed | As 16; the rails ride with the car (`rig` on `car`) | Live sky, 7:52 PM in June | Neon pass 3 or 4, for the street's look only | As it is |
| 23, 24 | 30.37 to 33.13 | 911 to 993 | From the front: both cars whole, the patrol car's light bar clear beside him. A flash: the police's photo. `fn12b-picture` | 11.4 m ahead of the car, falling back to 10.4 m; the last frame is held as the photo | The same | The same | Neon pass 3 or 4, for the street's look only | As it is |
| 25 | 33.13 to 35.90 | 994 to 1076 | The end card (below) | | The owner's own card, as `cut_promo.py` re-sets it | | | |

**The merges in one line.** The Fan Club is in the main line already. Chad's looks (`claude/chad-hair-2026-12-21`): 2 to 4, 7 to 9, 11 to 14, 18 to 21. The crowd (`claude/people-variety-2026-12-21`): 5 to 15, 17 to 20. The doors: 1 and 21. Neon pass 3 or 4: the look of 1, 16, 22 to 24. The glass chat boxes: the look of the panel in 11. Cops & Robbers: nothing.

**Capture order.** 16, 22, 23 and 24 (`fn10-siren`, `fn12a-run`, `fn12b-picture`) work on today's build and wait only if we want the newer street. Everything in the bar waits for the crowd merge: then choose the `crowd` seed again, once, for all of them.

**Chad's third look.** The hair (black, slicked) and the diamond watch are done on that branch; the thick black designer sunglasses, the black and white double-breasted suit, the white pocket square and the diamond studs (owner, about 7:45 PM PT) are being built on it. Captured before that merge, he is an old Chad. The stand-in pictures still show the navy suit. Kate's new look comes on the same branch: she may be in the bar's crowd. The watch is on his left wrist; the hand that goes to the sunglasses is his right.

**Two more branches touch these drives.** Faster cars (`speed`): shots 1, 16, 22, 23 were run on that code too: same framing, and the car in 1 stops earlier. Pursuit crazier: 16, 22 and 23 run the same on its code; its fast heat, spikes and helicopter come later than these two-second drives, but look at the reference frames for anything new in the sky.

**The other trailers.** T3 keeps Harbor Boulevard and the wing. T1 has an ordinary door, T2 leaves Harbor. T3's cards are in chat glass, not T2's slam type.

## Every word on screen

All inside x 64 to 944, y 200 to 1520. The shortest is up 1.2 s. Boxes are the planned ones; the cut hangs each bubble over the head of whoever says it, holds it still, and says so if it would cover a face.

| Words | Frames | Seconds | Up for | Place (x, y, x, y) | Who |
|---|---|---|---|---|---|
| Friday night / in OC | 4 to 58 | 0.13 to 1.97 | 1.83 s | 72, 216, 817, 537 | card |
| …Tough crowd. | 126 to 168 | 4.20 to 5.63 | 1.43 s | 252, 801, 810, 930 | Chad |
| Do you know / who I am? | 171 to 230 | 5.70 to 7.70 | 2.00 s | 64, 419, 502, 610 | Chad |
| Not sure. / Ask at the bar. | 251 to 310 | 8.37 to 10.37 | 2.00 s | 460, 579, 939, 770 | Security |
| Wait. Is that CHAD? | 317 to 356 | 10.57 to 11.90 | 1.33 s | 201, 341, 879, 470 | her |
| OMGGGG can I / get a picture?! | 358 to 417 | 11.93 to 13.93 | 2.00 s | 162, 204, 847, 458 | the fans |
| You gotta see this! | 483 to 522 | 16.10 to 17.43 | 1.33 s | 369, 531, 944, 650 | the party guest |
| Not again... | 519 to 554 | 17.30 to 18.50 | 1.20 s | 136, 681, 524, 800 | a guest |
| Ayyy! My guy! / Watch this move! | 556 to 615 | 18.53 to 20.53 | 2.00 s | 401, 464, 944, 650 | the party guest |
| Tough crowd! | 632 to 668 | 21.07 to 22.30 | 1.23 s | 445, 521, 944, 650 | the party guest |
| Alright, gotta run. | 811 to 849 | 27.03 to 28.33 | 1.30 s | 290, 391, 909, 520 | Chad |
| They want a / picture too. | 944 to 993 | 31.47 to 33.13 | 1.67 s | 72, 216, 836, 537 | card |
| COMING SOON | 1000 to 1071 | 33.33 to 35.73 | 2.40 s | 69, 1093, 938, 1239 | end card |
| ON iPHONE | 1000 to 1071 | 33.33 to 35.73 | 2.40 s | 295, 1262, 714, 1304 | end card |
| Ultra graphics, Chad and his car sold separately. | 1000 to 1071 | 33.33 to 35.73 | 2.40 s | 112, 1440, 896, 1471 | end card |

One of the game's own panels is in the picture too, not drawn by us: the talk panel in 11 (frames 555 to 615: "Ayyy! My guy! Watch this move!", "Nice moves!", "Type your own"). A line of CSS holds it inside x 64 to 944, above y 1500.

**About the bubbles, plainly.** The game's own bubbles are 14 points high, too small in a feed, and the game picks most lines at random. So they are hidden for the capture and the cut draws the game's words two to three times as big, in the game's coming glass style. Every line is in the game's code. Four things are the cut's doing: which of the game's lines is used where the game picks one of several; "Do you know who I am?" is a player's own question, and the game does answer it like that; the party guest's "Tough crowd! Okay, I'm out!" is cut to its first half; and "Alright, gotta run." is what Chad says when he leaves his fans, here said at the siren. No names are shown, because the guests' names change from night to night.

**Also readable in the picture**, from the game's own world: GOAL and the score on the screens (15), the Vega & Vinnie's sign (16), OC on caps, and the neon shop names on Harbor (1, 22 to 24). All of them are the game's own inventions. Look for anything else on the reference frames.

## Every sound

No recordings anywhere. `sound.py` makes the track from `cut.json`; levels are peaks before the master (-14 LUFS, under -1.5 dB true peak). The names are the ones in `cut.json`.

| Seconds | Frame | Sound | Level | Where it comes from |
|---|---|---|---|---|
| 0.00 to 3.57 | 0 to 106 | **Halftime Strut** from bar 9, beat 1: the riff (his theme); stops dead | -3 dB | as venue-music.ts plays it |
| 0.00 to 1.03 | 0 to 30 | `roll-in`: the Rovente rolls in and settles | -21 dB | the game's V8 (AudioEngine.ts engineVoice) |
| 0.00 to 2.03 | 0 to 60 | `air-1`: the evening, very low | -34 dB | made for the cut |
| 0.50 | 15 | `door`: the latch, then the gas strut breathing out | -5 dB | the doors branch (AudioEngine.ts latch) |
| 2.80 | 84 | `glint-1`: the glint, half a beat after beat 5 | -9 dB | the Fan Club's glint |
| 3.57 to 5.63 | 107 to 168 | `lot-air`: an empty car park: only the freeway, far off | -32 dB | the lot's freeway |
| 3.83 | 115 | `cricket-1`: one cricket | -20 dB | made for the cut |
| 4.20 | 126 | `pop-tough`: his bubble pops up | -20 dB | made for the cut |
| 4.63 | 139 | `cricket-2`: and again, under the line | -20 dB | made for the cut |
| 5.63 to 10.37 | 169 to 310 | **Patio Lights** from bar 9, beat 1: the bell tune (hold music: the world when he is not the hero); cut off by the next tune | -13 dB | highpass 260, lowpass 3400: a small speaker by a door |
| 5.63 to 10.37 | 169 to 310 | `door-air`: outside the back door | -34 dB | the lot's freeway |
| 5.63 to 10.37 | 169 to 310 | `door-crowd`: the bar behind the door | -33 dB | the bar's crowd |
| 5.70 | 171 | `pop-who`: his bubble | -16 dB | made for the cut |
| 7.87 | 236 | `cricket-2b`: the guard thinks about it | -24 dB | made for the cut |
| 8.37 | 251 | `pop-ask`: Security's bubble | -15 dB | made for the cut |
| 10.37 to 24.60 | 311 to 737 | **Halftime Strut** from bar 25, beat 1: the last chorus (inside, with every cut on its beat); runs on behind the wall | -3 dB | the bar's jukebox speaker (audio.ts:142: highpass 170, peak 1300 +4 dB, lowpass 5200) mixed half and half with the clean tune, and the bar's own 0.8 s room (audio.ts impulse) at -14 dB |
| 10.37 to 24.60 | 311 to 737 | `room`: the bar at nine | -27 dB | the bar's crowd |
| 10.37 | 311 | `glint-2`: somewhere across the room, his glint | -14 dB | the Fan Club's glint |
| 10.57 | 317 | `pop-wait`: her bubble | -15 dB | made for the cut |
| 10.73 | 322 | `hearts`: her eyes turn to hearts | -13 dB | the bar's spark |
| 11.90 to 13.47 | 357 to 403 | `feet`: all of them, coming | -9 dB | made for the cut |
| 11.93 | 358 | `pop-omg`: the fans' bubble, the big one | -14 dB | made for the cut |
| 13.93 | 418 | `shutter-1`: a photo, on the beat | -7 dB | the Fan Club's camera |
| 14.43 | 433 | `shutter-2`: a photo, on the beat | -7 dB | the Fan Club's camera |
| 14.93 | 448 | `shutter-3`: a photo, on the beat | -7 dB | the Fan Club's camera |
| 16.10 | 483 | `pop-table`: the party guest's bubble | -14 dB | made for the cut |
| 17.30 | 519 | `pop-not`: the table's bubble | -12 dB | made for the cut |
| 17.37 | 521 | `groan`: somebody at the table | -5 dB | the bar's groan |
| 18.53 | 556 | `pop-ayyy`: the party guest's bubble | -13 dB | made for the cut |
| 18.70 | 561 | `panel`: the talk panel comes up | -15 dB | the bar's tick |
| 20.63 | 619 | `cricket-3`: the same cricket, indoors | -17 dB | made for the cut |
| 21.07 | 632 | `pop-out`: the party guest's bubble | -14 dB | made for the cut |
| 22.50 | 675 | `cheer`: the whole floor | -6 dB | the bar's cheer (audio.ts) |
| 22.50 | 675 | `glint-3`: his hand to his sunglasses, for them | -13 dB | the Fan Club's glint |
| 23.60 to 24.60 | 708 to 737 | `tv`: the commentary on the screen, no words | -25 dB | the bar's wordless commentary |
| 24.10 to 24.60 | 723 to 737 | `siren-far`: far off, under the cheer | -24 dB | the game's siren (AudioEngine.ts:185) |
| 24.60 to 25.37 | 738 to 760 | **Halftime Strut** from where it was, running on (heard through the bar's wall, 22 m away); stops dead | -8 dB | the jukebox speaker with leak 0.31, 22 m from the door (audio.ts:283: lowpass 640 + 4560 x leak) |
| 24.60 to 25.37 | 738 to 760 | `siren-near`: past the sign, left to right | -13 dB | the game's siren (AudioEngine.ts:185) |
| 25.97 | 779 | `clink`: somebody puts a glass down | -22 dB | the bar's glass |
| 26.93 | 808 | `glint-4`: the last glint | -10 dB | the Fan Club's glint |
| 27.03 | 811 | `pop-gotta`: his bubble | -19 dB | made for the cut |
| 27.83 to 31.40 | 835 to 941 | **Halftime Strut** from bar 8, beat 4: the drum fill, so bar 9 lands on the cut (the getaway); winds down like a tape over the next 9 frames | -3 dB | as venue-music.ts plays it |
| 28.33 to 29.33 | 850 to 879 | `steps`: his shoes on the asphalt, jogging | -15 dB | made for the cut |
| 28.33 to 29.33 | 850 to 879 | `siren-jog`: the siren, a street away | -27 dB | the game's siren (AudioEngine.ts:185) |
| 28.77 | 863 | `door-2`: the wing goes up for him | -8 dB | the doors branch (AudioEngine.ts latch) |
| 29.23 to 31.40 | 877 to 941 | `engine-run`: the Rovente, flat out | -17 dB | the game's V8 (AudioEngine.ts engineVoice) |
| 29.33 to 31.40 | 880 to 941 | `siren-run`: one unit, right behind | -17 dB | the game's siren (AudioEngine.ts:185) |
| 30.20 | 906 | `pass`: the camera goes round to the front | -8 dB | the game's pass-by |
| 31.40 | 942 | `shutter-4`: the police's photo | -5 dB | the Fan Club's camera |
| 31.43 to 32.73 | 943 to 981 | `siren-down`: the siren runs out of breath | -13 dB | the siren's two voices, running down (made for the cut) |
| 33.13 to 35.17 | 994 to 1054 | **Halftime Strut** from bar 9, four beats (the card); into the last chord | -5 dB | as venue-music.ts plays it |
| 35.17 | 1055 | `last-chord`: one last hit on the tune's own instruments: kick, bass, organ, lead, A minor | -3 dB | one last chord on the tune's own instruments |
| 35.30 | 1059 | `cricket-4`: the cricket has the last word | -24 dB | made for the cut |

The quiet is a sound here: after the stop at 3.57 s only a far freeway and a cricket; from 25.37 to 26.93 s one glass over the room at about -45 dB (measured -45.3), so a pause never reads as a fault. The master is a limiter and one plain gain. Do not run `loudnorm` over it again: it would lift the quiet and kill the jokes.

### The music: how the cut gets it as WAV

The game has no music files. `src/onfoot/engine/venue-music.ts` plays every note with Web Audio while you stand there. `venue_music.py` is that score in numpy: the same note tables, chords, envelopes and filters, and the same seeded variation in each bar.

    python3 -B venue_music.py <work dir>      # halftime-strut.wav (65.1 s loop and 1.5 s of tail), patio-lights.wav (80 s); 48 kHz, 24 bit, stereo
    python3 -B sound.py <work dir>            # renders both itself, adds every effect, writes friday-night.wav, 35.90 s

| Tune | When | From |
|---|---|---|
| Halftime Strut (Vega & Vinnie's, 118 a minute, A minor) | 0.00 to 3.57 s | bar 9: his theme |
| Patio Lights (Diamond Boulevard, 96 a minute) | 5.63 to 10.37 s | bar 9, quiet, through a small speaker |
| Halftime Strut | 10.37 to 25.37 s | bar 25, the last chorus; outside with the siren it is behind a wall |
| Halftime Strut | 27.83 to 31.40 s | the fill, then bar 9 |
| Halftime Strut | 33.13 to 35.17 s | bar 9, four beats, one chord |

It is a port, not a recording of the game, and nobody has listened to the two side by side yet. To compare, record a minute of the bar in a quiet browser and play them side by side.

## The end card

Frames 994 to 1076 (33.13 to 35.90 s), the same family as T1 and T2: the owner's OC ULTRA / TOP SPEED logo from his v60 trailer, 840 px wide round (504, 820), on his own dark blue. COMING SOON, ON iPHONE and one small line, "Ultra graphics, Chad and his car sold separately.", from frame 1000. All of it fades from frame 1069. His card's store line is left out, as in the promo.

The small line is new tonight: the project rule now says pictures that show the Ultra mode say it is sold separately, and every shot here is in Ultra. T1 and T2 need the same line about the graphics. It names no price and no store.

## Captured frames

| Shot | Frames | Shown in |
|---|---|---|
| `fn1-wing` | 61 | Wing |
| `fn2-hero` | 77 | Hero, Alone |
| `fn4-door` | 71 | Door |
| `fn5-fans` | 107 | Wait, Stampede |
| `fn7-photos` | 4 | Photo 1, Photo 2 |
| `fn7b-bomb` | 3 | Photo 3 |
| `fn8a-table` | 76 | Table |
| `fn8b-you` | 87 | You, No reply, Frozen |
| `fn9a-cheer` | 39 | Cheer |
| `fn9b-screen` | 40 | Screen, Stare |
| `fn10-siren` | 24 | Siren |
| `fn11-face` | 40 | Nothing, Beat, Gotta run |
| `fn13-jog` | 30 | Jog |
| `fn12a-run` | 31 | Run |
| `fn12b-picture` | 31 | Picture, Photo 4 |
| **Total** | **721** | the limit is 750 |

Reused: `fn2-hero`, `fn5-fans`, `fn8b-you`, `fn9b-screen` and `fn11-face` are each cut twice or more. On top, not kept: about 470 frames on foot while the room settles, most of them drawn at a quarter of the size, and 30 full ones before each of the four drives. `fn1b-wing-shut` (61) is captured only if the doors have not merged, in place of `fn1-wing`.

Time: the first trailer took about 3.5 s a frame and 3 min to load a shot (`control/trailer/TRAILER_PLAN.md`). That makes this roughly an hour and a half, one shot at a time on a quiet machine. An estimate, not a measurement.

## The missing hook

**None in the game.** The capture tool needs one, because for a shot on foot it only steps you, the doors and the camera: the guests, the fans, the party guest and the screens stand still. With the patch a shot can bring a script (`onfoot.run`) that calls the page's own test hooks and lets the page's own frame loop run on the tool's clock. The patch also adds: `settings` (who you are), `stick` (a yield in the script that makes him jog, through the page's own `stepFrames`), `css` (move a panel), `pace` (slow and fast motion), `street` (Pursuit in Anaheim) and `unit` (one patrol car, so many metres behind, with its driver from the first step: without `pursue` it stopped dead, which the first plan missed).

## How to capture

1. Take `tools/trailer/capture.mjs` and `shots.mjs` from `claude/trailer-promo-2026-12-16`.
2. From the repo's root, `git apply` T1's `capture-rig.patch`, then this folder's `capture-walk.patch`. T2's patch fits before, between or after (three orders tested on copies).
3. Copy T1's `rig.mjs` and this folder's `walk.mjs` to `tools/trailer/`. Append this folder's `shots.mjs` to `tools/trailer/shots.mjs`; it adds itself to `PROMO_SHOTS`.
4. The web build, so no sponsor's billboard exists in it. On foot, Chad needs the pack's test switch (`packTest`): the shots set it, and only a test-mode build honours it, as the artifact build is. On the road the tool already turns the owner's garage on.
5. Look before you spend: `node tools/trailer/capture.mjs --build=dist --shot=fn2-hero --at=0,30,45,60 --out=<dir>`, and so on:

| Shot | `--at=` | It is right when |
|---|---|---|
| `fn1-wing` | 0,28,60 | The car is whole; at 60 the wing's tip is at the blossom's petals |
| `fn2-hero` | 0,30,45,60 | 0: the watch fills the middle. 30: his face. 45: his hand is up. 60: he is the only person in the picture |
| `fn4-door` | 21,60 | Both faces are clear |
| `fn5-fans` | 0,30,45,70,106 | She faces the lens with heart eyes by 30; at 70 nobody blocks the lens; three or more faces at 106 |
| `fn7-photos` | 0,1,2,3 | Pick the better of each pair (the cut uses 1 and 3) |
| `fn7b-bomb` | 0,1,2 | The party guest's face fills it and Chad's sunglasses show behind (the cut uses 1) |
| `fn8a-table` | 12,58 | Hands are on a head at 58; `capture.json` says the line was "You gotta see this!" |
| `fn8b-you` | 20,65,83 | The panel is inside x 64 to 944 and its line is the bubble's; no panel at 65 |
| `fn9a-cheer` | 2,24 | Arms down at 2, up at 24 |
| `fn9b-screen` | 1,8,25 | They look at the lens, arms down, at 1 and 8; GOAL is on the screen at 25 |
| `fn10-siren` | 6,12,17 | One patrol car crossing under the sign, its bar lit; no hedge or sign post over it |
| `fn11-face` | 4,22 | Nothing at 4; the hand at 22 |
| `fn13-jog` | 0,15,29 | He is whole and running; at 29 the wing is up beside him. A guest in the far car park may be dressed as Chad: keep him out |
| `fn12a-run` | 0,30 | Both cars whole, the blossom above |
| `fn12b-picture` | 0,30 | 30 is the photo: both cars whole, the light bar clear, headlights not two flat discs |

6. Cast the crowd. `crowd` is one number for all the bar shots, so the same people are in all of them. If the party guest does not read, or two of the same woman stand in front, change it in every shot and look again. `capture.json` says who was picked and what they said.

## How to cut

    python3 -B sound.py <work dir>
    python3 -B cut_friday.py --frames=<dir> --sound=<work dir>/friday-night.wav --work=<work dir> --out=<file.mp4> --sheet=<sheet.jpg>

It runs with shots missing (a dark card with the name). Read its "to look at" list: short captures, page errors, collisions, lens flares, a second patrol car, a party guest who changes, a bubble over a face.

## What could go wrong

| What | How you would see it | What to do |
|---|---|---|
| The real room is not my stand-in: a lamp, a post or a guest in the lens | On the reference frames | Change `crowd`; else move the lens 20 cm in the shot |
| The four nearest women all have their backs to him | She never faces the lens in 5 | The script already moves him to find one side-on; else change `crowd` |
| A guest in the room is dressed as Chad (one in seven is, see below) | Two Chads | The scripts send them home; if one slips through, change `crowd` |
| The party guest changes between shots | The cut says so | Same `crowd` in all; they are picked while Chad stands at the door |
| The goal moves (somebody edits `tv.ts`) | No arms up in 14 | Find the next goal with the page's `tv()` hook and change `from` in `fn9a` and `fn9b` |
| Pursuit busts a slow driver, and these drives are slow | BUSTED over the picture | It should not: the first 8 s of a run are free (`BUST_GRACE`, Game.ts:144), the streets have no minimum speed, and each shot is over by then. `capture.json` logs `over`; the cut reports it |
| The joke pauses look like stutter | 3, 4 and 13 show each frame twice | Capture 3 at full rate: 31 frames more. That is 752, so first take the last, unused frame off `fn10-siren` and `fn9b-screen`: 750 |
| Neon pass 4 changes the street | The picture in 1 or 22 is weaker | Only the lens needs a look: positions are the street's |
| The watch is hidden by the new cuff | 2, frames 0 to 9 | Move the lens 5 cm down; if it is covered, start the push at frame 20 of the shot |
| The Rovente is parked in another stall after a merge | The jog's log says "the car is not where the plan has it" | Move `door` and the lens in `fn13-jog` by the same amount |
| A fan stops in front of the lens in 6 | A dark shape over the picture | The script steps nearer when a fan's way passes within a metre; else change `crowd` |
| Flashing | Photo flashes: never more than two in a second. The patrol car's bar flickers seven times a second (the game's own) for 0.8 s in 16 and 2 s in 22 and 23, small in the picture | If a platform warns, slow the bar in the edit by holding frames |
| Somebody asks if the bar really goes quiet for a siren | It does not. The stare is the crowd watching the screen, filmed from under it | It is a film cut and no words claim it. Do not describe it as a feature |

## For the game (found on the way)

- **One guest in seven is dressed as Chad**, in the bar and in the car park: the crowd is cast from seven characters and he is one of them (`CROWD_CAST`, cast.ts:327; my stand-in crowd of 60 had eight). With "Wait. Is that CHAD?" on screen, a room with several of him spoils the joke for players too. Suggestion: leave `chad` out of the casting while the player is Chad (`crowdPerson`, cast.ts:333, called at crowd.ts:365; the car park: lotfolk.ts:81 and 151).
- **The dark line round the car on wet streets** that T1 found: T1's rig hides it in these four drives as well. The one-line fix in the game is in T1's plan.

## Checked, and not checked

Checked, without a browser, on the game's own code in Node (floor plan, walking grid, Fan Club, party guest, street graph, car physics, street traffic and the patrol car's driver), over a simple stand-in crowd:

- All eleven scripts on foot ran on five different crowds and kept exactly their frames (55 of 55). No bubble covers a face in any of the five.
- The four street shots ran frame by frame on today's cars, on the faster cars and on the crazier Pursuit: one patrol car, no touch, no red light, both cars whole in 22 and 23.
- The three capture patches apply together in every order tried, and the tool's syntax is good.
- The sound: -14.2 LUFS, -1.9 dB true peak; the cuts on a beat land within 17 ms of the kick; the quiet measures -45 dB.
- The animatic was cut start to finish with the real cut script and the real sound.

What the review's notes turned into: every one was taken. Three were changed because the simulation showed something better or something wrong:

- **The patrol car stood still in the first plan** (nobody had noticed): spawned without its driver it stops on the first step. The patch now gives it one.
- **The suggested lens for 23** hid about half the patrol car behind the Rovente. Both cars are whole in the one used, with the light bar clear.
- **The lens 1.3 m behind his eyes in 6** put a fan's back over the picture in one crowd of five, so the script steps nearer when a fan's way passes within a metre.

Not checked: any real frame. Light, faces, the glass style, the new Chad and the exact people are unknown until the reference frames.
