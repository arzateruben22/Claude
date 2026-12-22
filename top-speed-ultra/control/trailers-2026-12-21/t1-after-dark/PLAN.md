# T1 "After Dark": the plan

1920x1080, 30 fps, 30.0 s (900 frames). 735 captured frames in ten shots. Written 2026-12-21, revised once after the critic's notes ("What changed", at the end). No browser, build or capture was run for it. `storyboard.jpg` shows every shot; `after-dark-mix.m4a` is the whole sound.

## The idea

One night, one car, told by light. For sixteen seconds we only get pieces of it (a red line leaving through rings of neon, a dark shape in front of the setting sun, a tail light, a fender under three arches of light) while the owner's score climbs; then the music stops, the screen goes black, and there is only rain and one line from the narrator: "Push it too far...". The answer is the hit: the car's eyes are open, in the middle of the rings, and the film's black bars open with them.

Why it is not the earlier trailer: that one was a tour, ten shots in ten places, with whole cars by daylight from its second shot and lower thirds to explain them. This one has no midday, no drone, no patrol car, no walk indoors, no wheel close-up and no full, lit car until 18.0 s. The first act is a 2.39:1 film frame; the hit opens it to the full 16:9.

## The first two seconds, frame by frame

| Frames | Seconds | Picture | Sound |
|---|---|---|---|
| 0 | 0.00 | The full picture at once, no fade (it is also the poster in a feed). The lens is 36 cm over the wet road on Katella Avenue. Hoops of cyan and magenta light stand over the street into the distance, and the road closes each one into a whole ring. The orange blossom hangs inside them. No car. | Rain, a low D hum, the score's quiet open |
| 1 to 20 | 0.03 to 0.67 | Nothing moves but rain and light. Then the road at the bottom of the frame brightens: headlights from something behind us. | Tyre hiss starts, right |
| 21 to 34 | 0.70 to 1.13 | The light runs away from us down the lane, into the rings. | Hiss and engine swell |
| 35 to 40 | 1.17 to 1.33 | The car passes on the right, its flank one metre from the lens. Its middle is level with us on frame 37. | The pass, loudest at 1.25 s |
| 41 to 50 | 1.37 to 1.67 | We see its back: one thin red bar, 4 m away, then 13. | The engine drops in pitch and goes |
| 51 to 59 | 1.70 to 1.97 | The red line shrinks into the middle of the rings. "WEST KATELLA AVENUE 11:00 PM" comes up in the lower black bar. | The narrator: "This..." |

## The beat map (measured)

How: both MP3s were decoded to 48 kHz WAV with ffmpeg and read in Python (numpy). Tempo: autocorrelation of the spectral flux at a 5 ms step (strongest lag 0.500 s, r 0.93). Levels: RMS in short windows. Notes: FFT peaks. The narrator's phrases: a -40 dB gate with a 0.25 s hang; they match `tools/trailer/narrate.py`.

| Time | Frame | The score | The cut |
|---|---|---|---|
| 0.0 to 4.0 | 0 | 120.0 beats a minute, beats on x.0 and x.5. Very quiet: -47 dB at 1 s, -33 dB at 4 s (lifted in the mix, as the owner asked for the earlier trailer) | 1 Rings |
| 4.0 | 120 | beat 9 | 2 Eclipse |
| 7.0 | 210 | -29 dB, building | 3 The city comes on |
| 10.0 | 300 | -23 dB | 4 Red |
| 12.0 | 360 | -19 dB | 5 Arches: the crowns leave the top of the frame at about 13.0, 13.4 and 14.0 s |
| 14.0 | 420 | -16 dB | 6 Rush: a ring on 14.0, 14.5, 15.0, 15.5 |
| **16.00** | **480** | **The break.** -12 to -32 dB in 0.1 s, -57 dB by 17.75 s | Black |
| **18.00** | **540** | **The hit.** -30 dBFS at 17.990 s, full scale at 18.000 s | 7 Eyes |
| 18.0 to 29.5 | 540 | A tail with no beats: -13 dB at 20 s, -22 dB at 24 s, -37 dB at 28 s, gone by 29.5 s | 8 at 20.5, 9 at 22.5, 10 at 25.0, card at 26.5 |

