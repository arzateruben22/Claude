# Three trailers, three styles (2026-12-21)

## The owner's words

- 2026-12-21 ~4:26 PM PT: "Also generate 3 different style trailers for this game too"
- Still standing from 2026-12-16: "Introduce all our new features and revisions", "And show the the futuristic Anaheim
  too", "exclude Lumevina from the trailer", and they are for the owner's clipping channel (Shorts, Reels, TikTok).

## The three

| | T1 "After Dark" | T2 "Heat 5" | T3 "Friday Night in OC" |
|---|---|---|---|
| Style | A movie trailer: slow, wide, moody, one narrator, few words | A hype edit: fast cuts on the beat, big moving words, never still | A short comedy with characters: a story you follow, speech bubbles, a punchline |
| Feeling | "What is this? It's beautiful." | "I want to play that right now." | "That's hilarious, who are these people?" |
| Shape | 16:9, 1920 x 1080, 30 fps, about 30 s | 9:16, 1080 x 1920, 30 fps, 20 to 24 s | 9:16, 1080 x 1920, 30 fps, 30 to 36 s |
| Sound | The owner's ElevenLabs score and narrator (`owner-refs/audio/trailer-2026-12-14/`), with rain, engine and impact sounds under it | "Shadow Circuit" or "Midnight Runout" (the owner's tracks in `owner-refs/audio/`), sirens and hits on the beat | The game's own venue tracks ("Patio Lights", "Halftime Strut", `src/onfoot/engine/venue-music.ts`), room noise, a shutter click, a siren at the end |
| Shows | Neon Anaheim in the rain and at dusk, the mirrored road, the OC Hypercar, the freeway at sunset, the arrival at a venue with the doors opening, the skyline | The climb from Heat 1 to Heat 5, near misses, power-ups, the speed floor, Cops and Robbers' bag steal, the escape, the cars | Chad pulls up, the doors go up, the fans run over ("OMGGGG can I get a picture?!"), the talk panel, the party guest who dances up to everyone, the game on the bar's screens, then the siren and the run to the car |
| Words on screen | At most five short title cards | A caption a shot, two to four words | The characters' own lines; one opening and one closing card |

Each one opens on its strongest picture inside the first two seconds and ends on the same end card family
("OC Ultra. Coming soon on iPhone").

## Rules

- **Real frames of the newest build only**, captured by `tools/trailer/capture.mjs` (seeded and frame by frame). No
  mock-ups, no generated pictures. Captions, cuts, fades and title cards are edit graphics.
- Only things that exist in the build that is captured. Never shown or named: gems, cases, prices, the store, the house,
  The Schefller, Turf Wars, anything online or multiplayer. "Your friends" is not a phrase we use.
- **Lumevina never appears**, and neither do the other two sponsors' billboards until they say yes: capture the web
  build, where those boards don't exist, and check the frames.
- Original sound only: the owner's tracks and voice, the game's own synthesized tracks and sounds, and effects
  synthesized for the cut. No downloaded clips.
- Our own brands only. No real team, league, broadcast, car maker or logo. PG.
- No collision in a driving shot unless the shot is about one. No stutter, no pop-in, no cut-off word in any frame.
- Vertical trailers keep every word inside x 64 to 944 and y 200 to 1520 of 1080 x 1920 (the apps' buttons cover the
  rest).

## Order of work

1. **Plans now** (no captures): a plan per trailer with its beat map, shot list, captions and sound, and the shot
   definitions the capture tool needs.
2. **Captures after tonight's merges** (neon pass 3, the doors, Chad's look and fans, the glass chat boxes, Cops and
   Robbers): the trailers show the newest game. One browser at a time; T2's Pursuit shots don't depend on any merge and
   go first.
3. **Cuts**, then the session looks at every second of each; one repair round; then the files, captions and
   descriptions go to the owner.
