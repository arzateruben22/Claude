# STATE as of 2 Dec 2026, ~23:30 UTC (everything is PAUSED until the owner says go)

## The studio now
- Active channels: **One More Orbit (OO, space)**, **Possibility Lab (PL, whatif)**, **Reality Rulebook (RR, physics)**.
- **Skin Sense is DROPPED** (owner, 2 Dec) and archived in Prism (branch claude/made-with-claude-film 973d77de, migration
  drizzle/0011_archive_skin_sense; Settings -> Archived channels restores it). Body Backstage was archived earlier.
- New approach (owner, 2 Dec): **make the 8+ minute long YouTube video first, then cut Shorts/TikToks (8 parts) from it.**
  The old OO "Moon comes closer" and PL "Earth spins faster" Season 3 ideas are dropped for new films (below).

## Where things live
- Repo `arzateruben22/Claude` (public). `main` = Taqueria Los Gueros site: DO NOT TOUCH. Trigger trig_0146TF58oJg72pAmqh19Jo3F (Lumevina): DO NOT TOUCH.
- OO work: branch `claude/space-s2`, folder `films/channels/space/sunsets/` (+ Prism episode folders `films/channels/space/ep21`, `ep22`).
- PL work: branch `claude/whatif-s2`, folder `films/channels/whatif/elevator/`.
- RR work: branch `claude/physics-s2` (unchanged since the last pack; see notes/ and RESUME items below).
- Prism Studio (dashboard) source: `prism-studio/` on `claude/made-with-claude-film`; Railway deploys that branch automatically
  on push (~5 min). Live URL: https://claude-production-f7fc.up.railway.app . Media push: `prism-studio/scripts/push-media.mjs`
  (via tools/misc/push-one.sh); `MEDIA_PUSH_TOKEN` is a proxy-injected secret for that host (if 401, use request_credential for
  the host; never ask in chat). GET /api/media-push lists files + archived channels.
- **Prism Season 4** (made-with-claude-film 1f67943): `SEASON4` slates in scripts/import-episodes.ts: space + whatif parts ep21-ep28.
  OO S4 part titles: Sunset on Mercury / Venus / Mars / Europa / Titan / Uranus / Triton / Pluto. PL S4: The ride starts at sea /
  Above the clouds / The deadly line / The edge of space / He steps out and falls / The space station / The long climb / The top of
  the ribbon. tests/season3.test.ts updated; NOT run (no test DB in the container): run `npm run typecheck && npm test` if you can.
- Handoff branch: `claude/handoff-2026-12` (this pack + media/ with review copies and the 2 Shorts).

## Film 1: One More Orbit, "The Same Sunset on Every Planet" (S4)
- Concept: one locked horizon, one astronaut; the world swaps (Earth, Mercury, Venus, Mars, Europa, Titan, Uranus, Triton, Pluto,
  Earth again) and the Sun sets each time. Visuals do the talking: one hook + one cliff line per chapter (AI voice via ElevenLabs).
- Docs: sunsets/TREATMENT.md, SCRIPT.md, claims.json (all OPEN), calc.py/calc.out, out/README.md, timeline/voice_slots.json,
  voice/README.md (= the ElevenLabs line sheet + upload link), art/ (owner's ChatGPT ground plates + figure.png).
- v2 (DONE, approved look): animated astronaut, flights between worlds, living worlds, ASMR + music. Commits 8504870/1e78a32.
  9:16 runtime, -17 LUFS. Masters were in the old container's scratch (lost); review copy in handoff media/.
- v3 (IN PROGRESS): owner approved the "motion control" camera style = the studio's own "Made with Claude" film (reference/
  motion-reference-made-with-claude.mov; source on made-with-claude-film films/made-with-claude/src/main.js + fx.js). What the owner
  loves is how SMOOTH it is: continuous spline camera, sub-frame motion blur, shallow DOF + eased rack focus, low swoops.
  v3 = three.js renderer (scripts/ on space-s2, last commits d2292ec..8d15d2b + e65608d): real 3D astronaut with visor reflections,
  3D near-ground terrain blended into the plates, signature camera move per chapter. Rendered by segments (seg00-seg09, 1830 frames
  each, ~2-3 s/frame). At pause: seg01, 02, 05, 06 done (+ seg00 without glare) in the OLD container only. **Resume: re-render the
  segments (scripts are committed), assemble, QA, 1440p, 720p review copy, send to the owner.**
