# Heat 5's shouted radio warning: three versions (2026-12-27)

"Heat five! Heat five! SWAT is moving in!", for the owner to choose from (the owner, 2026-12-25 and 27: "make a super loud
voice effect like this when heat level 5 appears"). `A-B-C.mp3` plays them one after the other: one beep, A; two beeps, B;
three beeps, C. `A-B-C-in-the-game.mp3` is the same three, in the same order, in the game's own sound as Heat 5
begins: music, engine, sirens and helicopter at the default sliders.

- `A.mp3` **the raw shout:** one man, his mouth on the microphone, everything in the red. **In the game now**
  (`src/game/audio/radio/heat5.mp3` is a copy of it).
- `B.mp3` **two men over each other:** a hoarse one shouts it, another is on his heels on a second radio, sirens behind them.
- `C.mp3` **the dispatcher:** she starts cold and clear, gets louder, and ends screaming with the radio breaking up.

To put another one in the game: copy it over `src/game/audio/radio/heat5.mp3` and build.

How they were made: `tools/heat5-shout.py` puts four spoken takes (`takes/`, AI voices, ElevenLabs, 2026-12-27: our own words)
through our own radio: cut tight, 300 to 3,400 Hz, overdriven, static and drop-outs in the peaks, a squelch click at each end.
Nothing in them comes from the two recordings the owner sent as examples, from a game or from any announcer.
