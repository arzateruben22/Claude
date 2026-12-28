# Trailers v2: make all three look like a multi-million-dollar campaign (owner, 2026-12-26)

This replaces `chatgpt-trailers-2026-12-23.md`. Work in arzateruben22/claude, only inside top-speed-ultra/.

GOAL: Revise and re-edit my 3 OC Ultra trailers so they feel super cinematic, like a big studio spent millions on the launch. A stranger should stop scrolling in the first second, watch to the end and think "how is this a phone game?" Re-shoot from the real game. Don't just add effects on top of the old videos.

## Start here
- Create the branch chatgpt/trailers-v2 from claude/trailers-three-2026-12-23, then merge the latest claude/pursuit-one into it.
- Then merge chatgpt/rovente-back and chatgpt/wide-streets into it too, so you film the new Rovente and the wider streets.
- Watch the current trailers in control/trailers-three-2026-12-23/: T1-after-dark.mp4 (16:9, 30 s), T2-heat-5.mp4 (9:16, 23 s), T3-friday-night.mp4 (9:16, 36 s). Read each folder's post.md, captions.json, cut.json and cut script, and SOUNDS-MADE.md.
- Film with tools/trailer/ (capture.mjs, shots.mjs, rig.mjs, walk.mjs). It records the real game frame by frame, so slow rendering never makes the video choppy.

## Work in this order
1. Look and story: for each trailer write one sentence for the story, then a shot list (time, camera, lens feel, what happens, light, sound, why someone keeps watching). Make one finished test shot per trailer that sets the look. Commit, then keep going without waiting for me.
2. Rough cut of all three with sound. Watch them, cut every weak shot, re-shoot.
3. Final picture, color and sound.
The Rovente's new back end is finished (Dec 27). Make it a star: its back, the glowing arrows, the red glow under it and both butterfly doors.

## What "multi-million dollar" means here
- One clear story per trailer: a hook, a build, a big moment, a breath, then the final hit.
- Camera like a car commercial: low tracking shots inches from the road, slow push-ins on the car, crane rises over the city, drone dives through the neon arches, long-lens shots with the city stacked behind, tight details (wheel, exhaust, gauge needle, hand on the wheel, reflections sliding over paint). Every move is smooth with weight, and never goes through a car or wall.
- Light: sunset, blue hour, wet neon night. The car always has a bright edge so it stands out. No flat midday shots.
- Depth: soft backgrounds behind a sharp car, light motion blur, soft glow, subtle film grain. Never blurry or muddy.
- One matching color look per trailer. Deep blacks, rich color, nothing washed out, faces and cars readable on a phone at half brightness.
- Editing with rhythm: hold the beautiful shots, cut fast in the action, use slow motion only on the best moments, and land the cuts on the music.
- Sound does half the work: deep engine, tire, wind and pass-by sound placed left to right, low hits, risers, and one short silence before the biggest moment. The music builds.
- Titles: very few words, big, clean and elegant, with lots of space. No cheap effects. Never over the car or a face, and clear of the TikTok and Reels buttons.
- End on the best shot, then the OC Ultra logo with one strong sound.

## T1 "AFTER DARK" (16:9, 30 to 40 s): the big film
- Problem now: it opens on an empty street and too many shots show the same neon road.
- Feel: a luxury car commercial that turns into a movie. Start close and quiet: rain on paint, a headlight waking up, the engine breathing. Then the car launches, and every shot gets bigger: sunset on the freeway, the light tunnel, the arches from above, the butterfly door opening in the neon lot at Vega & Vinnie's. Keep the blackout, then switch the whole city back on at once.
- Also cut a 9:16 version, re-framed shot by shot, not just cropped.

## T2 "HEAT 5" (9:16, 18 to 25 s, loops): the action blockbuster
- Problem now: too many plain daytime freeway shots from the same front angle, and the cops sit in a neat row.
- Feel: a chase that gets out of control. Each heat level looks clearly worse than the last: more cops, tighter gaps, spike strips, a truck squeeze, the helicopter light, then the jets. At least half at sunset, at night or in neon Anaheim. One near miss in slow motion and one escape that looks impossible. The last frame loops into the first.

- Added Dec 27 for the game's version 117: the minimum speeds are now 75 mph at Heat 1, then 100, 125, 150 and 175 at Heat 5. If a caption or a post names a speed, use only these (the old Heat 5 trailer says 50 and 150). Heat 5 also has a new star: a SWAT wall across the far left lane about every mile; touch it and the run is over. Once it is in claude/pursuit-one, merge it and film it.

## T3 "FRIDAY NIGHT IN OC" (9:16, 22 to 30 s): the big-budget comedy
- Problem now: it is too long, the talk with Security sits on one angle, and the bar looks dark and empty.
- Feel: a Super Bowl commercial. Shoot it as seriously as a movie, because that makes it funnier. Open on "Do you know who I am?" with Security staring back. Cut to faces for the reactions. Pack and light the bar. The crowd's cheer and the goal happen at the same moment, so it is clear they were not cheering for Chad. End with the cops wanting a picture too.

## Rules
- Real game footage only. No AI video, no fake graphics, and nothing the game can't do. Camera moves, focus, color, slow motion and sound are fine. Don't change the game. If a shot needs a game fix, write it down for me.
- Film in Ultra graphics. The end card says "Coming soon on iPhone" and "Ultra graphics sold separately". If Chad, Luna or a paid car is shown, say they are sold separately too.
- Never say or show multiplayer, a release date, download numbers, reviews, awards or prices. Never claim a real budget or a real studio.
- No real car brands, team names or logos. No real movie, game or celebrity names. No Roblox name or look-alike claims.
- No copyrighted music. Use only sounds already in the repo or ones you make yourself, and list every sound and where it came from in SOUNDS.md.
- No sponsor names or boards in any frame: Lumevina, steveeeyyy and Bite Club all stay out.
- No keys, emails or account details in the repo.
- Never touch main. Don't push to claude/pursuit-one or any other claude/ branch. Don't edit PROJECT_OC_PROGRESS.md, PROJECT_OC_HANDOFF.md or owner-refs/.

## Check before you say it is done
- Watch every trailer start to finish, then with the sound off, then at phone size.
- No frozen frames, flicker, clipping, cars inside cars, black or missing faces, broken hands, cut-off words, empty shots or menus and buttons on screen.
- At least 1080p at 30 fps (T1 at 4K if you can), H.264 with AAC sound, about -14 LUFS, no peak above -1 dB. Keep each file under 50 MB.
- Score the old and new version from 1 to 10 on hook, story, camera, light, energy, sound and ending. If a new one does not win on every line, redo it. Be honest, and write down the weakest shot in each.

## Deliver
- In control/trailers-v2/: the 3 finished videos plus the 9:16 T1, a contact sheet for each, a thumbnail for each, 2 captions plus a YouTube title and description for each, and 3 different first-second openings of T2 so I can test which gets the most views.
- A short README.md: the story and look of each, the scores, what you could not do and any game bugs you saw.
- Open one pull request into claude/pursuit-one titled "Trailers v2". Do not merge it.
- If something blocks you, finish the other trailers and tell me exactly what is missing. Never say you checked something you did not.