- Shorts: owner wanted them fast with music + ASMR, NO voice yet, like/subscribe pop-up, into Prism with captions/description.
  Part 1 (Mercury) + Part 2 (Venus) were cut as "stacked" 9:16 (tools/shorts/make_stacked_short.sh) from v3 seg01/seg02; copies in
  handoff media/. Still to do: like/follow pop-up (tools/cta/cta.py: TikTok "follow", YouTube "subscribe", silent pop-up ~14 s
  before the end; tools/shorts/finish.sh shows the exact steps incl. 1440 and cover), QA, then copy into space-s2
  films/channels/space/ep21/out/one-more-orbit-s4-part1-9x16.mp4 (+ -9x16-youtube.mp4, -cover.jpg newer than the mp4) and ep22
  (part2), push to Prism (push-one.sh), POST import, verify "queued":true + GET listing. Prism metadata files already committed
  (ba448b1): film.json (disclosures aiVoice true = over-disclosure until the ElevenLabs voice; never claim a human voice), script.md
  (description lines), claims.json (OPEN), out/packaging.json (titles).

## Film 2: Possibility Lab, "What If You Took an Elevator Into Space?" (S4)
- Concept: Mono rides a space elevator; at 62 mi he steps out and falls; reaching space takes height, staying up takes sideways speed
  (~17,500 mph); at 22,236 mi the ribbon top moves at orbit speed and he floats. Owner's idea.
- v2 (DONE, ba5e888) was judged too confusing by the owner ("even I'm like what??").
- **READ notes/PL-clarity-feedback.md FIRST** (the owner's two screenshot notes in reference/ and the strict rule).
- v3 (IN PROGRESS): full 3D rebuild (three.js + the Earth shader), smooth camera like the reference, **kid-level clarity**
  (owner: a 3rd grader must follow). STRICT rule: one text element on screen at a time; numbers spoken, max one big number on
  screen; comparisons as pure visuals (long arrow vs tiny arrow, then 3-5 words); icon height ladder; bathroom scale; Newton's
  cannonball explainer; spinning-rope idea for the ribbon top. Owner approved the 42 s example ("good, but simplify more") and
  the full rebuild. Code: whatif-s2 c259fb7..f83d4ae, d26d853 (scripts/rework, film3d). New simple lines in elevator/voice/README.md.
  Render was ~10% at pause (chunks, old container only). **Resume: re-render, QA, 1440p, review copy.**

## Reality Rulebook (unchanged; paused items from the previous pack)
RR P3 v2 (cold open on the burst, Guess chips; tools/rr-p3-v2), RR P2 Guess chips (tools/rr-p2/chips2.py), owner recordings
for RR P3/P4. See notes/s3-kickoff-notes.md (search "RR P3") and notes/Rewrite-last-two-episodes-draft.md.

## Waiting on the owner
- ElevenLabs voice clips for both films (sheets: sunsets/voice/README.md and elevator/voice/README.md; PL lines changed in v3).
  Offer: the owner can instead add an ElevenLabs API key via request_credential (host api.elevenlabs.io) and pick a voice per channel.
- OK on each review copy before Prism; OK to cut the remaining Shorts.

## How the previous coordinator worked (keep doing this)
- Coordinator plans, briefs builders (background Agent subagents with full context in the prompt), QAs every result itself
  (contact sheets of frames, loudness), sends 720p review copies to the owner (SendUserFile), and only pushes to Prism after QA.
- Owner reviews on a phone: short replies, plain words, give ETAs; ask before big usage spends; pause when asked.
- Renders: 4-core container, max 2 render processes per builder; stream frames to ffmpeg (an ffmpeg was OOM-killed once);
  never run two encodes writing the same output file.