The score is in D (strongest notes 73.4 Hz, then 110 Hz); the hums, the engine and the impact are tuned to it.

## The shots

Every shot: Ultra, the OC Hypercar as every trailer so far has shown it (owner mode: the Founder Edition, Glacier Silver, ice-blue lights), chase view underneath (shot 9: cockpit), HUD off. The camera runs on `rig.mjs` (below). "Rain" is the game's rain at night. Line numbers are `claude/pursuit-one` of 2026-12-21. **"Wet road"** in the Needs column is step 2 of neon pass 4 on `claude/anaheim-neon3-2026-12-21`, which rewrites the road's reflection: capture those shots after it merges. Their fallback is the same shot on the last build before it.

| # | Cut (s, frames) | What is seen | Camera and move | What makes it possible | Needs | Fallback |
|---|---|---|---|---|---|---|
| 1 Rings | 0.0 to 4.0, 0 to 119 (120) | The rings, the car goes by, one red line leaves | On the street, 0.36 m up, rising to 0.50 m and creeping forward 1.6 m. 44 degree lens. Rendered 2240 wide, the middle kept, because the road's mirror fades at the edge of a render | Hoops every 34 m `CityFx.ts:46`; road mirror `Mirror.ts`, `StreetMesh.ts:893`; blossom `CityFx.ts:106` | **Wet road.** The rings are the shot | Today's build: the critic ran today's road shader on the real hoops and they do close, soft and grainy |
| 2 Eclipse | 4.0 to 7.0, 120 to 209 (90) | The CA-73 climbing at the sun; the sun goes down behind the car, its black tail panel and wing filling the middle. Sunset, clear | On the car, 7 m behind; sinks from 1.22 to 0.46 m and closes in 0.9 m. The sun is clear of the car on frame 0 and gone before frame 45. 28 degree lens | Sunset sun `Environment.ts:38`; `findMain` `Game.ts:1127`; lights held dark `PlayerCar.ts:197` (`wakeHold`). The road points 2.3 degrees right of the sun | Nothing | `--grade=ad2-eclipse` if the still is pale |
| 3 The city comes on | 7.0 to 10.0, 210 to 299 (90) | Katella looking west: gold light and dead neon, then the sun meets the ridge and the street lights up. 7:16 to 7:53 PM in three seconds, clear | On the street, rises out of the median's agaves from 1.0 to 6.4 m. 40 degree lens | The game's own Live sky, moved along by hand: `targetFor` `Environment.ts:315`, `apply` `:368`; the neon follows the sun's height `Game.ts:3335`. The parked car must stay within 16 m of the lens or the palms lose their shadows (`Environment.ts:596`) | **Wet road.** | The same camera on the plain Sunset setting |
| 4 Red | 10.0 to 12.0, 300 to 359 (60) | The tail bar and nothing else; the brakes come on at frame 24. Lincoln Avenue, rain | On the car, 1.2 m from the bar, sliding across it. 13.5 degree lens | The bar's two levels, 0.5 and 6 on the brakes `PlayerCar.ts:818` | **Wet road.** | Today's build |
| 5 Arches | 12.0 to 14.0, 360 to 419 (60) | Lincoln Avenue: low beside the car, looking up past its front fender as it drives under the three nested arches, amber, magenta and cyan. Rain | On the car, 1.9 m left of its centre, 0.42 to 0.50 m up, sliding forward 0.6 m. 66 degree lens, tilted up | The arches `CityFx.ts:25` (GATES, x -8000) and `:184`, crowns 36, 30 and 24 m up. 16.5 m/s so the front wheel reads as turning forward | **Wet road.** Pass 4 also closes up Lincoln's left side | Today's build |
| 6 Rush | 14.0 to 16.0, 420 to 479 (60) | Through the rings, one on every beat, into black. The film's only fast shot. Rain | On the street, 68 m/s for 136 m, 0.6 m up; the lens opens from 54 to 74 degrees | 34 m between hoops at 68 m/s is 0.5 s: the hoops stand at -8262, -8228, -8194, -8160 and -8126 | **Wet road.** | Today's build |
| Black | 16.0 to 18.0, 480 to 539 (0) | Black. "PUSH IT / TOO / FAR", each as he says it | - | - | - | - |
| 7 Eyes | 18.0 to 20.5, 540 to 614 (75) | The hit. The car stands facing us inside the rings; the headlight blades flash on with frame 0 and the light runs on back along its sides. The bars open over 12 frames. Rain | On the car, 9.4 m in front, pushing in to 6.9 m, 0.45 m up. 36 degree lens. Rendered 2240 wide, the middle kept | The car's own light-up, held to the frame `car-wake.ts:14`; the headlight pool scaled, `setHeadlights` `PlayerCar.ts:677` | **Wet road.** | Lights already on, and the push-in alone |
| 8 Skyline | 20.5 to 22.5, 615 to 674 (60) | The whole car, small, running into the towers on State College. Rain, light traffic | On the car, low off its right rear corner, falling back from 7.2 to 9.4 m. 46 degree lens | Towers and their signs `TowerSigns.ts:66` | **Wet road.** | Traffic off |
| 9 The door | 22.5 to 25.0, 675 to 749 (75) | From inside the car, between the seats, looking across the driver's side: the last metre, it stops (frame 26), and the dark door with its one line of blue light rises out of the way (frames 30 to 57). Behind it: the wet street and Vega & Vinnie's lit front. Rain | On the car, 0.91 m up, drifting 10 cm. 50 degree lens | `Game.doorPose` (doors branch, `Game.ts:4928`); the Hypercar's own door, `carDoorKind`, `src/ultra/atelier.ts:34` on that branch, no kit; `cockpit` view draws the cabin; `Environment.rainShelter` `:727` keeps rain out of it | **`claude/getout-doors-2026-12-21`** | `ad9b-arrival`: the car arrives, seen from behind its right rear corner, no door. Needs no merge |
| 10 The sign | 25.0 to 26.5, 750 to 794 (45) | The 22 m board on the tower west of Harbor: OC ULTRA / DRIVE THE NIGHT, the blossom beside it, the hologram hummingbird crossing between. Rain | On the street, 15 to 17 m up, a slow rise. 26 degree lens | The board `Neon.ts:79`, placed by `TowerSigns.ts` | Nothing | - |

