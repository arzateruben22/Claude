# shout: faults found in the joined game, each confirmed by a second agent

Found at a71944c4f on `claude/v117-try` (line numbers are from that commit). Four readers and four sceptics, Dec 27, 2026, 3:48 to 4:07 PM PT.
`blocker` and `fix before live` must be repaired before v117 goes live. `later` is repaired now only where it is a small safe edit in files this job already owns.

## words W1 · fix before live · Settings > Credits names ElevenLabs for the two music tracks only; the new shout's AI voice is not named anywhere in the game

**Where:** top-speed-ultra/src/ui/Settings.tsx:252 (Credits > Music); the sound: top-speed-ultra/src/game/pursuit/radio.ts:14, top-speed-ultra/src/game/audio/radio/heat5.mp3

**The moment:** The player hears the shout when Heat 5 starts, then opens Settings > Credits. Under Music it says 'Pursuit's two tracks ... were made for the game by its creator with ElevenLabs. The radio's stations are original, composed live in code.' Nothing says the shouted radio voice is an AI voice.

**Why it is real:** Proven. Settings.tsx:39 adds the Credits tab to every build, web included. Settings.tsx:252 names ElevenLabs for 'Pursuit's two tracks' only. A search of src finds no other ElevenLabs credit, while heat5.mp3 is an AI voice by its own README. The sentence in the credits is still true, only incomplete. The gap is older than v117 too: the Home screen's track 'Midnight Grid' (MenuMusic.ts; DECISIONS.md, 2026-12-07: 'Covered by the owner's word on the ElevenLabs licence') isn't named either. No player is misled about play, so it doesn't block. It is one line of text and worth doing with v117.

**The repair:** src/ui/Settings.tsx:252, inside the Music paragraph after 'with ElevenLabs.', add: " The Home screen's track, \"Midnight Grid\", was made the same way. Heat 5's shouted radio warning: our own words, AI voice by ElevenLabs." Also extend the comment above LIBS (about line 226) with 'Heat 5's shout (owner-refs/audio/heat5-shout-2026-12-27)'. It fits whichever of A, B or C the owner picks (B has two voices: write 'AI voices' then).

## words W9 · later · The shout is turned down by the 'Road and wind' slider, and nothing in Settings says so

**Where:** top-speed-ultra/src/ui/Settings.tsx:196 ('Road and wind'); shoutLevel in the audio engine (master times ambient)

**The moment:** A player has turned 'Road and wind' down or to 0 to hear the music better. At Heat 5 the shout the owner asked for is faint or silent, though its written line shows. No slider's name points to the cause.

**Why it is real:** Proven: AudioEngine.ts shoutLevel = 0.55 x min(1, master x ambient / 0.56). At 'Road and wind' 0, radioSay passes shout = false, and the ordinary line then goes to the silent ambient bus. v116 already ran the sirens, helicopter and police radio through the same slider with the same label, so the wrong name is old; the new shout makes it matter more. The brief wanted the shout to follow the sliders. At the default sliders (0.8 and 0.7) it plays in full.

**The repair:** src/ui/Settings.tsx:196: label="Road, wind and police" and help="The road, the wind, and Pursuit's sirens and police radio." No test and no other file names the old label; the saved setting stays `ambient`.

## words W10 · later · The App Store checklist keeps proof of the ElevenLabs terms for the two music tracks only

**Where:** top-speed-ultra/PROJECT_OC_APP_STORE.md:45 (B6)

**The moment:** The owner works through the checklist before submitting, keeps the receipt or terms for the two tracks, and has none on file for the shout's voices.

**Why it is real:** PROJECT_OC_APP_STORE.md:45 (B6) names 'the two tracks' only. The game also ships heat5.mp3 (ElevenLabs voices) and the Home track Midnight Grid. This is an owner checklist, with nothing visible in the game.

**The repair:** PROJECT_OC_APP_STORE.md:45: 'Keep the ElevenLabs plan's terms or receipt for the three tracks (Pursuit's two and the Home screen's Midnight Grid) and Heat 5's shouted voice'.

## words W4 · later · In Anaheim's streets the shout says 'SWAT is moving in!' but no SWAT ever comes

**Where:** top-speed-ultra/src/game/pursuit/radio.ts:14; top-speed-ultra/src/game/pursuit/Chase.ts:226-232 (went) and 255-292 (tickStreet)

**The moment:** The player runs Pursuit on Anaheim's streets and reaches Heat 5. The loud shout plays and the radio line reads 'Heat five! SWAT is moving in!'. No wall, van or team appears for the rest of the run. What comes is a fourth unit and two jets.

**Why it is real:** Reachable: Start picker > Chases > Platinum Triangle or Harbor Blvd (StartPicker.tsx:175, then Game.ts:2167). The pace job's own street runs (control/pace-2026-12-27/results/streets.txt, 'new') reach Heat 5 in 37 to 40 of 40 runs for the weak driver, 35 and 38 for the average one, 40 and 1 for the strong one. Chase.tickStreet (Chase.ts:255-292) calls went(), which says heat5, and never calls swat(). The brief asked for the shout on the streets as well ('freeway and streets'), and units and jets do come, so it is an overstatement on an unranked side mode, not a fault. The same is true on freeways with fewer than four lanes (Wall.ts: p.lanes >= 4).

**The repair:** Leave the code as it is for v117 and tell the owner in one line. If they want it exact: have went() in Chase.ts say 'heat5' only when !this.city, else a new last entry in LINES, heat5street: { from: 'Command', text: 'Heat five! Every unit, move in!' }, without `shout`. That takes the shout off the streets, so it needs the owner's yes, and tests/heat5-shout.mjs:35 (which runs the street too) must follow.

**DECISION (main chat): keep the shout on the streets as it is (the brief asked for freeway and streets). Nothing to build; the main chat tells the owner in one line.**
