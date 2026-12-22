# T2 "Heat 5": the plan

9:16, 1080 x 1920, 30 fps, 697 frames, 23.23 s. A hype edit for Shorts, Reels and TikTok, cut to "Shadow Circuit".
Second version, 2026-12-21 (Pacific), after the review. Nothing has been captured: every framing was checked in wireframe,
in Node, on the game's own code (see "What was checked").

**Files here:** `shots.mjs` (append to `tools/trailer/shots.mjs`), `capture-t2.patch` (two lines for `capture.mjs`),
`captions.json`, `cut.json`, `post.md`, `storyboard.jpg` (one wireframe per cut, with the real words), and `cut_t2.py`, a cut
script that follows the two JSON files.

## The idea

Five heats, five freeways, five cars, 23 seconds: every heat opens on the same picture, the lens in front of your car
looking back over the roof, so you count the light bars behind you: one, three, three, four, five. Each heat then adds one
thing you haven't seen: the box-in, the spikes, the helicopter's searchlight, the fighter jets. After the jets that same
picture has nobody in it, under COMING SOON, and when the clip loops everybody is back: RUN.

## The first two seconds, frame by frame

| Frames | Seconds | On screen |
|---|---|---|
| 0 | 0.00 | The thumbnail. Sunset on the 5: the Ice Blue Hypercar head on at 203 mph and five light bars in one row behind it. RUN. is up at full size, the hit lands, five sirens are at the top of their sweep |
| 1 to 3 | 0.03 to 0.10 | Held, so the count reads |
| 4 to 25 | 0.13 to 0.83 | It moves: the pickup and the van come into frame and drop back between the bars |
| 26 to 28 | 0.87 to 0.93 | The picture whips left |
| 29 to 43 | 0.97 to 1.43 | Beat 2. Low beside your front wheel: a patrol car on the next lane's edge, another in yours. Pickup and semis go by. RUN. goes out on the cut |
| 44 to 57 | 1.47 to 1.90 | Beat 3. The driver's seat: a wall of police lights ahead. No words |
| 58 to 59 | 1.93 to 1.97 | Beat 4. Cut away before we see what happens: STEAL THE BAG |

What happens at that wall is answered at 18.4 to 19.4 s.

## Beat map

"Shadow Circuit": 124.0 BPM, a beat every 0.4839 s. The clip is one unbroken stretch, 12 bars, from 89.032 s to 112.258 s
of the file, so the last bar runs into the first. Every cut but one is on a beat (cut 28 is on the half beat), never more
than 16.1 ms from it. The grid is the first version's; no cut moved.

| Beats | Seconds | What |
|---|---|---|
| 0 to 4 | 0.00 to 1.93 | The hook: RUN. |
| 4 to 8 | 1.93 to 3.87 | The steal. The touch is on beat 6 |
| 8 to 14 | 3.87 to 6.77 | Heat 1, on the track's own accent. The bumper tap is on beat 12 |
| 14 to 20 | 6.77 to 9.67 | Heat 2. The box-in on beat 16, the near miss counted on beat 18 |
| 20 to 28 | 9.67 to 13.53 | Heat 3. The spikes on beat 22, the token on 23, its power on 24 |
| 28 to 34 | 13.53 to 16.47 | Heat 4. The searchlight's view on beat 29, past the truck on beat 33 |
| 34 to 39 | 16.47 to 18.87 | Heat 5. The jets' radio call starts under it |
| 39 | 18.87 to 19.37 | The still beat: no music, no words on screen, quarter speed, from straight above; the end of the radio line, alone |
| 40 | 19.37 | The jets, on the track's second accent. The lights fall away |
| 42 to 48 | 20.33 to 23.23 | The end card. The clip loops at beat 48 |

The cuts get shorter as the heat climbs: 29, 22, 19, 18, then 15 frames on average.

### Why this track, and how it was measured

The three files were decoded to 48 kHz and measured with numpy: a short-time Fourier transform (1,024 samples, 5 ms steps),
the rise in level between frames in five bands, a comb search over 60 to 200 BPM in 0.25 then 0.01 steps for the tempo, the
rise folded onto the bar to find the downbeat, and ffmpeg's EBU R128 meter for loudness.