Seven shots wait for the wet road (1, 3, 4, 5, 6, 7, 8), one for the doors (9), two for nothing (2, 10).

Not used from tonight's merges: Chad's look, his fans, Cops and Robbers, the glass chat boxes. Nothing in this film depends on them.

## Words on screen (five cards, the limit)

| Words | Time | Place |
|---|---|---|
| WEST KATELLA AVENUE  11:00 PM | 1.73 to 3.80 s | Lower black bar, centred |
| CA-73 NORTH  7:30 PM | 4.20 to 6.70 s | Same |
| ANAHEIM  AFTER DARK | 10.20 to 11.90 s | Same |
| PUSH IT TOO FAR | 16.47 to 17.80 s, word by word (16.47, 16.87, 17.07) | Middle of the black |
| COMING SOON ON iPHONE | 26.70 to 30.0 s | Under the owner's logo on the end card |

The place lines are 72 px high in the 138 px bar (about 15 points on a phone held upright; they were 50 px). Nothing is written over the picture. The two clock times are what the game's own clock shows for Night and Sunset. Signs inside the game that can be read are all ours or invented; the ten shots were checked against the city's sign list and no sponsor, store or banned name is in it. (That was the sign data, not frames: look at the stills too.)

## The narrator (his own take, cut at its pauses)

| Says | Heard at | Over |
|---|---|---|
| This... is Orange County. | 1.70 to 3.97 s | 1, just after the car has gone |
| Every legend... starts somewhere. | 4.43 to 7.11 s | 2, the last word into 3 |
| Push it too far... | 16.48 to 17.68 s | The black, alone with the rain |
| Then park it... and walk right in. | 22.08 to 24.66 s | 8 into 9: "and walk right in" as the door goes up (from 23.50) |
| OC Ultra. Coming soon. | 25.18 to 27.59 s | "OC Ultra" on the board that says it, "Coming soon" on the card |

