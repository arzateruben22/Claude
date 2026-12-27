Work in my repo arzateruben22/claude, only inside top-speed-ultra/.

GOAL: Make my 3 OC Ultra trailers way better, good enough that a stranger stops scrolling in the first second and watches to the end. Re-shoot and re-cut from the real game. Don't just add effects on top of the old videos.

START HERE
- Create the branch chatgpt/trailers-v2 from claude/trailers-three-2026-12-23, then merge claude/pursuit-one into it. That gives you the newest game: neon parking lots, the fixed Heat box and the latest steering.
- Watch the current trailers in top-speed-ultra/control/trailers-three-2026-12-23/: T1-after-dark.mp4 (16:9, 30 s), T2-heat-5.mp4 (9:16, 23 s) and T3-friday-night.mp4 (9:16, 36 s). Read the post.md, captions.json, cut.json and cut script in each trailer's folder.
- Film with top-speed-ultra/tools/trailer/ (capture.mjs, shots.mjs, rig.mjs, walk.mjs). It records the real game frame by frame, so slow rendering never makes the video choppy.
- Before you film anything, write a shot list for each trailer: time, camera, what happens, the sound and why someone keeps watching. Commit it, then keep going without waiting for me.

FIX THIS IN ALL 3
- First frame: something is already happening. No slow fade, no empty road, no logo.
- Every shot shows something new: a new place, angle, car or event. Cut anything that repeats.
- Cameras need energy: low bumper cams, wheel close-ups, fly-bys, whip pans, drone dives through the neon arches, cockpit shots with hands on the wheel. Smooth moves, and never through a car or wall.
- Cut on the beat. Use speed ramps on near misses, one short silence before the biggest hit, and deep engine and pass-by sound.
- Neon must glow without washing out. Keep faces and cars bright enough to read on a phone at half brightness.
- Big, short words, 1 to 4 at a time, never over the car or a face, and clear of the TikTok and Reels buttons.
- End on the best shot, with the logo over it.

T1 "AFTER DARK" (16:9, 25 to 30 s): make it feel like a movie.
- Problem: it opens on an empty street, and too many shots show the same neon road.
- Open on wet asphalt with the car ripping past the lens. Then go bigger every shot: sunset on the 73, the light tunnel, the arches from above, reflections sliding over the paint, the butterfly door opening in the new neon lot at Vega & Vinnie's. Keep the blackout, then switch the whole city back on at once.

T2 "HEAT 5" (9:16, 18 to 23 s, loops): make it feel like panic.
- Problem: too many plain daytime freeway shots from the same front angle, and the cops sit in a neat row.
- Each heat level must look worse than the last: more cops, tighter gaps, spike strips, a truck squeeze, the helicopter light, then the jets. Move at least half of it to sunset, night or neon Anaheim. Show one near miss in slow motion and one escape that looks impossible. The last frame must loop into the first.

T3 "FRIDAY NIGHT IN OC" (9:16, 22 to 28 s): make it funny.
- Problem: it is too long, the talk with Security sits on one angle, and the bar looks dark and empty.
- Shorten it. Open on "Do you know who I am?" with Security staring back. Cut to faces for the reactions. Pack and light the bar. Make the crowd reaction and the goal happen at the same moment, so it is clear they were not cheering for Chad. End with the cops wanting a picture too.

RULES
- Real game footage only. No AI video, no fake graphics, and nothing the game can't do. Don't change the game itself. If a shot needs a game fix, write it down for me.
- Film in Ultra graphics. The end card must say "Coming soon on iPhone" and "Ultra graphics sold separately". If Chad or his car is shown, say they are sold separately too.
- Never say or show multiplayer, a release date, download numbers, reviews or prices.
- No real car brands, team names or logos, no Roblox name or look-alike claims, and no copyrighted songs. Use only sounds already in the repo or ones you make yourself, and list every sound in SOUNDS.md.
- No sponsor names or boards anywhere: Lumevina, steveeeyyy and Bite Club all stay out.
- Never put keys, emails or account details in the repo.
- Never touch main. Don't push to claude/pursuit-one or any other claude/ branch.

CHECK BEFORE YOU SAY IT IS DONE
- Watch every trailer start to finish, then again with the sound off, then at phone size.
- No frozen frames, flicker, clipping, cars inside cars, cut-off words or empty shots.
- 1080p, 30 fps or higher, H.264 with AAC sound, about -14 LUFS, no peak above -1 dB, under 50 MB each.
- Score the old and new version of each trailer from 1 to 10 on hook, energy, looks, clarity and ending. If a new one does not win on every line, redo it.

DELIVER
- The 3 finished videos, a contact sheet for each, 2 captions, a YouTube title and description for each, and 3 different first-second openings of T2 so I can test which one gets the most views.
- Put everything in top-speed-ultra/control/trailers-v2/ with a short README.md: what changed, the scores, what you could not do and any game bugs you saw.
- Open one pull request into claude/pursuit-one titled "Trailers v2". Do not merge it.
- If something blocks you, finish the other trailers and tell me exactly what is missing. Never say you checked something you did not.