| Track | Tempo | Loudness | What it does | For this clip |
|---|---|---|---|---|
| Shadow Circuit | 124.0 BPM | -10.8 LUFS, range 0.6 | A kick on every beat from 0.000 s, claps on 2 and 4, a melodic accent every 8 bars, the two strongest at its bars 49 and 57 | **Chosen.** Already the game's own chase music when a patrol car is within 60 m; the beat never stops, so it can be cut to and looped |
| Midnight Runout | 120.0 BPM | -18.9 LUFS, range 8.8 | 25 s: a build to 16.0 s, a break, one hit at 18.0 s, then 6 s of decay | One drop, no groove after it, can't loop, and the 2026-12-06 trailers already used it |
| Shadow Briefing | 96.0 BPM | -16.9 LUFS | Sparse, cool | Too slow |

Shadow Circuit has no drop of its own (its loudness moves 0.6 LU), so the edit makes one: each heat opens the sound wider
(the table under "Every sound"), beat 39 is cut to silence, and the track's own accent is the hit.

## The cuts

All of it is graphics setting **Ultra**, 1080 x 1920, no HUD except in cut 26's phone. "Capture: frames" is `cut.json`'s
source. Speed is captured, not made in the edit, so slow motion is real frames.

| Cut | Seconds | Frames | What is seen | Camera and move | Capture: frames | Speed | In |
|---|---|---|---|---|---|---|---|
| 1 | 0.00 to 0.97 | 0 to 28 | Everything behind you at 203 mph: five light bars in one row across the freeway (Heat 5, seen early) | THE COUNT FRAME: 9.2 m ahead of you, 2.6 m up, looking back over your roof, creeping in; 50 deg. All five bars at one height, 202 to 229 px apart | t2-h5: 0 to 25, first held +3 | 1 | match |
| 2 | 0.97 to 1.47 | 29 to 43 | Flanked: a patrol car on one side, your flank on the other | Low by your left front wheel, looking back down your flank, sliding in 0.9 m; 58 to 54 deg | t2-h5: 26 to 39, first held +1 | 1 | whip-left |
| 3 | 1.47 to 1.93 | 44 to 57 | The driver's seat, a wall of police lights ahead | The game's own driver's seat | t2-h5: 40 to 53 | 1 | cut |
| 4 | 1.93 to 2.90 | 58 to 86 | Neon Anaheim, State College Boulevard: closing on the car under the gold beam | Behind your left shoulder, 7.6 m back, 2.2 m up, closing to 6.4 m; 62 deg | t2-steal: 0 to 28 | 1 | punch |
| 5 | 2.90 to 3.87 | 87 to 115 | The touch: gold turns blue, his light bar wakes, you pull away | In front of both cars, 11.5 m ahead, 1.8 m to your right, looking back; eases into the count frame; 46 to 50 deg | t2-steal: 29 to 57 | 1 | flash-gold |
| 6 | 3.87 to 5.33 | 116 to 159 | HEAT 1: one patrol car. Sunrise, the 55, Rossini GT | The count frame | t2-h1: 0 to 40, first held +3 | 1 | whip-right |
| 7 | 5.33 to 5.80 | 160 to 173 | Back over your roof: his grille and light bar fill the frame | Over your roof, 1.9 m up, looking back at his grille and bar, sinking; 36 deg; never nearer his bar than 6.3 m | t2-h1: 41 to 54 | 1 | cut |
| 8 | 5.80 to 6.77 | 174 to 202 | The bumper tap: it shoves you forward, and he swings out beside you | 5 m up behind his right shoulder, sinking to 3.6 m; 58 deg | t2-h1: 55 to 83 | 1 | cut |
| 9 | 6.77 to 7.73 | 203 to 231 | HEAT 2: three. Day, the 405, Folata | The count frame | t2-h2: 0 to 25, first held +3 | 1 | cut |
| 10 | 7.73 to 8.23 | 232 to 246 | THE BOX-IN: one level with your door, one on your bumper, a big rig closing the other side | In front, 14.6 m ahead and 4.3 m up, looking back at all of it, closing in; 58 deg | t2-h2: 26 to 40 | 1 | cut |
| 11 | 8.23 to 9.20 | 247 to 275 | Quarter speed: the slit between the big rig and your flank | A hand off your right flank, 0.95 m up, looking back into the slit; 58 to 52 deg | t2-h2: 41 to 69 | 1/4 | cut |
| 12 | 9.20 to 9.67 | 276 to 289 | Double speed: out the other side | Low chase, 6.8 m back, opening 70 to 76 deg | t2-h2: 70 to 83 | x2 | cut |
| 13 | 9.67 to 10.63 | 290 to 318 | HEAT 3: three, two of them heavy SUVs. Sunset, the 91, Vela E | The count frame | t2-h3: 0 to 25, first held +3 | 1 | cut |
| 14 | 10.63 to 11.13 | 319 to 333 | THE SPIKES across your lane, the gold token over the clear one; you slide over | Behind your left shoulder, 2.3 m up; 62 deg | t2-h3: 26 to 40 | 1 | cut |
| 15 | 11.13 to 11.60 | 334 to 347 | At the strip itself: token in hand, you go through the gap and past the lens | On the road by the strip, knee high, turning with you as you go by: the whip is in the camera; 56 to 64 deg | t2-h3: 41 to 54 | 1 | cut |
| 16 | 11.60 to 12.10 | 348 to 362 | Clear Path used: the driver waves traffic aside | The game's own driver's seat | t2-h3: 55 to 69 | 1 | flash-cyan |
| 17 | 12.10 to 12.57 | 363 to 376 | From above: cars ahead start to move over | High chase, 3.4 m up and rising; 64 deg | t2-h3: 70 to 83 | 1 | cut |
| 18 | 12.57 to 13.53 | 377 to 405 | Double speed: the road opens, left and right | The same move on, up to 5.8 m | t2-h3: 84 to 112 | x2 | continuous |
| 19 | 13.53 to 14.03 | 406 to 420 | HEAT 4: four, in one row. Night, rain, the 57, Tempesta | The count frame | t2-h4: 0 to 11, first held +3 | 1 | cut |
| 20 | 14.03 to 14.50 | 421 to 434 | THE SEARCHLIGHT: from the helicopter's place, its light on you, the pack closing | 34 m up behind you, looking down, drifting across: the helicopter's view; 48 deg | t2-h4: 12 to 25 | 1 | cut |
| 21 | 14.50 to 15.00 | 435 to 449 | The seat: an armoured truck's lights in your lane | The game's own driver's seat | t2-h4: 26 to 40 | 1 | cut |
| 22 | 15.00 to 15.50 | 450 to 464 | From above and behind: it is not moving over | 3.9 m up, 8.2 m behind you, closing in and sinking; 58 deg | t2-h4: 41 to 55 | 1 | cut |
| 23 | 15.50 to 16.47 | 465 to 493 | From in front of the truck: you burst out from behind it and go by the lens | 10.8 m in front of the truck, 1.2 m up, looking back past its flank, then turning to hold you; 52 to 62 deg | t2-h4: 56 to 84 | 1/4 on its frames 59 to 66 | cut |
| 24 | 16.47 to 17.43 | 494 to 522 | HEAT 5: five in one row. Sunset, the 5, OC Hypercar (the frames of cut 1) | The count frame | t2-h5: 0 to 25, first held +3 | 1 | cut |
| 25 | 17.43 to 17.90 | 523 to 536 | Flanked (the frames of cut 2) | As cut 2 | t2-h5: 26 to 39 | 1 | cut |
| 26 | 17.90 to 18.40 | 537 to 551 | The seat (the frames of cut 3), and over it the same frames as a player sees them: a phone-shaped picture with the game's HUD, wheel and pedals | As cut 3, one frame longer, blurred and dark behind the phone | t2-h5: 40 to 54 | 1 | cut |
| 27 | 18.40 to 18.63 | 552 to 558 | From above: four units across five lanes, one gap | 8.6 m up, 11.5 m behind you, sinking; 58 deg | t2-h5: 55 to 61 | 1 | cut |
| 28 | 18.63 to 18.87 | 559 to 565 | The gap, right there | Behind your right shoulder, 2.1 m up; 62 deg | t2-h5: 62 to 68 | 1 | cut |
| 29 | 18.87 to 19.37 | 566 to 580 | STILLNESS. From straight above, quarter speed: you between two of them | Straight down from 21.5 m, sinking to 19.5 m; 48 deg | t2-h5: 69 to 83 | 1/4 | cut |
| 30 | 19.37 to 20.33 | 581 to 609 | THE JETS. The count frame again: two of them low over the road, and every light falls away | The count frame, snapping from 62 to 50 deg in 8 frames | t2-h5: 84 to 112 | x2 from 99 | cut |
| 31 | 20.33 to 23.23 | 610 to 696 | The same picture holds, the road empty behind you, under the logo; it eases back to the framing of frame 0 | The same camera, easing back to 9.2 m: its last frame has frame 0's framing | t2-h5: 113 to 199 | 1 | continuous |