Left out: "...and they will come for you" (no police in this film) and "Six cars. One coast." Nine seconds in the first act have no voice at all, on purpose.

## The sound

Everything but the score and the voice is made by `sound.py`. Times are in `cut.json`.

- 0.0 rain and a low hum. 1.25 the car goes by.
- 4.0 the rain stops dead: a dry freeway, wind and tyres.
- 7.0 almost nothing. 7.6 to 8.2 the neon tubes catch, then hum.
- 10.0 rain again, wet tyres. 10.8 the brakes.
- 14.0, 14.5, 15.0, 15.5 a soft knock and a push of air for each ring, louder each time. A riser from 13.5, cut dead at 16.0.
- 16.0 rain alone. 16.27 one drip. 17.50 current starts to run, under the last half second of black, and climbs to the hit.
- 18.0 the impact, under the score's own. The headlight blades tick on with it. 18.5 the engine idling.
- 20.5 the engine in the open. 22.5 inside the car: the rain is only a dull wash, the bar's music comes through its wall.
- 23.5 the latch and the strut (the doors branch's own recipe for this door), the engine stops, as it does in the game, and the rain and the music come in with the opening door.
- 25.0 the board buzzes. 26.5 one low D under the logo. The rain is out by 28.0.

The mix was made and measured again after the changes: -14.05 LUFS, true peak -1.8 dBTP, 30.000 s. The narrator stands 6 to 13 dB over everything else between 250 and 4,000 Hz on every line.

**Nobody has listened to it.** I can't, and no measurement replaces it. Play `after-dark-mix.m4a` once on a phone speaker and once on headphones before the captures start; a change costs nothing until then.

## The end card

The owner's own card from the v60 trailer (its logo and TOP SPEED line, its fade up), at its own size, 26.5 to 30.0 s. His COMING SOON and store lines are filled with his background, and "COMING SOON ON iPHONE" comes up under the logo at 26.70 s. Fade to black over the last 0.4 s.

## Frames and cost

735 captured (the limit is 750): 120, 90, 90, 60, 60, 60, 75, 60, 75, 45. Each shot also draws 24 frames before recording so the Ultra picture can settle (240 in all, not saved). The first act is 804 lines high, so in pixels the whole film costs about what 700 full 1080p frames would. The fallback for shot 9 is 75 more, taken instead of it, not as well.

## The one tool change (no game change)

`capture.mjs` can put the car on a road but it cannot move a camera along a line, and every shot here needs that.

1. Copy `rig.mjs` to `tools/trailer/rig.mjs`.
2. Apply `capture-rig.patch` to the `capture.mjs` on `claude/trailer-promo-2026-12-16` (the newest one; `patch --dry-run` passes). From the repository root: `patch -p1 < top-speed-ultra/control/trailers-2026-12-21/t1-after-dark/capture-rig.patch`.
3. Append `shots.mjs` to `tools/trailer/shots.mjs`.

A shot without the new fields is captured exactly as before. The rig calls what the tests already call and places the game's own camera inside `updateCamera` (`Game.ts:4169`), so the sky, the rain, the sun's glow and the road's mirror follow it. It also:

- keeps the city's tiles still for a shot. They follow the car, so shot 1 would have brought in a new column of buildings mid-shot, and shot 6 would have run out of street 286 m ahead;
- sets the neon's clock, so holograms stand in the same place on every capture;
- stops before a frame is drawn if the car's mark has moved more than half a metre (`expect`, shots 1, 5 and 7);
- for shot 9, takes the driver's arms and the test number plate off the picture and keeps the rain out of the cabin (`hide`, `dry`);
- works round a small bug.

**No game hook is missing.** One thing to tell the doors job: by its code, the Founder Edition's number plate belongs to the fixed cabin, not the door (`src/preview/cockpit.ts`, "the Founder Edition's numbered plaques"), so it hangs in the open doorway when the door rises. The rig hides it for shot 9; the game itself should move it with the door.

**One bug is worth a one-line fix before any trailer is shot:** on wet streets in Ultra a dark line runs round the car. It is the edge of the soft contact shadow, which the occlusion pass draws as a solid sheet. Add `p.userData.noAO = true` in `contactPatch` (`src/preview/car.ts:325`); the pass already skips objects marked that way (`Game.ts:2489`). I worked this out from the code and from where the line's corners fall in a real frame; the fix itself has not been run. The rig sets it for these ten shots only; T2 and T3 would show the line on any wet street in Ultra unless the game is fixed.

## Order of work

1. **Now, today's build: stills as the yardstick.** `ad1-rings --at=0,45`, `ad6-rush --at=20`, `ad7-eyes --at=40`.
2. **Ask the neon job for one more proof spot:** shot 1's frame 0. The lens at city x -8158, z -9206.95, 0.36 m over Katella, looking at x -8032, z -9209.6, 9.6 m up, 44 degree lens, night, rain, Ultra. Pass 4 asks for reflections that get "wider and softer with height", and the hoops hang 7 to 17 m up, so it could dissolve the rings that shots 1, 6 and 7 are built on.
3. **After the wet road merges: the same stills again**, beside the yardstick. If the rings are weaker, lower the lens to 0.28 m before changing anything else.
4. Then stills of 2 (`--at=0,60`), 5 (`--at=0,30`), 3 (`--at=0,45`), 9 (`--at=0,45`, after the doors merge), then 4, 8 and 10 (`--at=0`). Look for: haunches under 80 of 255 (2), all three arches whole (5), the neon coming on (3), no sleeves, number plate or rain in the cabin (9), headlights that do not wash out the road (7), no sponsor boards anywhere.
5. Capture, then `sound.py`, then `cut_after_dark.py`. The cut runs with shots missing (they show as labelled cards) and reads each shot's log for collisions, page errors and short captures.

## If the streets change

The arterial-streets work (pull request #60) gives Katella and Harbor four lanes. Shots 1 and 7 then stop with a message, on purpose. The new numbers, read from that branch's street data:

- Shot 1: `expect: [-8196, -9206.75]`, and take 1.80 off the z of both `at` and both `look` points, so the car still passes 2 m from the lens.
- Shot 7: `expect: [-8205, -9217.10]`; the camera rides with the car and needs no change.
- 3, 6 and 10: the car is out of the picture; nothing to do. 4, 5, 8 and 9: their streets do not move.

## What could go wrong

| Risk | Sign | What to do |
|---|---|---|
| The wet-road step softens the rings | Shot 1, 6 or 7 shows streaks, not rings | Lens to 0.28 m; if that fails, capture 1, 6 and 7 on the build before that step and say so |
| The headlights wash out the road in 7 | White pool in front of the car | Lower the last two `lamps` values from 0.45 to 0.2 |
| The silver car reads pale in 2 | Haunches over 80 of 255 on the still. Likely: the real sunset frame has a red car's tail at 87 to 144 | The panel and the wing already carry the shape. Add `--grade=ad2-eclipse`; it takes 144 to about 122, so it helps, it does not cure. If the still is weak, tell the owner: a dark paint on this one shot would do it, but would be a different car |
| The fast sky in 3 has never been captured | Steps in the light or reflections | The plain Sunset setting with the same camera |
| Glow fills the frame in 4 | The bar becomes a block | Open the lens from 13.5 to 18 degrees |
| The fender in 5 is a black shape with no edge | Half the frame is flat dark | Move the lens 0.3 m further out from the car |
| The pass in 1 looks steppy (the car moves 1 m a frame, and the game has no motion blur) | Jumps on frames 35 to 41 | 24 m/s, and start the car at x -8188.4 instead of -8196 |
| The board flickers off in 10 | A dark frame | Move the shot's `clock` by a second |
| Rain lines close to the lens look like scratches in 4 (a long lens) | Bright bars across the frame | `weather: 'clear'` for that shot: the game's streets stay wet after dark without rain (`Game.ts:3337`) |
| The cabin in 9 has never been captured from this spot | A hole, a part of the body or a sleeve in view | `ad9b-arrival` |
| The Speed branch merges first | It brakes harder: in 9 the car stops on frame 17, not 26 (run with that branch's physics) | Fine as it is; for the full roll set the brake from 0.17 to about 0.11 |
| The doors branch slips | No door | `--swap=ad9-door:ad9b-arrival`; take `latch` out of `cut.json`, set the bar's `opens` to 25, run `sound.py` again |
| T2 or T3 patches the same lines of `capture.mjs` | The patch fails | Every change is one line and marked; add them by hand |

## Whose car this is: one question for the owner

> The trailer's car is the Founder Edition, which only 200 people can ever own. Keep it as the halo car, or film the OC Hypercar anyone can earn?

As planned it stays, and the posts say "Car shown: OC Hypercar Founder Edition." Its light-up is that edition's own, and shot 7 is built on it.

To film the other one: `owner: false, setup: { miles: 412, chase: 246, hyperEarned: true, car: 'oc-hyper' }, paint: 0xe6e8ea` in `AD`, and `wake: { at: 99 }` in shot 7 (that car does not light up in the game, so the hit is its lights already on). Take the "Car shown" line out of `post.md`. Ask before the captures: every shot with the car in it would have to be shot again.

## What was checked, and what was not

Checked without a browser: the shot definitions were run through the real `rig.mjs` with a stand-in game, and drawn from the game's own geometry, tonight's neon branch included (`storyboard.jpg`). The driving shots (1, 2, 4, 5, 8, 9 and the spare 9) were run with the game's real physics and autopilot, today's and the Speed branch's: speeds hold, no wall is touched. The car stops on frame 26 in shot 9. Outside, no lens comes within 1.5 m of anything solid except the car it rides on or that passes it. Taking the number plate off in shot 9 was tried on the real cabin model: it moves the plate's 904 points and nothing else. The patch applies to the promo branch's capture tool, all eleven definitions load, and every field in them is one the tool reads. The whole edit was run end to end on stamped drawings: 900 frames, picture and sound both 30.000 s.

Not checked: any real frame of these ten shots.

Real frames looked at: `control/gfx/max-graphics-2026-12-07/pair-2-shadows-u-73-summit-sunset.jpg` (the sun in the same notch, on the same road), `control/gfx/anaheim-neon2/final/final-plazaW-night-ultra.jpg`, `control/gfx/banners-2026-12-21/captures/hero-plaza-a.jpg`, `control/gfx/anaheim-cyberpunk/final/final-dusk-lincoln-sunset-ultra.jpg`, the earlier trailer's sheet, and the doors branch's strip of the Hypercar's Get out (`control/anim/getout-2026-12-21/merged-oc-hyper-lot57.jpg`).

## What changed after the critic's notes

| Note | What was done |
|---|---|
| Shot 9: use the ordinary door | **Not possible as written, solved another way.** At 7:10 PM PT the doors branch decided the question: the OC Hypercar's own door is the butterfly door (`src/ultra/atelier.ts:34`, DECISIONS.md there). `ad9b-arrival-swing` would have shown the wing too. So the shot moved inside the car: no wing seen from outside, no gem kit (`local` is gone), nothing like T3's first shot. The latch is at 23.50 s as asked; the strut stays, because it is this door's own sound. |
| Neon pass 4 and the wet road | Done: the Needs column, the proof spot, the yardstick stills, 0.28 m |
| Shot 7: lights 0.42 s late | Done: `wake` 0.40, `lamps` as given; the current starts at 17.50 s and replaces the inhale |
| Shot 5: the Lincoln arches | Done. Katella still has four shots (1, 3, 6, 7): it is where the rings are |
| Shot 2: start the lens at 0.75 m | **Done differently.** Drawn from 0.75 m, the wing covers the sun on frame 0: there is no sunset left. From 1.22 m the black panel is in the picture from the start and the sun still goes down behind the car |
| Place lines at 72 px | Done |
| Founder Edition, 200 ever | The question is above; the posts carry the line |
| Nobody has listened | Still true. `after-dark-mix.m4a` is here to be played |

## Files here

`PLAN.md`, `shots.mjs`, `captions.json`, `cut.json`, `post.md`, and six extras: `rig.mjs` and `capture-rig.patch` (the tool change), `sound.py` (the sound), `after-dark-mix.m4a` (the mix, to listen to), `cut_after_dark.py` (the cut), `storyboard.jpg`.