## The captures: 7, 639 frames

Under the 750 allowed. All are in the cut; 54 are used twice (cuts 1 to 3 are Heat 5 seen early). Each also draws up to 30
frames first that aren't kept, for the picture to settle.

| Capture | Frames | Cuts | Where, car, speed | Time and weather | Waits for | Without it |
|---|---|---|---|---|---|---|
| t2-h1 | 84 | 6 to 8 | CA-55 South at 8,050 m, Rossini GT (red), 73 to 83 mph | sunrise, clear | **nothing: capture it now** | |
| t2-h2 | 84 | 9 to 12 | I-405 South at 8,700 m, Folata (Coast Blue), 98 to 104 mph | day, clear | Pursuit, crazier + speed | hold |
| t2-h3 | 113 | 13 to 18 | CA-91 East at 19,320 m, Vela E (Volt Violet), 128 to 139 mph | sunset, clear | Pursuit, crazier + speed, and the strip's picture | strip not drawn: drop the `strip` line; same frames, the token is the shot |
| t2-h4 | 85 | 19 to 23 | CA-57 South at 10,420 m, Tempesta (Track Yellow), 152 mph | night, rain | Pursuit, crazier + speed, and the searchlight's picture | light not drawn: the same view from above, his four bars closing on you |
| t2-h5 | 200 | 1 to 3, 24 to 31 | I-5 South at 62,600 m, the OC Hypercar a player earns (Ice Blue), 203 to about 220 mph | sunset, clear | Pursuit, crazier + speed, and the jets' picture | jets not drawn: the boom, the shake and the lights falling away still play; take the jets out of the post |
| t2-h5-hud | 15 | 26 | the same drive, HUD and touch controls on | the same | the same | cut 26 full frame: delete `inset` in `cut.json` |
| t2-steal | 58 | 4, 5 | State College Blvd, Anaheim, southbound in the round's own ring, Rossini GT (red), 56 to 72 mph | sunset, clear | **`claude/cops-robbers-2026-12-21`** | `t2-steal-b`: the same street, marks and cameras in Pursuit, past a lit patrol car that comes after you. Words: YOU'RE WANTED. (`fallback` in both JSON files) |

"Pursuit, crazier + speed" is `claude/pursuit-crazier-2026-12-21` and `claude/speed-2026-12-21`. t2-h2 to t2-h5 stop with an
error on a build without the first, so none is captured too early by mistake. T2 can go out last.

### The hooks, and the ones that are missing

- **All seven:** the drive is the game's own (`Game.frame`, exactly 1, 4 or 8 of its 1/120 s steps a frame), the controls go
  through `input.update` with the autopilot's steering law, the lens is placed after `updateCamera`.
- **Police:** `Traffic.spawnCop`; on the new branch `Traffic.addKind('patrol' | 'suv' | 'truck', ...)`, a unit's `order`
  (speed and lane, as the game's own formations use), `chase.setHeat`, `chase.rules` (its test switches). Never more units
  than the heat sends (`pursuit/table.ts`: 1, 3, 5, 6, 8).
- **H1:** the bumper tap (`ram`), 4.0 m/s; only a hit over 7 is a crash. **H2:** a pass under 0.9 m, "Near miss +250"; ours is
  0.79 m. **H3:** `chase.strips.lay`, `Pickups.placeAhead`, `useAbility`. **H4:** `chase.light` (locked on you from frame 0).
  **H5:** `chase.jets`: called 3 s ahead by the game's clock, overhead on capture frame 84, which is frame 581 of the clip.
- **t2-steal:** `startTag`, `tag.rules`, the gold and blue beam (tagMarks.ts), the Robber's dark light bar (TagBot.ts).

**Missing on `claude/pursuit-crazier-2026-12-21` (read at 75754b7d8): the pictures.** Its rules and events work, but nothing
is drawn yet for the spike strip, for the helicopter and its searchlight, or for the jets. Where to draw them is there:
`chase.strips.list`, `chase.light` (`d`, `ds`, `r`), `chase.jets.in(t)`. Its patrol radio has text and no voice yet. Look at
stills t2-h3 `--at=34,48`, t2-h4 `--at=20` and t2-h5 `--at=84,88` before a full run.

**In the capture tool, two lines** (`capture-t2.patch`, for `capture.mjs` on `claude/trailer-promo-2026-12-16`): `page`, a
shot's own code, and `touch`, the game's own "On-screen pedals" setting. It applies alone and with T1's and T3's current
patches in the orders 2-1-3, 1-2-3 and 1-3-2 (tested on copies).

**One game line worth fixing first** (not done here): `contactPatch` in `src/preview/car.ts` (line 329) should set
`p.userData.noAO = true`, or the occlusion pass draws the car's soft shadow as a dark rectangle on wet roads. Until then
the shots set it themselves, in `stage`.

### How to capture

1. Take `tools/trailer/capture.mjs` and `shots.mjs` from `claude/trailer-promo-2026-12-16`.
2. From the repo's root, `git apply top-speed-ultra/control/trailers-2026-12-21/t2-heat-5/capture-t2.patch`; append this
   folder's `shots.mjs` to `tools/trailer/shots.mjs` (it adds itself to `PROMO_SHOTS`).
3. `node tools/trailer/capture.mjs --build=dist --shot=t2-h1 --out=<frames dir>`, and so on. The web build, so no sponsor
   billboards. t2-h5-hud: add `--at=40,41,42,43,44,45,46,47,48,49,50,51,52,53,54`.

Then check each `capture.json`:

- `log.collisions` 0 (the tap doesn't count as one), `errors` empty, no `over` in the trace.
- `log.flareFrames` empty, except t2-h3: its count frame looks towards the sunset, so a flare may show. Look at it.
- `mph` on frame 0 of the heats: 73, 98, 128, 152, 203. The numbers on screen come from here.
- The console's `page` line: the road, the number of units, `tag: true` for t2-steal.

### How to cut

`python3 cut_t2.py --frames=<frames dir> --work=<scratch dir> --out=<file.mp4> --sheet=<sheet.jpg>`. It holds no times of
its own. `--fallback` cuts the version without Cops & Robbers; `--stills=0,254,581` draws single frames; a missing capture
becomes a dark card with its name. Its report names collisions, flares, page errors, missing shots, words outside the safe
area, and which radio call was used. It has run on wireframes at full size, never on a real capture.

## Every word on screen

37 words, one tag, the heat pips and the live speed. All stay inside x 64 to 944, y 200 to 1520, measured in the game's own
fonts and checked on all 697 frames. Each line is up for at least a third of a second a word.

| Words | Seconds | Frames | Place: ink box x, y (px of 1080 x 1920) | Style |
|---|---|---|---|---|
| RUN. | 0.00 to 1.47 | 0 to 43 | 72 to 841, 292 to 678; at the slam to 933, 724 | slam |
| STEAL / THE BAG | 1.93 to 3.87 | 58 to 115 | 72 to 768, 286 to 791; at the slam to 852, 852 | slam |
| STAY OVER / 50 | 3.87 to 5.33 | 116 to 159 | 72 to 782, 282 to 767; at the slam to 867, 825 | slam |
| HEAT 1 | 3.87 to 6.77 | 116 to 202 | 420 to 547, 208 to 244 | tag |
| OR YOU'RE / BUSTED. | 5.33 to 6.77 | 160 to 202 | 72 to 844, 286 to 696; at the slam to 937, 745 | slam |
| HEAT 2 | 6.77 to 8.23 | 203 to 246 | 72 to 829, 282 to 548; at the slam to 920, 580 | heat |
| NEAR MISS / +250 | 8.47 to 9.67 | 254 to 289 | 72 to 848, 286 to 683; at the slam to 941, 731 | slam |
| HEAT 3 | 9.67 to 11.13 | 290 to 333 | 72 to 835, 282 to 548; at the slam to 927, 580 | heat |
| CLEAR PATH | 11.60 to 13.53 | 348 to 405 | 72 to 840, 290 to 450; at the slam to 932, 469 | slam |
| HEAT 4 | 13.53 to 15.00 | 406 to 449 | 72 to 828, 282 to 545; at the slam to 919, 577 | heat |
| DON'T / BRAKE. | 15.00 to 16.47 | 450 to 493 | 72 to 831, 286 to 828; at the slam to 922, 893 | slam |
| HEAT 5 | 16.47 to 17.67 | 494 to 529 | 72 to 835, 282 to 548; at the slam to 927, 580 | heat |
| STAY OVER 150 | 17.67 to 18.87 | 530 to 565 | 72 to 840, 200 to 329; at the slam to 932, 344 | slam |
| LOST / THE TAIL | 19.37 to 20.57 | 581 to 616 | 72 to 552, 286 to 662; at the slam to 610, 707 | slam |
| COMING SOON | 20.57 to 22.97 | 617 to 688 | 77 to 932, 516 to 662 | end |
| ON iPHONE | 20.57 to 22.97 | 617 to 688 | 293 to 716, 676 to 726 | end-sub |
| (five heat pips) | 3.87 to 20.33, off 17.67 to 19.37 | 116 to 609 | 72 to 392, 214 to 242 | rail |
| live speed, then MPH | 5.33 to 17.43 | 160 to 522 | 72 to 455, 1380 to 1516 | speed |
| the owner's OC ULTRA logo | 20.57 to 22.97 | 617 to 688 | 128 to 880, 240 to 474 | logo |

ON iPHONE stays under COMING SOON, small, from the first version: it says where, and it is up for the whole card.

## Every sound

Two layers, no downloads: the owner's track, and effects synthesized from the recipes in `cut.json` (`audio.synth`), most of
them the game's own (`src/game/audio/AudioEngine.ts`).

### The track opens up with the heat

| Seconds | Beats | Filter (high-pass to low-pass, Hz) | Level dB | |
|---|---|---|---|---|
| 0.00 to 1.93 | 0 to 4 | 30 to 18000 | -1 | the hook, wide open |
| 1.93 to 3.87 | 4 to 8 | 50 to 10000 | -3 | the steal |
| 3.87 to 6.77 | 8 to 14 | 200 to 3200 | -4 | Heat 1: small, like a radio |
| 6.77 to 8.23 | 14 to 17 | 150 to 5200 | -3.2 | Heat 2 |
| 8.23 to 9.20 | 17 to 19 | 120 to 900 | -7 | the quarter-speed slit: under water |
| 9.20 to 9.67 | 19 to 20 | 110 to 7000 | -2.8 | out of it |
| 9.67 to 13.53 | 20 to 28 | 80 to 9500 | -2.2 | Heat 3 |
| 13.53 to 15.60 | 28 to 32 | 45 to 14000 | -1.2 | Heat 4 |
| 15.60 to 15.90 | 32 to 33 | 60 to 1100 | -7 | the breath before the pass |
| 15.90 to 16.47 | 33 to 34 | 40 to 15000 | -1 | the pass |
| 16.47 to 16.70 | 34 to 34 | 25 to 20000 | 0 | Heat 5: everything |
| 16.70 to 18.87 | 34 to 39 | 25 to 20000 | -3.5 | the same, making room for the radio call |
| 18.87 to 19.37 | 39 to 40 | silent |  | STILLNESS: no music |
| 19.37 to 20.57 | 40 to 42 | 25 to 20000 | 0.5 | THE HIT |
| 20.57 to 22.73 | 42 to 47 | 40 to 9000 | -4 | the end card |
| 22.73 to 23.23 | 47 to 48 | 30 to 18000 | -1 | the fill that leads back to frame 0 |

A test mix measured on ffmpeg's loudness meter: the whole clip -14.02 LUFS, true peak -1.84 dB. By section: hook -11.3, steal -14.2, Heat 1 -19.7, Heat 2 -18.3, Heat 3 -15.1, Heat 4 -12.7, Heat 5 -11.5, still beat -18.1, hit -10.2, end card -16.2. Nobody has
listened to it yet.

### The cues

| Seconds | Frame | Sound | Peak dB | |
|---|---|---|---|---|
| 0.00 to 1.93 | 0 to 57 | engine-hook: engine | -16 |  |
| 0.00 | 0 | hook-hit: slam | -6 | nobody, then everybody: the hit is the loop |
| 0.00 to 1.93 | 0 to 57 | siren-hook: siren x5 | -10 | five sirens, already at the top of the sweep on frame 0 |
| 0.87 | 26 | whip-1: whoosh | -10 |  |
| 1.93 to 3.87 | 58 to 115 | steal-engine: engine | -20 |  |
| 2.90 | 87 | touch: thump | -8 |  |
| 2.90 | 87 | touch-chime: pickup | -14 |  |
| 3.00 to 3.87 | 90 to 115 | siren-wakes: siren | -15 |  |
| 3.40 to 3.87 | 102 to 115 | riser-1: riser | -24 |  |
| 3.77 | 113 | whip-2: whoosh | -11 |  |
| 3.87 to 6.77 | 116 to 202 | engine-1: engine | -26 |  |
| 3.87 to 6.77 | 116 to 202 | sirens-1: siren | -22 | 1 behind you, 1 siren |
| 3.87 | 116 | slam-1: slam | -9 | the first floor |
| 5.80 | 174 | tap: thump | -7 |  |
| 5.80 | 174 | tap-chirp: chirp | -18 |  |
| 6.30 to 6.77 | 189 to 202 | riser-2: riser | -22 |  |
| 6.77 to 9.67 | 203 to 289 | engine-2: engine | -24 |  |
| 6.77 to 9.67 | 203 to 289 | sirens-2: siren x3 | -20 | 3 behind you, 3 sirens |
| 6.77 | 203 | slam-2: slam | -8.5 | the heat title |
| 7.73 | 232 | box-in: thump | -10 | the big rig shuts the last side |
| 8.10 | 243 | slit-in: whoosh | -14 |  |
| 8.47 | 254 | near-miss-ding: pickup | -15 |  |
| 8.70 | 261 | near-miss: whoosh | -7 |  |
| 9.20 to 9.67 | 276 to 289 | riser-3: riser | -20 |  |
| 9.20 | 276 | slit-out: whoosh | -10 |  |
| 9.67 to 13.53 | 290 to 405 | engine-3: engine | -22 |  |
| 9.67 to 13.53 | 290 to 405 | sirens-3: siren x3 | -18 | 3 behind you, 3 sirens |
| 9.67 | 290 | slam-3: slam | -8 | the heat title |
| 10.63 | 319 | spikes-down: rattle | -13 | the strip goes across |
| 11.13 | 334 | token: pickup | -9 |  |
| 11.37 | 341 | strip-pass: whoosh | -8 |  |
| 11.60 | 348 | clear-path: sting-clear | -9 |  |
| 12.57 | 377 | part: whoosh | -14 |  |
| 13.03 | 391 | part-2: whoosh | -13 |  |
| 13.07 to 13.53 | 392 to 405 | riser-4: riser | -18 |  |
| 13.53 to 16.47 | 406 to 493 | engine-4: engine | -20 |  |
| 13.53 to 16.47 | 406 to 493 | rain: rain | -27 |  |
| 13.53 to 16.47 | 406 to 493 | rotor: rotor | -17 | the police helicopter; loudest in cut 20 |
| 13.53 to 16.47 | 406 to 493 | sirens-4: siren x4 | -15.5 | 4 behind you, 4 sirens |
| 13.53 | 406 | slam-4: slam | -7 | the heat title |
| 14.03 | 421 | light-on: thump | -9 | the searchlight |
| 15.67 to 16.47 | 470 to 493 | truck-doppler: siren-pass | -11 |  |
| 15.97 | 479 | truck-pass: whoosh | -5 |  |
| 16.00 to 16.47 | 480 to 493 | riser-5: riser | -14 |  |
| 16.47 to 18.87 | 494 to 565 | engine-5: engine | -15 |  |
| 16.47 to 18.87 | 494 to 565 | sirens-5: siren x5 | -12 | 5 behind you, 5 sirens |
| 16.47 | 494 | slam-5: slam | -5 | the heat title |
| 16.70 to 18.87 | 501 to 565 | jets-coming: jet-come | -15 | far off, rising; it stops dead with everything else |
| 16.70 to 19.30 | 501 to 578 | radio-call: radio | -10 | the game's own line (pursuit/radio.ts LINES.jets). Nine words take about 2.5 s, so it starts under Heat 5 and its last words land alone in the still beat. The owner's recording if that file exists; else a garbled voice made in code |
| 17.43 | 523 | cut-hit-1: thump | -13 |  |
| 17.67 to 18.87 | 530 to 565 | squeeze: riser | -15 |  |
| 17.90 | 537 | cut-hit-2: thump | -12 |  |
| 18.40 | 552 | cut-hit-3: thump | -10 |  |
| 18.63 | 559 | cut-hit-4: thump | -9 |  |
| 18.87 to 19.37 | 566 to 580 | still: air | -46 | under the last of the radio line |
| 19.37 to 21.30 | 581 to 638 | engine-away: engine | -19 |  |
| 19.37 | 581 | hit: slam | -3 | the boom |
| 19.37 | 581 | hit-drop: subdrop | -6 |  |
| 19.37 to 21.37 | 581 to 640 | jets-over: jet-over | -5 | two jets, right to left over the lens, and gone |
| 19.37 to 20.57 | 581 to 616 | lights-fall-away: siren-away x5 | -12 |  |
| 20.57 | 617 | logo: thump | -9 |  |
| 22.73 to 23.23 | 682 to 696 | loop-riser: riser | -13 | into frame 0 |

**The radio line.** "Falcon flight, you are cleared for a low pass." is nine words; the still beat is 0.48 s, room for two.
So it starts at 16.7 s under Heat 5, with the music pulled down 3.5 dB, and ends at 19.3 s: its last words are alone in the
still beat. It is heard, not shown. If the owner has recorded it (`src/game/audio/radio/jets.mp3`), `cut_t2.py` uses that,
ending on the same frame; otherwise a garbled voice made in code. The recording should be 2.6 s or shorter.

## The end card

Frames 617 to 688 (20.57 to 22.97 s): the owner's own OC ULTRA logo, lifted from his card, then COMING SOON and ON iPHONE,
over a dark band at 50 %. All of it is up for 2.4 s. Behind it the count frame holds: your car, the sunset, an empty
freeway. The last 8 frames have no words, and the last has frame 0's framing to the pixel in the wireframe.

## The review's notes, answered

| Note | Done |
|---|---|
| 1. Capture only t2-h1; one new thing a heat | Yes: box-in, spikes, searchlight, jets. Beats, sound bed and cut script kept |
| The radio line fits the still beat | Partly wrong: it is 0.48 s, the line about 2.5 s. It ends there instead (above) |
| 2. Drop t2-loop, open and close on the count frame | Yes. Cuts 31 and 32 are now one hold |
| No lens under 6 m from a patrol car | Yes: the nearest is 6.3 m from the bar, cut 7. Cut 27 is now from above |
| t2-steal off Harbor, into the mode's arena | Yes, on State College southbound, marks run again |
| 3. The new words | Yes, at the frames given |
| 4. Something to pass in every freeway cut | Yes, named cars reset each take. In the second take of t2-h5 the 100 m car is gone: it would drive into the wall of lights |
| 5. A row you can count | Yes: Heat 5 bars 202 to 229 px apart on frame 0, Heat 4 the same without lane 4. Heats 2 and 3 have three bars, 363 to 364 px and 356 to 374 px apart |
| 6. noAO | Yes, in `stage`; the game fix is recommended above |
| 7. The hold, and Ice Blue | Yes |
| 8. Heat 3 at dusk | Yes: sunset. The game has no "dusk" preset |
| 9. The phone inset | Yes, at 656 x 1166, not 743 x 1320: that fills the safe area from top to bottom and covers STAY OVER 150 |
| Too close to T1 and T3 | T2 stays on freeways but for the steal. Cut 20 is from above, not behind a patrol car. The Hypercar is blue, not T1's silver |

## What could go wrong

1. **The pictures land late, or look different.** The strip, the light and the jets are staged by the branch's own numbers.
   Whoever draws them decides how they look; the stills above show it in minutes. The table gives the cut without each.
2. **The jets' path.** The game says only when they are overhead. If they come from in front, cut 30 shows them leaving
   over the police; either way the boom is on frame 581.
3. **Speed.** The new cars pull harder. Every freeway shot was run with the old and the new engines: no contact, same marks.
   The Hypercar ends cut 31 at 216 or 224 mph, with no speed on screen by then.
4. **The escape is squeezed.** The game says "Lost the tail" after every unit has been over 80 m back for 3 s. Here the
   words come with the jets, because the units are told to slow down.
5. **The formations are staged.** The box-in and the wall of four are things the new units can do, set on marks for the
   camera. They are not a recording of a player's run.
6. **Cops & Robbers may still move.** t2-steal uses `startTag` and `tag.rules`; changes up to b76b7e4b2 don't touch the
   part it uses. If a name changes, it stops with an error.
7. **The glare at sunset** in Heat 3's count frame, over his bars: if it hides them, set `time: 'sunrise'` (the sun is then
   behind the lens).
8. **The music's rights.** The project already asks the owner to confirm the track's licence covers a game that is sold. The
   same goes for a public video.
9. **Flashing.** The light bars flash at the game's own rate, and there are more of them now. The edit's wash on the edges
   changes sides twice a second. Watch cuts 1, 23 and 24 once for it.

## What was checked, and what was not

- t2-h2 to t2-h5-hud ran, page code and all, in Node on the new Pursuit's real `Game` (75754b7d8), and also with the speed
  branch's engines on the version before it; t2-h1 on the game as it is today and on the new one; t2-steal on Cops & Robbers'
  modules as at 37a7082d8. Exact frame counts, no contact but the tap, no two cars overlapping, the near miss on capture
  frame 55, the token on 41, the gap in the strip taken without a strike, the boom on 84, the touch on 29.
- The whole clip was cut by `cut_t2.py` from full-size wireframes, words, sound and all: 697 frames, no word outside the safe
  area.
- Not checked, because nothing was captured: how any of it looks in the real picture, and how the sound feels to an ear.
